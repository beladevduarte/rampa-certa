using RampaCerta.Motor.Triagem;

namespace RampaCerta.Testes;

public class CepTestes
{
    [Theory]
    [InlineData("01310-100", "01310-100")]
    [InlineData("01310100", "01310-100")]
    [InlineData(" 13.300-000 ", "13300-000")]
    public void Le_os_formatos_comuns(string texto, string esperado)
    {
        Assert.True(Cep.TentarLer(texto, out var cep));
        Assert.Equal(esperado, cep.ToString());
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("0131010")]
    [InlineData("013101000")]
    [InlineData("0131A-100")]
    [InlineData("00000-123")]
    public void Recusa_o_que_nao_e_cep(string? texto) => Assert.False(Cep.TentarLer(texto, out _));

    [Theory]
    [InlineData("01000-000", "SPC")]
    [InlineData("05999-999", "SPC")]
    [InlineData("06000-000", "GSP")]
    [InlineData("08499-999", "SPC")]
    [InlineData("08500-000", "GSP")]
    [InlineData("13300-000", "ISP")]
    [InlineData("20040-002", "RJE")]
    [InlineData("70040-010", "COE")]
    [InlineData("76801-000", "NOR")]
    [InlineData("99999-999", "RGS")]
    public void Encontra_o_destino_inclusive_nas_bordas(string texto, string destino)
    {
        Cep.TentarLer(texto, out var cep);
        Assert.Equal(destino, TabelaDeCeps.Brasil.Localizar(cep)?.Codigo);
    }

    [Fact]
    public void Faixa_sem_rota_nao_tem_destino()
    {
        Cep.TentarLer("10500-000", out var cep);
        Assert.Null(TabelaDeCeps.Brasil.Localizar(cep));
    }

    [Fact]
    public void Nao_aceita_faixas_sobrepostas() => Assert.Throws<ArgumentException>(() =>
        new TabelaDeCeps([new("A", "A")], [new(1_000_000, 2_000_000, "A"), new(2_000_000, 3_000_000, "A")]));
}
