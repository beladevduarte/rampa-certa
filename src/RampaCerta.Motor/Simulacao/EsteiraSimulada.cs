using RampaCerta.Motor.Triagem;

namespace RampaCerta.Motor.Simulacao;

public sealed class Caixa
{
    public required string Etiqueta { get; init; }
    public required string CepImpresso { get; init; }
    public required int PesoGramas { get; init; }
    public bool Legivel { get; init; } = true;
    public double Posicao { get; internal set; }
    public int Voltas { get; internal set; }
    public int? Alvo { get; internal set; }
    public bool Lida { get; internal set; }
}

public sealed record Desvio(long Sequencia, string Etiqueta, int Rampa, DateTimeOffset Quando);

/// <summary>Faz o papel do equipamento: move as caixas e aciona leitor, desviadores e sensores.</summary>
public sealed class EsteiraSimulada(Triador triador, Tracado tracado, Random sorteio)
{
    public const double Velocidade = 1.5;
    private const double EspacoEntreCaixas = 1.1;
    private const int LimiteDaFila = 300;

    private static readonly (string Destino, int Peso)[] Demanda =
    [
        ("SPC", 24), ("GSP", 14), ("ISP", 16), ("RJE", 11), ("MGE", 10),
        ("PSC", 9), ("RGS", 5), ("COE", 4), ("NDE", 5), ("NOR", 2),
    ];

    private readonly List<Caixa> _caixas = [];
    private readonly LinkedList<Caixa> _fila = new();
    private readonly Queue<Desvio> _desvios = new();
    private readonly Dictionary<string, string> _impressos = [];
    private double _chegadas;
    private long _sequencia;
    private int _proximaEtiqueta = 48_210_000;

    public bool Ligada { get; private set; } = true;
    public Tracado Tracado { get; } = tracado;
    public IReadOnlyList<Caixa> Caixas => _caixas;
    public IReadOnlyCollection<Desvio> DesviosRecentes => _desvios;
    public int Fila => _fila.Count;

    /// <summary>
    /// A entrada fecha com 65% dos lugares ocupados. Perto de 75% quase não sobra vão inteiro
    /// entre as caixas, e a esteira pararia de receber sem ninguém saber o motivo.
    /// </summary>
    public int Lotacao => (int)(Tracado.Comprimento / EspacoEntreCaixas * 0.65);
    public bool Lotada => _caixas.Count >= Lotacao;

    public DateTimeOffset PicoAte { get; internal set; }
    public DateTimeOffset LeitorSujoAte { get; internal set; }
    public bool ErrarProximoDesvio { get; internal set; }

    private readonly Dictionary<int, double> _atrasoDoDesviador = [];
    private readonly HashSet<int> _desgastando = [];

    internal void GastarDesviador(int rampa) => _desgastando.Add(rampa);

    internal void TrocarDesviador(int rampa)
    {
        _desgastando.Remove(rampa);
        _atrasoDoDesviador.Remove(rampa);
    }

    internal void Ligar(bool ligada) => Ligada = ligada;

    public void Avancar(TimeSpan intervalo, DateTimeOffset agora)
    {
        while (_desvios.Count > 0 && _desvios.Peek().Quando < agora.AddSeconds(-2)) _desvios.Dequeue();
        if (!Ligada) return;

        ReceberDoPatio(intervalo, agora);
        Mover(Velocidade * intervalo.TotalSeconds, agora);
        ColocarNaEsteira();
    }

    private void Mover(double passo, DateTimeOffset agora)
    {
        for (var i = _caixas.Count - 1; i >= 0; i--)
        {
            var caixa = _caixas[i];
            if (Tracado.Cruza(caixa.Posicao, passo, Tracado.Leitor)) PassarNoLeitor(caixa, agora);

            var saiu = false;
            for (var r = 0; r < Tracado.Rampas.Count && !saiu; r++)
                if (Tracado.Cruza(caixa.Posicao, passo, Tracado.Rampas[r]))
                    saiu = PassarNoDesviador(caixa, r + 1, agora);

            if (saiu) _caixas.RemoveAt(i);
            else caixa.Posicao = (caixa.Posicao + passo) % Tracado.Comprimento;
        }
    }

