using RampaCerta.Motor;
using RampaCerta.Motor.Triagem;

namespace RampaCerta.Testes;

public class AnaliseTestes
{
    private static readonly DateTimeOffset Inicio = new(2026, 1, 5, 8, 0, 0, TimeSpan.Zero);
    private const string Capital = "01310-100";
    private const string Minas = "30130-010";

    private static Triador Montar(int gaiola = 3, int conferencia = 5, params (int Numero, string Destino)[] rampas)
    {
        if (rampas.Length == 0) rampas = [(1, "SPC"), (2, "MGE")];
        var ceps = TabelaDeCeps.Brasil;
        return new Triador(ceps,
            rampas.Select(r => new Rampa(r.Numero, ceps.DestinoPorCodigo(r.Destino), gaiola, Inicio)), 12, conferencia);
    }

    private static void Entregar(Triador triador, string etiqueta, string cep, DateTimeOffset agora)
    {
        var rampa = triador.RegistrarLeitura(etiqueta, cep, agora).Rampa!.Value;
        Assert.True(triador.DeveDesviar(etiqueta, rampa));
        triador.ConfirmarChegada(etiqueta, rampa, 500, agora);
    }

    private static Resultado Simular(CentroDeDistribuicao centro, EventoSimulado evento) =>
        centro.Executar(new(TipoComando.Simular, Evento: evento));

    [Fact]
    public void Pacote_que_sai_de_primeira_nao_conta_como_volta_extra()
    {
        var triador = Montar();
        Entregar(triador, "A", Capital, Inicio);
        Assert.Empty(triador.Metricas.VoltasPorCausa(Inicio));
    }

    [Fact]
    public void Volta_extra_guarda_a_causa_e_a_rampa()
    {
        var triador = Montar(gaiola: 1);
        Entregar(triador, "A", Capital, Inicio);
        triador.RegistrarLeitura("B", Capital, Inicio);
        triador.RegistrarLeitura("C", null, Inicio);
        Assert.Empty(triador.Metricas.VoltasPorCausa(Inicio));

        triador.RegistrarLeitura("B", Capital, Inicio);
        triador.RegistrarLeitura("C", Minas, Inicio);
        Assert.Equal(
            [new(CausaDeVolta.EtiquetaNaoLida, 1, null), new VoltasExtras(CausaDeVolta.GaiolaCheia, 1, 1)],
            triador.Metricas.VoltasPorCausa(Inicio));
        Assert.Empty(triador.Metricas.VoltasPorCausa(Inicio.AddMinutes(61)));
    }

    [Fact]
    public void Gaiola_que_encheu_depois_da_leitura_tambem_vira_causa()
    {
        var triador = Montar(gaiola: 1);
        triador.RegistrarLeitura("A", Capital, Inicio);
        triador.RegistrarLeitura("B", Capital, Inicio);
        triador.ConfirmarChegada("A", 1, 500, Inicio);
        Assert.False(triador.DeveDesviar("B", 1));

        triador.RegistrarLeitura("B", Capital, Inicio);
        Assert.Equal([new VoltasExtras(CausaDeVolta.GaiolaCheia, 1, 1)], triador.Metricas.VoltasPorCausa(Inicio));
    }

    [Fact]
    public void Conferencia_cheia_aparece_como_causa()
    {
        var triador = Montar(conferencia: 0);
        for (var i = 0; i < 3; i++) triador.RegistrarLeitura("A", null, Inicio);
        Assert.Contains(new(CausaDeVolta.ConferenciaCheia, 1, 12), triador.Metricas.VoltasPorCausa(Inicio));
    }

    [Fact]
    public void Previsao_soma_o_ritmo_das_rampas_do_destino_e_vale_so_para_a_que_esta_enchendo()
    {
        var triador = Montar(24, 5, (1, "SPC"), (2, "SPC"));
        for (var i = 0; i < 12; i++) Entregar(triador, $"P{i}", Capital, Inicio.AddSeconds(i * 10));

        var agora = Inicio.AddSeconds(120);
        Assert.Equal(12, triador.Rampa(1)!.Quantidade);
        Assert.Equal(TimeSpan.FromSeconds(120), triador.EncheEm(triador.Rampa(1)!, agora));
        Assert.Null(triador.EncheEm(triador.Rampa(2)!, agora));
    }

    [Fact]
    public void Sem_historico_nao_ha_previsao()
    {
        var triador = Montar();
        Assert.Null(triador.EncheEm(triador.Rampa(1)!, Inicio));
    }

    /// <summary>Com a gaiola pela metade, compara o previsto com o que aconteceu.</summary>
    [Theory]
    [InlineData(1)]
    [InlineData(2)]
    [InlineData(3)]
    public void Previsao_erra_pouco_na_operacao(int semente)
    {
        var centro = new CentroDeDistribuicao(Inicio, semente);
        centro.Avancar(TimeSpan.FromMinutes(20));
        var abertas = new Dictionary<int, (DateTimeOffset Quando, double Previsto)>();
        var erros = new List<double>();

        for (var s = 0; s < 2 * 3600; s++)
        {
            centro.Avancar(TimeSpan.FromSeconds(1));
            foreach (var rampa in centro.Triador.Rampas)
            {
                if (rampa.Quantidade == 12 && !abertas.ContainsKey(rampa.Numero)
                    && centro.Triador.EncheEm(rampa, centro.Agora) is { } falta)
                    abertas[rampa.Numero] = (centro.Agora, falta.TotalSeconds);
                if (rampa.Estado == EstadoRampa.Cheia && abertas.Remove(rampa.Numero, out var aberta))
                    erros.Add(Math.Abs((centro.Agora - aberta.Quando).TotalSeconds - aberta.Previsto) / aberta.Previsto);
            }
        }

        erros.Sort();
        Assert.True(erros.Count > 100, $"Só {erros.Count} previsões.");
        Assert.True(erros[erros.Count / 2] < 0.25, $"Erro mediano de {erros[erros.Count / 2]:P0} em {erros.Count} previsões.");
    }

