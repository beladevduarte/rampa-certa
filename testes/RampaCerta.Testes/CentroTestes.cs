using RampaCerta.Motor;
using RampaCerta.Motor.Triagem;

namespace RampaCerta.Testes;

public class CentroTestes
{
    private static readonly DateTimeOffset Inicio = new(2026, 1, 5, 8, 0, 0, TimeSpan.Zero);

    private static CentroDeDistribuicao Novo(int semente = 1) => new(Inicio, semente);

    private static Resultado Fazer(CentroDeDistribuicao centro, TipoComando tipo, int? rampa = null, string? etiqueta = null,
        string? cep = null, string? destino = null, EventoSimulado? evento = null) =>
        centro.Executar(new(tipo, rampa, etiqueta, cep, destino, evento));

    private static void AvancarAte(CentroDeDistribuicao centro, Func<bool> chegou, int minutos = 60)
    {
        for (var s = 0; s < minutos * 60 && !chegou(); s++) centro.Avancar(TimeSpan.FromSeconds(1));
        Assert.True(chegou(), "A situação esperada não aconteceu a tempo.");
    }

    [Fact]
    public void Mesma_semente_da_o_mesmo_resultado_em_qualquer_ritmo_de_chamada()
    {
        var a = Novo();
        var b = Novo();
        a.Avancar(TimeSpan.FromMinutes(10));
        for (var i = 0; i < 10 * 60 * 1000 / 16 + 1; i++) b.Avancar(TimeSpan.FromMilliseconds(16));

        Assert.Equal(a.Triador.Metricas.Total, b.Triador.Metricas.Total);
        Assert.Equal(a.Esteira.Caixas.Select(c => c.Etiqueta), b.Esteira.Caixas.Select(c => c.Etiqueta));
    }

    [Fact]
    public void Caixas_nunca_se_encostam()
    {
        var centro = Novo();
        Fazer(centro, TipoComando.Simular, evento: EventoSimulado.Pico);
        for (var i = 0; i < 600; i++)
        {
            centro.Avancar(TimeSpan.FromMilliseconds(200));
            var posicoes = centro.Esteira.Caixas.Select(c => c.Posicao).ToList();
            for (var x = 0; x < posicoes.Count; x++)
                for (var y = x + 1; y < posicoes.Count; y++)
                    Assert.True(centro.Esteira.Tracado.Distancia(posicoes[x], posicoes[y]) > 0.9);
        }
    }

    [Fact]
    public void Sem_ninguem_nas_rampas_a_esteira_lota_avisa_e_se_recupera()
    {
        var centro = Novo();
        Fazer(centro, TipoComando.Simular, evento: EventoSimulado.EquipeDesligada);
        AvancarAte(centro, () => centro.Esteira.Lotada);
        Assert.True(centro.Esteira.Caixas.Count <= centro.Esteira.Lotacao);
        Assert.Contains(centro.Fotografar().Alertas, a => a.Chave == "lotada");

        Fazer(centro, TipoComando.Simular, evento: EventoSimulado.EquipeLigada);
        centro.Avancar(TimeSpan.FromMinutes(5));
        Assert.DoesNotContain(centro.Fotografar().Alertas, a => a.Chave == "lotada");
    }

    [Fact]
    public void Esteira_parada_nao_move_nada()
    {
        var centro = Novo();
        centro.Avancar(TimeSpan.FromMinutes(1));
        Assert.True(Fazer(centro, TipoComando.PararEsteira).Ok);
        var antes = centro.Esteira.Caixas.Select(c => c.Posicao).ToList();
        centro.Avancar(TimeSpan.FromMinutes(1));
        Assert.Equal(antes, centro.Esteira.Caixas.Select(c => c.Posicao));
        Assert.False(Fazer(centro, TipoComando.PararEsteira).Ok);
    }

    [Fact]
    public void Troca_de_gaiola_so_recebe_de_novo_depois_da_confirmacao()
    {
        var centro = Novo();
        GaiolaFechada? fechada = null;
        centro.GaiolaFechada += g => { if (g.Rampa == 3) fechada = g; };
        Fazer(centro, TipoComando.AssumirRampa, 3);
        var rampa = centro.Triador.Rampa(3)!;
        AvancarAte(centro, () => rampa.Estado == EstadoRampa.Cheia);

        Assert.False(Fazer(centro, TipoComando.ColocarGaiolaNova, 3).Ok);
        Assert.True(Fazer(centro, TipoComando.FecharGaiola, 3).Ok);
        Assert.Equal(CentroDeDistribuicao.CapacidadeDaGaiola, fechada!.Quantidade);

        centro.Avancar(TimeSpan.FromMinutes(3));
        Assert.Equal(0, rampa.Quantidade);
        Assert.True(Fazer(centro, TipoComando.ColocarGaiolaNova, 3).Ok);
        AvancarAte(centro, () => rampa.Quantidade > 0);
    }

