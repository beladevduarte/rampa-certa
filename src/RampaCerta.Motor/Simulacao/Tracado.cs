namespace RampaCerta.Motor.Simulacao;

/// <summary>Medidas da esteira em metros, contadas a partir do início da reta de cima.</summary>
public sealed record Tracado(double Reta, double Curva, double Entrada, double Leitor, IReadOnlyList<double> Rampas)
{
    public double Comprimento => 2 * (Reta + Curva);

    public static Tracado Padrao { get; } = new(
        Reta: 24, Curva: 6, Entrada: 57, Leitor: 2,
        Rampas: [5.5, 8.9, 12.3, 15.7, 19.1, 22.5, 31.5, 34.9, 38.3, 41.7, 45.1, 48.5]);

    public bool Cruza(double posicao, double passo, double ponto) =>
        (ponto - posicao + Comprimento) % Comprimento is var falta && falta > 0 && falta <= passo;

    public double Distancia(double a, double b)
    {
        var d = Math.Abs(a - b) % Comprimento;
        return Math.Min(d, Comprimento - d);
    }
}