    private void PassarNoLeitor(Caixa caixa, DateTimeOffset agora)
    {
        // Etiqueta amassada às vezes é lida na segunda volta, quando a caixa passa em outro ângulo.
        var leu = caixa.Legivel || sorteio.NextDouble() < 0.35;
        if (agora < LeitorSujoAte && sorteio.NextDouble() < 0.4) leu = false;

        var decisao = triador.RegistrarLeitura(caixa.Etiqueta, leu ? caixa.CepImpresso : null, agora);
        caixa.Alvo = decisao.Rampa;
        caixa.Lida = leu || caixa.Lida;
        caixa.Voltas++;
    }

    private bool PassarNoDesviador(Caixa caixa, int rampa, DateTimeOffset agora)
    {
        if (!triador.DeveDesviar(caixa.Etiqueta, rampa) && !DesviaErrado(caixa, rampa)) return false;

        triador.RegistrarAcionamento(rampa, Acionar(rampa), agora);
        triador.ConfirmarChegada(caixa.Etiqueta, rampa, caixa.PesoGramas, agora);
        if (rampa == triador.RampaConferencia) _impressos[caixa.Etiqueta] = caixa.CepImpresso;
        _desvios.Enqueue(new(++_sequencia, caixa.Etiqueta, rampa, agora));
        return true;
    }

    /// <summary>Peça boa perde quase nada por uso. A gasta piora a cada pacote.</summary>
    private int Acionar(int rampa)
    {
        var atraso = _atrasoDoDesviador.GetValueOrDefault(rampa) + (_desgastando.Contains(rampa) ? 5 : 0.01);
        _atrasoDoDesviador[rampa] = atraso;
        return (int)Math.Round(Desviador.Normal + atraso + sorteio.Next(-4, 5));
    }

    private bool DesviaErrado(Caixa caixa, int rampa)
    {
        if (!ErrarProximoDesvio || caixa.Alvo is null || caixa.Alvo == triador.RampaConferencia) return false;
        if (triador.Rampa(rampa) is not { Disponivel: true } saida) return false;
        if (saida.Destino == triador.Rampa(caixa.Alvo.Value)?.Destino) return false;
        ErrarProximoDesvio = false;
        return true;
    }

    private void ColocarNaEsteira()
    {
        if (_fila.First is null || Lotada) return;
        if (_caixas.Exists(c => Tracado.Distancia(c.Posicao, Tracado.Entrada) < EspacoEntreCaixas)) return;

        var caixa = _fila.First.Value;
        _fila.RemoveFirst();
        caixa.Posicao = Tracado.Entrada;
        _caixas.Add(caixa);
    }

    private void ReceberDoPatio(TimeSpan intervalo, DateTimeOffset agora)
    {
        if (_fila.Count >= LimiteDaFila) return;
        var porSegundo = agora < PicoAte ? 1.3 : 0.8;
        _chegadas += porSegundo * intervalo.TotalSeconds * (0.5 + sorteio.NextDouble());
        for (; _chegadas >= 1; _chegadas--) _fila.AddLast(NovaCaixa());
    }

    private Caixa NovaCaixa() => new()
    {
        Etiqueta = $"BR{_proximaEtiqueta++}",
        CepImpresso = sorteio.NextDouble() < 0.003 ? $"00000-{sorteio.Next(1000):000}" : SortearCep().ToString(),
        PesoGramas = 150 + (int)(Math.Pow(sorteio.NextDouble(), 2.2) * 9_000),
        Legivel = sorteio.NextDouble() >= 0.025,
    };

    private Cep SortearCep()
    {
        var ponto = sorteio.Next(Demanda.Sum(d => d.Peso));
        var destino = Demanda.First(d => (ponto -= d.Peso) < 0).Destino;
        var faixas = triador.Ceps.Faixas.Where(f => f.Destino == destino).ToList();
        var faixa = faixas[sorteio.Next(faixas.Count)];
        return Cep.De(sorteio.Next(faixa.Inicio, faixa.Fim + 1));
    }

    /// <summary>Pacote que passou pela conferência volta com etiqueta nova e entra na frente.</summary>
    internal void Devolver(string etiqueta, string cep, int pesoGramas)
    {
        _impressos.Remove(etiqueta);
        _fila.AddFirst(new Caixa { Etiqueta = etiqueta, CepImpresso = cep, PesoGramas = pesoGramas });
    }

    internal void Descartar(string etiqueta) => _impressos.Remove(etiqueta);

    /// <summary>O que uma pessoa lê na caixa parada na conferência, mesmo com o código de barras ruim.</summary>
    public string? CepImpresso(string etiqueta) => _impressos.GetValueOrDefault(etiqueta);
}
