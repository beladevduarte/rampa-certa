namespace RampaCerta.Motor.Triagem;

public readonly record struct Cep : IComparable<Cep>
{
    public const int Menor = 1_000_000;
    public const int Maior = 99_999_999;

    public int Numero { get; }

    private Cep(int numero) => Numero = numero;

    /// <summary>Aceita "01310-100", "01310100" e variações com ponto ou espaço.</summary>
    public static bool TentarLer(string? texto, out Cep cep)
    {
        cep = default;
        if (string.IsNullOrWhiteSpace(texto)) return false;

        var numero = 0;
        var digitos = 0;
        foreach (var c in texto)
        {
            if (c is '-' or '.' or ' ') continue;
            if (c is < '0' or > '9' || ++digitos > 8) return false;
            numero = numero * 10 + (c - '0');
        }

        if (digitos != 8 || numero < Menor) return false;
        cep = new Cep(numero);
        return true;
    }

    public static Cep De(int numero) => numero is >= Menor and <= Maior
        ? new Cep(numero)
        : throw new ArgumentOutOfRangeException(nameof(numero));

    public int CompareTo(Cep outro) => Numero.CompareTo(outro.Numero);

    public override string ToString() => $"{Numero / 1000:00000}-{Numero % 1000:000}";
}
