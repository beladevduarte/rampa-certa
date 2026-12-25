using RampaCerta.Motor;

namespace RampaCerta.Testes;

public class OperacaoLongaTestes
{
    private static readonly DateTimeOffset Inicio = new(2026, 1, 5, 8, 0, 0, TimeSpan.Zero);

    [Theory]
    [InlineData(1)]
    [InlineData(2)]
    [InlineData(3)]
    public void Quatro_horas_de_operacao_sem_nenhum_pacote_na_rampa_errada(int semente)
    {
        var centro = new CentroDeDistribuicao(Inicio, semente);
        centro.Avancar(TimeSpan.FromHours(4));

        var metricas = centro.Triador.Metricas;
        Assert.True(metricas.Total > 8_000, $"Só {metricas.Total} pacotes.");
        Assert.Equal(0, metricas.Erros);
        Assert.True(metricas.DePrimeira > 0.8, $"De primeira: {metricas.DePrimeira:P1}");
        Assert.True(centro.Esteira.Fila < 20, $"Fila com {centro.Esteira.Fila}.");
    }
}
