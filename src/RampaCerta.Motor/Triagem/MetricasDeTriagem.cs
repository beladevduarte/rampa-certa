namespace RampaCerta.Motor.Triagem;

/// <summary>Ritmo da última hora. Mede rampa e esteira, nunca a pessoa.</summary>
public sealed class MetricasDeTriagem
{
    private static readonly TimeSpan Janela = TimeSpan.FromMinutes(5);
    private readonly Queue<(DateTimeOffset Quando, int Rampa, bool Primeira)> _ultimaHora = new();
    private DateTimeOffset? _inicio;

    public int Total { get; private set; }
    public int Erros { get; private set; }

    internal void Registrar(int rampa, bool primeira, DateTimeOffset agora)
    {
        _inicio ??= agora;
        Total++;
        _ultimaHora.Enqueue((agora, rampa, primeira));
        while (_ultimaHora.Peek().Quando < agora.AddHours(-1)) _ultimaHora.Dequeue();
    }

    internal void RegistrarErro() => Erros++;

    /// <summary>Pacotes por hora, projetados pelos últimos cinco minutos.</summary>
    public int PorHora(DateTimeOffset agora, int? rampa = null)
    {
        if (_inicio is null) return 0;
        var medido = agora - _inicio.Value;
        if (medido > Janela) medido = Janela;
        if (medido < TimeSpan.FromSeconds(30)) return 0;
        var quantos = _ultimaHora.Count(p => p.Quando > agora - Janela && (rampa is null || p.Rampa == rampa));
        return (int)Math.Round(quantos / medido.TotalHours);
    }

    /// <summary>Parte dos pacotes que saiu na primeira passagem pelo leitor.</summary>
    public double DePrimeira => _ultimaHora.Count == 0 ? 1 : (double)_ultimaHora.Count(p => p.Primeira) / _ultimaHora.Count;

    /// <summary>Contagem de cada um dos últimos minutos, do mais antigo para o mais novo.</summary>
    public int[] PorMinuto(DateTimeOffset agora, int minutos)
    {
        var contagem = new int[minutos];
        foreach (var (quando, _, _) in _ultimaHora)
        {
            var atras = (int)(agora - quando).TotalMinutes;
            if (atras >= 0 && atras < minutos) contagem[minutos - 1 - atras]++;
        }
        return contagem;
    }
}
