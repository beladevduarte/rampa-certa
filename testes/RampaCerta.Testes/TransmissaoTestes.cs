using RampaCerta.Api;
using RampaCerta.Motor;

namespace RampaCerta.Testes;

public class TransmissaoTestes
{
    private static readonly Quadro Quadro = new CentroDeDistribuicao(DateTimeOffset.UnixEpoch, 1).Fotografar();

    [Fact]
    public void Painel_lento_nao_atrasa_os_outros_e_volta_a_receber()
    {
        var chegadas = new Dictionary<string, int> { ["lento"] = 0, ["bom"] = 0 };
        var preso = new TaskCompletionSource();
        var transmissao = new Transmissao((conexao, _) =>
        {
            chegadas[conexao]++;
            return conexao == "lento" ? preso.Task : Task.CompletedTask;
        });
        transmissao.Entrou("lento");
        transmissao.Entrou("bom");

        for (var i = 0; i < 10; i++) transmissao.Enviar(Quadro);
        Assert.Equal(10, chegadas["bom"]);
        Assert.Equal(1, chegadas["lento"]);

        preso.SetResult();
        transmissao.Enviar(Quadro);
        Assert.Equal(2, chegadas["lento"]);
    }

    [Fact]
    public void Quem_saiu_nao_recebe_mais()
    {
        var chegadas = 0;
        var transmissao = new Transmissao((_, _) => { chegadas++; return Task.CompletedTask; });
        transmissao.Entrou("a");
        transmissao.Saiu("a");
        transmissao.Enviar(Quadro);
        Assert.Equal(0, chegadas);
    }
}
