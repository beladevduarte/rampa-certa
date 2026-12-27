using RampaCerta.Motor.Triagem;

namespace RampaCerta.Testes;

public class TriadorTestes
{
    private static readonly DateTimeOffset Agora = new(2026, 1, 5, 8, 0, 0, TimeSpan.Zero);
    private const string Capital = "01310-100";
    private const string Minas = "30130-010";

    private static Triador Montar(int gaiola = 3, int conferencia = 5, params (int Numero, string Destino)[] rampas)
    {
        if (rampas.Length == 0) rampas = [(1, "SPC"), (2, "MGE")];
        var ceps = TabelaDeCeps.Brasil;
        return new Triador(ceps,
            rampas.Select(r => new Rampa(r.Numero, ceps.DestinoPorCodigo(r.Destino), gaiola, Agora)), 12, conferencia);
    }

    private static void Entregar(Triador triador, string etiqueta, string cep)
    {
        var rampa = triador.RegistrarLeitura(etiqueta, cep, Agora).Rampa!.Value;
        Assert.True(triador.DeveDesviar(etiqueta, rampa));
        Assert.True(triador.ConfirmarChegada(etiqueta, rampa, 500, Agora));
    }

    [Fact]
    public void Manda_para_a_rampa_do_destino()
    {
        var triador = Montar();
        Assert.Equal(2, triador.RegistrarLeitura("A", Minas, Agora).Rampa);
        Assert.False(triador.DeveDesviar("A", 1));
        Assert.True(triador.DeveDesviar("A", 2));
    }

    [Fact]
    public void Etiqueta_ilegivel_ganha_uma_segunda_leitura_antes_da_conferencia()
    {
        var triador = Montar();
        Assert.Null(triador.RegistrarLeitura("A", null, Agora).Rampa);
        Assert.Equal(new Decisao(12, MotivoConferencia.EtiquetaNaoLida), triador.RegistrarLeitura("A", null, Agora));
    }

    [Fact]
    public void Lembra_o_cep_se_a_segunda_leitura_falhar()
    {
        var triador = Montar(gaiola: 1);
        Entregar(triador, "cheia", Capital);
        Assert.Null(triador.RegistrarLeitura("A", Capital, Agora).Rampa);
        triador.Rampa(1)!.FecharGaiola(Agora);
        triador.Rampa(1)!.ColocarGaiolaNova(Agora);
        Assert.Equal(1, triador.RegistrarLeitura("A", null, Agora).Rampa);
    }

    [Fact]
    public void Cep_sem_rota_vai_direto_para_a_conferencia() =>
        Assert.Equal(new Decisao(12, MotivoConferencia.CepSemRota), Montar().RegistrarLeitura("A", "00000-123", Agora));

    [Fact]
    public void Destino_sem_rampa_vai_para_a_conferencia() =>
        Assert.Equal(new Decisao(12, MotivoConferencia.DestinoSemRampa), Montar().RegistrarLeitura("A", "90010-000", Agora));

    [Fact]
    public void Enche_uma_rampa_e_guarda_a_outra_para_a_troca()
    {
        var triador = Montar(3, 5, (1, "SPC"), (2, "SPC"));
        for (var i = 0; i < 4; i++) Entregar(triador, $"P{i}", Capital);
        Assert.Equal([3, 1], triador.Rampas.Select(r => r.Quantidade));
    }

    [Fact]
    public void Conta_quem_esta_a_caminho_antes_de_escolher_a_rampa()
    {
        var triador = Montar(2, 5, (1, "SPC"), (2, "SPC"));
        Assert.Equal([1, 1, 2], new[] { "A", "B", "C" }.Select(e => triador.RegistrarLeitura(e, Capital, Agora).Rampa!.Value));
    }

    [Fact]
    public void Quem_ficou_sem_saida_entra_se_a_rampa_liberar_no_caminho()
    {
        var triador = Montar(gaiola: 1);
        Entregar(triador, "cheia", Capital);
        Assert.Null(triador.RegistrarLeitura("A", Capital, Agora).Rampa);
        Assert.False(triador.DeveDesviar("A", 1));

        triador.Rampa(1)!.FecharGaiola(Agora);
        triador.Rampa(1)!.ColocarGaiolaNova(Agora);
        Assert.True(triador.DeveDesviar("A", 1));
        Assert.False(triador.DeveDesviar("A", 2));
    }

    [Fact]
    public void Com_a_gaiola_cheia_da_voltas_e_so_depois_vai_para_a_conferencia()
    {
        var triador = Montar(gaiola: 1);
        Entregar(triador, "cheia", Capital);

        Assert.Null(triador.RegistrarLeitura("A", Capital, Agora).Rampa);
        Assert.Null(triador.RegistrarLeitura("A", Capital, Agora).Rampa);
        Assert.Equal(new Decisao(12, MotivoConferencia.RampaIndisponivel), triador.RegistrarLeitura("A", Capital, Agora));
    }

    [Fact]
    public void Nao_desvia_se_a_gaiola_encheu_depois_da_leitura()
    {
        var triador = Montar(gaiola: 1);
        triador.RegistrarLeitura("A", Capital, Agora);
        Entregar(triador, "B", Capital);
        Assert.False(triador.DeveDesviar("A", 1));
    }

    [Fact]
    public void Nao_desvia_se_a_rampa_mudou_de_destino_no_caminho()
    {
        var triador = Montar();
        triador.RegistrarLeitura("A", Capital, Agora);
        triador.Rampa(1)!.MudarDestino(triador.Ceps.DestinoPorCodigo("RGS")!);
        Assert.False(triador.DeveDesviar("A", 1));
    }

    [Fact]
    public void Pacote_na_rampa_errada_bloqueia_a_rampa_e_nao_entra_na_gaiola()
    {
        var triador = Montar();
        triador.RegistrarLeitura("A", Minas, Agora);

        Assert.False(triador.ConfirmarChegada("A", 1, 500, Agora));

        var rampa = triador.Rampa(1)!;
        Assert.Equal(0, rampa.Quantidade);
        Assert.Equal("Minas Gerais", Assert.Single(rampa.Errados).Destino);
        Assert.False(rampa.Disponivel);
        Assert.Equal(1, triador.Metricas.Erros);
    }

    [Fact]
    public void Conferencia_cheia_mantem_o_pacote_na_esteira()
    {
        var triador = Montar(conferencia: 0);
        Assert.Null(triador.RegistrarLeitura("A", "00000-123", Agora).Rampa);
    }
}
