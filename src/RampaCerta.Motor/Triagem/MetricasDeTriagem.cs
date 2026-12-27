namespace RampaCerta.Motor.Triagem;

/// <summary>Por que um pacote passou pela rampa dele e continuou na esteira.</summary>
public enum CausaDeVolta
{
    EtiquetaNaoLida, GaiolaCheia, TrocaDeGaiola, RampaTravada, PacoteErrado, DesviadorNoLimite, ConferenciaCheia, DestinoMudou,
}

/// <summary>Voltas extras de uma causa e a rampa que mais pesou nela.</summary>
public sealed record VoltasExtras(CausaDeVolta Causa, int Quantidade, int? RampaMaisAfetada);

/// <summary>Ritmo da última hora. Mede rampa e esteira, nunca a pessoa.</summary>
public sealed class MetricasDeTriagem
{
    private static readonly TimeSpan Janela = TimeSpan.FromMinutes(5);
    private readonly Queue<(DateTimeOffset Quando, int Rampa, bool Primeira)> _ultimaHora = new();
    private readonly Queue<(DateTimeOffset Quando, CausaDeVolta Causa, int? Rampa)> _voltas = new();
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

    internal void RegistrarVolta(CausaDeVolta causa, int? rampa, DateTimeOffset agora) => _voltas.Enqueue((agora, causa, rampa));

    /// <summary>Voltas extras da última hora, da causa mais comum para a menos comum.</summary>
    public IReadOnlyList<VoltasExtras> VoltasPorCausa(DateTimeOffset agora)
    {
        while (_voltas.TryPeek(out var antiga) && antiga.Quando < agora.AddHours(-1)) _voltas.Dequeue();
        return [.. _voltas.GroupBy(v => v.Causa)
            .Select(g => new VoltasExtras(g.Key, g.Count(),
                g.Where(v => v.Rampa is not null).GroupBy(v => v.Rampa).OrderByDescending(r => r.Count()).ThenBy(r => r.Key).FirstOrDefault()?.Key))
            .OrderByDescending(v => v.Quantidade).ThenBy(v => v.Causa)];
    }

    /// <summary>Pacotes por hora, projetados pelos últimos cinco minutos ou pela janela pedida.</summary>
    public int PorHora(DateTimeOffset agora, int? rampa = null, TimeSpan? janela = null)
    {
        var periodo = janela ?? Janela;
        if (_inicio is null) return 0;
        var medido = agora - _inicio.Value;
        if (medido > periodo) medido = periodo;
        if (medido < TimeSpan.FromSeconds(30)) return 0;
        var quantos = _ultimaHora.Count(p => p.Quando > agora - periodo && (rampa is null || p.Rampa == rampa));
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
