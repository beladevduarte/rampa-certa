namespace RampaCerta.Motor.Triagem;

public enum EstadoDesviador { Bom, Lento, NoLimite }

/// <summary>
/// Acompanha quanto o desviador demora para agir. Peça gasta fica lenta antes de falhar,
/// então dá para trocar com a rampa funcionando. No limite, a rampa para de receber:
/// um desvio atrasado jogaria o pacote no lugar errado.
/// </summary>
public sealed class Desviador
{
    public const int Normal = 120;
    public const int AvisarEm = 150;
    public const int Limite = 200;
    private const int Amostras = 8;

    private readonly Queue<int> _tempos = new();

    /// <summary>Média dos últimos acionamentos, para um valor solto não gerar aviso.</summary>
    public int Milissegundos => _tempos.Count < Amostras ? Normal : (int)Math.Round(_tempos.Average());

    public EstadoDesviador Estado =>
        Milissegundos >= Limite ? EstadoDesviador.NoLimite
        : Milissegundos >= AvisarEm ? EstadoDesviador.Lento
        : EstadoDesviador.Bom;

    /// <summary>Quantos pacotes ainda passam antes do limite, se o desgaste continuar no mesmo ritmo.</summary>
    public int? PacotesAteOLimite
    {
        get
        {
            if (Estado != EstadoDesviador.Lento) return null;
            var tempos = _tempos.ToArray();
            const int metade = Amostras / 2;
            var porPacote = (tempos[metade..].Average() - tempos[..metade].Average()) / metade;
            return porPacote < 0.5 ? null : (int)Math.Ceiling((Limite - tempos.Average()) / porPacote);
        }
    }

    public DateTimeOffset? LentoDesde { get; private set; }

    internal void Registrar(int milissegundos, DateTimeOffset agora)
    {
        _tempos.Enqueue(milissegundos);
        if (_tempos.Count > Amostras) _tempos.Dequeue();
        LentoDesde = Estado == EstadoDesviador.Bom ? null : LentoDesde ?? agora;
    }

    internal void Trocar()
    {
        _tempos.Clear();
        LentoDesde = null;
    }
}
