namespace RampaCerta.Motor.Triagem;

public enum EstadoRampa { Livre, Cheia, Travada, TrocandoGaiola }

public sealed record PacoteErrado(string Etiqueta, string? CepLido, string? Destino, int PesoGramas, DateTimeOffset Desde);

public sealed record GaiolaFechada(
    string Codigo, int Rampa, string Destino, int Quantidade, int PesoGramas, DateTimeOffset Abertura, DateTimeOffset Fechamento);

/// <summary>
/// Saída da esteira com uma gaiola na ponta. Uma gaiola carrega um único destino,
/// por isso o destino da rampa só muda com a gaiola vazia.
/// </summary>
public sealed class Rampa(int numero, Destino? destino, int capacidade, DateTimeOffset agora)
{
    private readonly List<PacoteErrado> _errados = [];
    private bool _travada;
    private bool _trocando;
    private DateTimeOffset _abertura = agora;

    public int Numero { get; } = numero;
    public Destino? Destino { get; private set; } = destino;
    public int Capacidade { get; } = capacidade;
    public int Quantidade { get; private set; }
    public int PesoGramas { get; private set; }
    public DateTimeOffset Desde { get; private set; } = agora;
    public DateTimeOffset? AjudaDesde { get; private set; }
    public bool Assumida { get; private set; }
    public IReadOnlyList<PacoteErrado> Errados => _errados;
    public Desviador Desviador { get; } = new();

    public EstadoRampa Estado =>
        _travada ? EstadoRampa.Travada
        : _trocando ? EstadoRampa.TrocandoGaiola
        : Quantidade >= Capacidade ? EstadoRampa.Cheia
        : EstadoRampa.Livre;

    // Um pacote errado precisa sair antes que outros caiam em cima dele.
    public bool Disponivel => MotivoIndisponivel is null;

    public CausaDeVolta? MotivoIndisponivel =>
        _errados.Count > 0 ? CausaDeVolta.PacoteErrado
        : Desviador.Estado == EstadoDesviador.NoLimite ? CausaDeVolta.DesviadorNoLimite
        : Estado switch
        {
            EstadoRampa.Cheia => CausaDeVolta.GaiolaCheia,
            EstadoRampa.TrocandoGaiola => CausaDeVolta.TrocaDeGaiola,
            EstadoRampa.Travada => CausaDeVolta.RampaTravada,
            _ => null,
        };

    public double Ocupacao => (double)Quantidade / Capacidade;

    internal void Receber(int pesoGramas, DateTimeOffset agora)
    {
        Quantidade++;
        PesoGramas += pesoGramas;
        if (Quantidade == Capacidade) Desde = agora;
    }

    internal void ReceberErrado(PacoteErrado pacote) => _errados.Add(pacote);

    internal PacoteErrado? RetirarErrado(string etiqueta)
    {
        var pacote = _errados.Find(p => p.Etiqueta == etiqueta);
        if (pacote is not null) _errados.Remove(pacote);
        return pacote;
    }

    internal GaiolaFechada FecharGaiola(DateTimeOffset agora)
    {
        var gaiola = new GaiolaFechada(
            $"R{Numero:00}-{agora:yyMMdd-HHmmss}", Numero, Destino!.Nome, Quantidade, PesoGramas, _abertura, agora);
        Quantidade = 0;
        PesoGramas = 0;
        _trocando = true;
        Desde = agora;
        return gaiola;
    }

    internal void ColocarGaiolaNova(DateTimeOffset agora)
    {
        _trocando = false;
        _abertura = agora;
        Desde = agora;
    }

    internal void Travar(DateTimeOffset agora) { _travada = true; Desde = agora; }

    internal void Destravar(DateTimeOffset agora) { _travada = false; Desde = agora; }

    internal void PedirAjuda(DateTimeOffset agora) => AjudaDesde ??= agora;

    internal void EncerrarAjuda() => AjudaDesde = null;

    internal void Assumir(bool assumida) => Assumida = assumida;

    internal void MudarDestino(Destino destino) => Destino = destino;
}