    [Fact]
    public void Destino_so_muda_com_a_gaiola_vazia()
    {
        var centro = Novo();
        Fazer(centro, TipoComando.AssumirRampa, 1);
        AvancarAte(centro, () => centro.Triador.Rampa(1)!.Quantidade > 0);

        Assert.False(Fazer(centro, TipoComando.MudarDestino, 1, destino: "RGS").Ok);
        Fazer(centro, TipoComando.FecharGaiola, 1);
        Assert.True(Fazer(centro, TipoComando.MudarDestino, 1, destino: "RGS").Ok);
        Assert.Equal("RGS", centro.Triador.Rampa(1)!.Destino!.Codigo);
    }

    [Fact]
    public void Nenhum_destino_fica_sem_rampa()
    {
        var centro = Novo();
        Fazer(centro, TipoComando.AssumirRampa, 3);
        var recusa = Fazer(centro, TipoComando.MudarDestino, 3, destino: "SPC");
        Assert.Equal("A rampa 3 é a única de Interior de SP. Abra outra antes.", recusa.Mensagem);

        // Com a segunda rampa da capital cobrindo o interior, a troca passa.
        Assert.True(Fazer(centro, TipoComando.MudarDestino, 11, destino: "ISP").Ok);
        Assert.True(Fazer(centro, TipoComando.MudarDestino, 3, destino: "SPC").Ok);
    }

    [Fact]
    public void Destinos_salvos_que_deixam_algum_sem_rampa_sao_ignorados()
    {
        var centro = new CentroDeDistribuicao(Inicio, 1, new Dictionary<int, string> { [3] = "SPC" });
        Assert.Equal("ISP", centro.Triador.Rampa(3)!.Destino!.Codigo);
    }

    [Fact]
    public void Operacao_segue_no_ritmo_depois_de_trocar_destinos()
    {
        var centro = Novo();
        Fazer(centro, TipoComando.MudarDestino, 11, destino: "ISP");
        Fazer(centro, TipoComando.MudarDestino, 3, destino: "SPC");
        centro.Avancar(TimeSpan.FromHours(2));

        Assert.True(centro.Fotografar().Ritmo.PorHora > 2_000);
        Assert.Equal(0, centro.Triador.Metricas.Erros);
    }

    [Fact]
    public void Pacote_errado_e_achado_e_volta_para_a_esteira()
    {
        var centro = Novo();
        for (var n = 1; n <= 11; n++) Fazer(centro, TipoComando.AssumirRampa, n);
        Fazer(centro, TipoComando.Simular, evento: EventoSimulado.RampaErrada);
        AvancarAte(centro, () => centro.Triador.Rampas.Any(r => r.Errados.Count > 0));

        var rampa = centro.Triador.Rampas.First(r => r.Errados.Count > 0);
        var errado = rampa.Errados[0];
        Assert.NotEqual(rampa.Destino!.Nome, errado.Destino);
        Assert.False(Fazer(centro, TipoComando.FecharGaiola, rampa.Numero).Ok);

        Assert.True(Fazer(centro, TipoComando.DevolverErrado, rampa.Numero, errado.Etiqueta).Ok);
        centro.Avancar(TimeSpan.FromSeconds(3));
        Assert.Contains(centro.Esteira.Caixas, c => c.Etiqueta == errado.Etiqueta);
        Assert.Equal(1, centro.Triador.Metricas.Erros);
    }

    [Fact]
    public void Conferencia_devolve_o_pacote_com_o_cep_digitado()
    {
        var centro = Novo();
        Fazer(centro, TipoComando.AssumirRampa, 12);
        AvancarAte(centro, () => centro.Triador.Conferencia.Count > 0);
        var etiqueta = centro.Triador.Conferencia[0].Etiqueta;

        Assert.False(Fazer(centro, TipoComando.ResolverConferencia, etiqueta: etiqueta, cep: "123").Ok);
        Assert.False(Fazer(centro, TipoComando.ResolverConferencia, etiqueta: etiqueta, cep: "10500-000").Ok);
        Assert.True(Fazer(centro, TipoComando.ResolverConferencia, etiqueta: etiqueta, cep: "30130-010").Ok);

        AvancarAte(centro, () => centro.Esteira.Caixas.Any(c => c.Etiqueta == etiqueta && c.Alvo == 5));
    }

    [Fact]
    public void Leitor_sujo_gera_alerta_e_ele_some_sozinho()
    {
        var centro = Novo();
        centro.Avancar(TimeSpan.FromMinutes(2));
        Fazer(centro, TipoComando.Simular, evento: EventoSimulado.LeitorSujo);
        AvancarAte(centro, () => centro.Fotografar().Alertas.Any(a => a.Chave == "leitor"), 1);
        centro.Avancar(TimeSpan.FromMinutes(5));
        Assert.DoesNotContain(centro.Fotografar().Alertas, a => a.Chave == "leitor");
    }

    [Theory]
    [InlineData(0)]
    [InlineData(99)]
    public void Rampa_que_nao_existe_e_recusada(int rampa) =>
        Assert.False(Fazer(Novo(), TipoComando.FecharGaiola, rampa).Ok);
}
