namespace RampaCerta.Motor.Triagem;

public enum MotivoConferencia { EtiquetaNaoLida, CepSemRota, DestinoSemRampa, RampaIndisponivel }

public sealed record PacoteEmConferencia(
    string Etiqueta, MotivoConferencia Motivo, string? CepLido, int PesoGramas, DateTimeOffset Desde);

/// <summary>Alvo nulo significa dar mais uma volta na esteira.</summary>
public sealed record Decisao(int? Rampa, MotivoConferencia? Motivo);

/// <summary>
/// Decide a saída de cada pacote. Não conhece a esteira: recebe os avisos do leitor,
/// dos desviadores e dos sensores das rampas, venham eles de um CLP ou do simulador.
/// </summary>
public sealed class Triador
{
    public const int LeiturasAntesDaConferencia = 2;
    public const int VoltasAntesDaConferencia = 3;

    private sealed class Rastreio
    {
        public string? CepLido;
        public Destino? Destino;
        public int? Alvo;
        public MotivoConferencia? Motivo;
        public int Passagens;
    }

    private readonly TabelaDeCeps _ceps;
    private readonly SortedDictionary<int, Rampa> _rampas;
    private readonly Dictionary<string, Rastreio> _rastreios = [];
    private readonly List<PacoteEmConferencia> _conferencia = [];
    private readonly Queue<bool> _leituras = new();

    public Triador(TabelaDeCeps ceps, IEnumerable<Rampa> rampas, int rampaConferencia, int capacidadeConferencia)
    {
        _ceps = ceps;
        _rampas = new(rampas.ToDictionary(r => r.Numero));
        RampaConferencia = rampaConferencia;
        CapacidadeConferencia = capacidadeConferencia;
    }

    public int RampaConferencia { get; }
    public int CapacidadeConferencia { get; }
    public IReadOnlyCollection<Rampa> Rampas => _rampas.Values;
    public IReadOnlyList<PacoteEmConferencia> Conferencia => _conferencia;
    public TabelaDeCeps Ceps => _ceps;
    public MetricasDeTriagem Metricas { get; } = new();

    /// <summary>Parte das últimas 60 leituras que falhou.</summary>
    public double FalhasDeLeitura => _leituras.Count < 20 ? 0 : (double)_leituras.Count(ok => !ok) / _leituras.Count;

    public Rampa? Rampa(int numero) => _rampas.GetValueOrDefault(numero);

    public Decisao RegistrarLeitura(string etiqueta, string? cepLido)
    {
        if (!_rastreios.TryGetValue(etiqueta, out var pacote))
            _rastreios[etiqueta] = pacote = new Rastreio();

        pacote.Passagens++;
        pacote.CepLido = cepLido ?? pacote.CepLido;
        _leituras.Enqueue(cepLido is not null);
        if (_leituras.Count > 60) _leituras.Dequeue();

        var decisao = Decidir(pacote);
        pacote.Alvo = decisao.Rampa;
        pacote.Motivo = decisao.Motivo;
        return decisao;
    }

    private Decisao Decidir(Rastreio pacote)
    {
        if (pacote.CepLido is null)
            return pacote.Passagens < LeiturasAntesDaConferencia
                ? new(null, null)
                : ParaConferencia(MotivoConferencia.EtiquetaNaoLida);

        pacote.Destino = Cep.TentarLer(pacote.CepLido, out var cep) ? _ceps.Localizar(cep) : null;
        if (pacote.Destino is null) return ParaConferencia(MotivoConferencia.CepSemRota);

        var doDestino = _rampas.Values.Where(r => r.Destino == pacote.Destino).ToList();
        if (doDestino.Count == 0) return ParaConferencia(MotivoConferencia.DestinoSemRampa);

        // Com duas rampas para o mesmo destino, enche uma e guarda a outra: se as duas
        // enchessem juntas, não haveria onde soltar durante a troca de gaiola.
        var melhor = doDestino.Where(r => r.Disponivel)
            .OrderBy(r => r.Quantidade + ACaminho(r.Numero) >= r.Capacidade)
            .ThenByDescending(r => r.Ocupacao)
            .FirstOrDefault();
        if (melhor is not null) return new(melhor.Numero, null);

        return pacote.Passagens < VoltasAntesDaConferencia
            ? new(null, null)
            : ParaConferencia(MotivoConferencia.RampaIndisponivel);
    }

    private int ACaminho(int rampa) => _rastreios.Values.Count(p => p.Alvo == rampa);

    private Decisao ParaConferencia(MotivoConferencia motivo) =>
        _conferencia.Count < CapacidadeConferencia ? new(RampaConferencia, motivo) : new(null, motivo);

    /// <summary>
    /// Confere de novo na hora do desvio: entre o leitor e a rampa a gaiola pode ter
    /// enchido, travado ou mudado de destino. Pelo mesmo motivo, quem ficou sem saída aproveita
    /// qualquer rampa do seu destino que tenha liberado no caminho.
    /// </summary>
    public bool DeveDesviar(string etiqueta, int rampa)
    {
        if (!_rastreios.TryGetValue(etiqueta, out var pacote)) return false;
        if (rampa == RampaConferencia) return pacote.Alvo == rampa && _conferencia.Count < CapacidadeConferencia;

        var saida = _rampas[rampa];
        if (!saida.Disponivel || pacote.Destino is null || saida.Destino != pacote.Destino) return false;
        return pacote.Alvo is not { } alvo || alvo == rampa || alvo == RampaConferencia || !_rampas[alvo].Disponivel;
    }

    /// <summary>Aviso do sensor da rampa. Devolve falso quando o pacote caiu no lugar errado.</summary>
    public bool ConfirmarChegada(string etiqueta, int rampa, int pesoGramas, DateTimeOffset agora)
    {
        _rastreios.Remove(etiqueta, out var pacote);

        if (rampa == RampaConferencia)
        {
            _conferencia.Add(new(etiqueta, pacote?.Motivo ?? MotivoConferencia.EtiquetaNaoLida, pacote?.CepLido, pesoGramas, agora));
            return true;
        }

        var saida = _rampas[rampa];
        if (pacote?.Destino is null || saida.Destino != pacote.Destino)
        {
            saida.ReceberErrado(new(etiqueta, pacote?.CepLido, pacote?.Destino?.Nome, pesoGramas, agora));
            Metricas.RegistrarErro();
            return false;
        }

        saida.Receber(pesoGramas, agora);
        Metricas.Registrar(rampa, pacote.Passagens == 1, agora);
        return true;
    }

    internal PacoteEmConferencia? RetirarDaConferencia(string etiqueta)
    {
        var pacote = _conferencia.Find(p => p.Etiqueta == etiqueta);
        if (pacote is not null) _conferencia.Remove(pacote);
        return pacote;
    }
}
