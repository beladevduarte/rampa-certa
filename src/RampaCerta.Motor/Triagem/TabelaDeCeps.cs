namespace RampaCerta.Motor.Triagem;

public sealed record Destino(string Codigo, string Nome);

public sealed record FaixaDeCep(int Inicio, int Fim, string Destino);

/// <summary>Diz para qual destino vai cada CEP. As faixas não podem se sobrepor.</summary>
public sealed class TabelaDeCeps
{
    private readonly FaixaDeCep[] _faixas;
    private readonly Dictionary<string, Destino> _destinos;

    public TabelaDeCeps(IEnumerable<Destino> destinos, IEnumerable<FaixaDeCep> faixas)
    {
        _destinos = destinos.ToDictionary(d => d.Codigo);
        _faixas = [.. faixas.OrderBy(f => f.Inicio)];

        for (var i = 0; i < _faixas.Length; i++)
        {
            var faixa = _faixas[i];
            if (faixa.Fim < faixa.Inicio)
                throw new ArgumentException($"Faixa invertida: {faixa.Inicio} a {faixa.Fim}.");
            if (!_destinos.ContainsKey(faixa.Destino))
                throw new ArgumentException($"Destino desconhecido: {faixa.Destino}.");
            if (i > 0 && faixa.Inicio <= _faixas[i - 1].Fim)
                throw new ArgumentException($"Faixas sobrepostas a partir de {faixa.Inicio}.");
        }
    }

    public IReadOnlyCollection<Destino> Destinos => _destinos.Values;

    public IReadOnlyList<FaixaDeCep> Faixas => _faixas;

    public Destino? DestinoPorCodigo(string codigo) => _destinos.GetValueOrDefault(codigo);

    public Destino? Localizar(Cep cep)
    {
        int inicio = 0, fim = _faixas.Length - 1;
        while (inicio <= fim)
        {
            var meio = (inicio + fim) / 2;
            var faixa = _faixas[meio];
            if (cep.Numero < faixa.Inicio) fim = meio - 1;
            else if (cep.Numero > faixa.Fim) inicio = meio + 1;
            else return _destinos[faixa.Destino];
        }
        return null;
    }

    public static TabelaDeCeps Brasil { get; } = new(
        [
            new("SPC", "São Paulo Capital"),
            new("GSP", "Grande São Paulo"),
            new("ISP", "Interior de SP"),
            new("RJE", "Rio e Espírito Santo"),
            new("MGE", "Minas Gerais"),
            new("PSC", "Paraná e SC"),
            new("RGS", "Rio Grande do Sul"),
            new("COE", "Centro-Oeste"),
            new("NDE", "Nordeste"),
            new("NOR", "Norte"),
        ],
        [
            new(01_000_000, 05_999_999, "SPC"),
            new(06_000_000, 07_999_999, "GSP"),
            new(08_000_000, 08_499_999, "SPC"),
            new(08_500_000, 09_999_999, "GSP"),
            new(11_000_000, 19_999_999, "ISP"),
            new(20_000_000, 29_999_999, "RJE"),
            new(30_000_000, 39_999_999, "MGE"),
            new(40_000_000, 65_999_999, "NDE"),
            new(66_000_000, 69_999_999, "NOR"),
            new(70_000_000, 76_799_999, "COE"),
            new(76_800_000, 77_999_999, "NOR"),
            new(78_000_000, 78_899_999, "COE"),
            new(79_000_000, 79_999_999, "COE"),
            new(80_000_000, 89_999_999, "PSC"),
            new(90_000_000, 99_999_999, "RGS"),
        ]);
}