    [Fact]
    public void Desviador_avisa_lento_antes_de_parar_e_volta_com_a_troca()
    {
        var triador = Montar();
        var rampa = triador.Rampa(1)!;
        for (var i = 0; i < 20; i++) triador.RegistrarAcionamento(1, 120, Inicio);
        triador.RegistrarAcionamento(1, 400, Inicio);
        Assert.True(rampa.Desviador.Milissegundos > 150);
        for (var i = 0; i < 8; i++) triador.RegistrarAcionamento(1, 120, Inicio);
        Assert.Equal(EstadoDesviador.Bom, rampa.Desviador.Estado);
        Assert.Null(rampa.Desviador.LentoDesde);

        for (var ms = 140; ms <= 170; ms += 5) triador.RegistrarAcionamento(1, ms, Inicio);
        triador.RegistrarAcionamento(1, 175, Inicio);
        Assert.Equal(EstadoDesviador.Lento, rampa.Desviador.Estado);
        Assert.Equal(9, rampa.Desviador.PacotesAteOLimite);
        Assert.True(rampa.Disponivel);

        for (var i = 0; i < 8; i++) triador.RegistrarAcionamento(1, 210, Inicio);
        Assert.Equal(EstadoDesviador.NoLimite, rampa.Desviador.Estado);
        Assert.Null(triador.RegistrarLeitura("A", Capital, Inicio).Rampa);

        rampa.Desviador.Trocar();
        Assert.Equal(1, triador.RegistrarLeitura("B", Capital, Inicio).Rampa);
    }

    [Theory]
    [InlineData(1)]
    [InlineData(2)]
    [InlineData(3)]
    [InlineData(4)]
    [InlineData(5)]
    [InlineData(6)]
    public void Equipe_troca_o_desviador_gasto_antes_do_limite(int semente)
    {
        var centro = new CentroDeDistribuicao(Inicio, semente);
        centro.Avancar(TimeSpan.FromMinutes(20));
        Assert.True(Simular(centro, EventoSimulado.DesviadorGasto).Ok);

        bool avisou = false, parou = false;
        for (var s = 0; s < 1200; s++)
        {
            centro.Avancar(TimeSpan.FromSeconds(1));
            var estados = centro.Triador.Rampas.Select(r => r.Desviador.Estado).ToList();
            avisou |= estados.Contains(EstadoDesviador.Lento);
            parou |= estados.Contains(EstadoDesviador.NoLimite);
        }
        Assert.True(avisou);
        Assert.False(parou);
        Assert.All(centro.Triador.Rampas, r => Assert.Equal(EstadoDesviador.Bom, r.Desviador.Estado));
    }

    [Theory]
    [InlineData(1)]
    [InlineData(2)]
    [InlineData(3)]
    [InlineData(4)]
    [InlineData(5)]
    [InlineData(6)]
    public void Sem_troca_a_rampa_para_no_limite_sem_errar_pacote(int semente)
    {
        var centro = new CentroDeDistribuicao(Inicio, semente);
        centro.Avancar(TimeSpan.FromMinutes(20));
        Simular(centro, EventoSimulado.DesviadorGasto);
        for (var s = 0; s < 1200 && !centro.Triador.Rampas.Any(r => r.Desviador.Estado == EstadoDesviador.Lento); s++)
            centro.Avancar(TimeSpan.FromSeconds(1));
        var gasta = centro.Triador.Rampas.Single(r => r.Desviador.Estado == EstadoDesviador.Lento);
        Assert.Contains(centro.Fotografar().Alertas, a => a.Chave == $"desviador-{gasta.Numero}" && a.Nivel == NivelAlerta.Logo);

        // Alguém assumiu a rampa e só cuida da gaiola.
        centro.Executar(new(TipoComando.AssumirRampa, gasta.Numero));
        for (var s = 0; s < 1200 && gasta.Desviador.Estado != EstadoDesviador.NoLimite; s++)
        {
            centro.Avancar(TimeSpan.FromSeconds(1));
            if (gasta.Estado == EstadoRampa.Cheia) centro.Executar(new(TipoComando.FecharGaiola, gasta.Numero));
            if (gasta.Estado == EstadoRampa.TrocandoGaiola) centro.Executar(new(TipoComando.ColocarGaiolaNova, gasta.Numero));
        }
        Assert.Equal(EstadoDesviador.NoLimite, gasta.Desviador.Estado);
        var quantidade = gasta.Quantidade;
        centro.Avancar(TimeSpan.FromMinutes(3));
        Assert.Equal(quantidade, gasta.Quantidade);
        Assert.Equal(0, centro.Triador.Metricas.Erros);

        Assert.True(centro.Executar(new(TipoComando.TrocarDesviador, gasta.Numero)).Ok);
        Assert.False(centro.Executar(new(TipoComando.TrocarDesviador, gasta.Numero)).Ok);
        Assert.True(gasta.Disponivel);
    }
}
