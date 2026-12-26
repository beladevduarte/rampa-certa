using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.Data.Sqlite;

namespace RampaCerta.Testes;

public sealed class ApiTestes : IDisposable
{
    private readonly string _arquivo = Path.Combine(Path.GetTempPath(), $"rampa-{Guid.NewGuid():N}.db");
    private readonly List<IDisposable> _abertos = [];

    private WebApplicationFactory<Program> Subir()
    {
        var api = new WebApplicationFactory<Program>().WithWebHostBuilder(b =>
        {
            b.UseSetting("ConnectionStrings:Banco", $"Data Source={_arquivo}");
            b.UseSetting("Centro:MinutosDeAquecimento", "3");
        });
        _abertos.Add(api);
        return api;
    }

    public void Dispose()
    {
        foreach (var aberto in _abertos) aberto.Dispose();
        SqliteConnection.ClearAllPools();
        File.Delete(_arquivo);
    }

    private static Task<HttpResponseMessage> Mandar(HttpClient cliente, object comando) =>
        cliente.PostAsJsonAsync("/api/comandos", comando);

    private static async Task<JsonElement> Esperar(HttpClient cliente, string rota)
    {
        for (var i = 0; i < 50; i++)
        {
            var lista = await cliente.GetFromJsonAsync<JsonElement>(rota);
            if (lista.GetArrayLength() > 0) return lista;
            await Task.Delay(100);
        }
        throw new TimeoutException($"Nada gravado em {rota}.");
    }

    [Fact]
    public async Task Quadro_traz_as_rampas_com_texto_nos_estados()
    {
        var quadro = await Subir().CreateClient().GetFromJsonAsync<JsonElement>("/api/quadro");
        Assert.Equal(11, quadro.GetProperty("rampas").GetArrayLength());
        Assert.Equal(JsonValueKind.String, quadro.GetProperty("rampas")[0].GetProperty("estado").ValueKind);
        Assert.True(quadro.GetProperty("ritmo").GetProperty("total").GetInt32() > 0);
    }

    [Fact]
    public async Task Comando_aceito_responde_200_e_recusado_409()
    {
        var cliente = Subir().CreateClient();
        Assert.Equal(HttpStatusCode.OK, (await Mandar(cliente, new { tipo = "PararEsteira" })).StatusCode);

        var recusado = await Mandar(cliente, new { tipo = "PararEsteira" });
        Assert.Equal(HttpStatusCode.Conflict, recusado.StatusCode);
        var corpo = await recusado.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("A esteira já está parada.", corpo.GetProperty("mensagem").GetString());

        Assert.Equal(HttpStatusCode.BadRequest, (await Mandar(cliente, new { tipo = "Inventado" })).StatusCode);
    }

    [Theory]
    [InlineData("{}")]
    [InlineData("""{ "rampa": 3 }""")]
    [InlineData("null")]
    public async Task Comando_sem_tipo_e_recusado_e_nao_para_a_esteira(string corpo)
    {
        var cliente = Subir().CreateClient();
        var resposta = await cliente.PostAsync("/api/comandos", new StringContent(corpo, Encoding.UTF8, "application/json"));

        Assert.Equal(HttpStatusCode.BadRequest, resposta.StatusCode);
        Assert.True((await cliente.GetFromJsonAsync<JsonElement>("/api/quadro")).GetProperty("ligada").GetBoolean());
    }

    [Fact]
    public async Task Gaiola_fechada_fica_no_historico()
    {
        var cliente = Subir().CreateClient();
        var quadro = await cliente.GetFromJsonAsync<JsonElement>("/api/quadro");
        var rampa = quadro.GetProperty("rampas").EnumerateArray()
            .First(r => r.GetProperty("quantidade").GetInt32() > 0 && r.GetProperty("estado").GetString() == "Livre")
            .GetProperty("numero").GetInt32();

        (await Mandar(cliente, new { tipo = "FecharGaiola", rampa })).EnsureSuccessStatusCode();

        var gaiolas = await Esperar(cliente, "/api/gaiolas");
        Assert.Contains(gaiolas.EnumerateArray(), g => g.GetProperty("rampa").GetInt32() == rampa);
        Assert.EndsWith("Z", gaiolas[0].GetProperty("fechamentoUtc").GetString());
    }

    [Fact]
    public async Task Destino_trocado_continua_depois_de_reiniciar()
    {
        using (var primeira = Subir())
        {
            var cliente = primeira.CreateClient();
            await Mandar(cliente, new { tipo = "AssumirRampa", rampa = 11 });
            await Mandar(cliente, new { tipo = "FecharGaiola", rampa = 11 });
            (await Mandar(cliente, new { tipo = "MudarDestino", rampa = 11, destino = "MGE" })).EnsureSuccessStatusCode();
            await Esperar(cliente, "/api/acoes");
            await Task.Delay(300);
        }

        var quadro = await Subir().CreateClient().GetFromJsonAsync<JsonElement>("/api/quadro");
        Assert.Equal("MGE", quadro.GetProperty("rampas")[10].GetProperty("destino").GetProperty("codigo").GetString());
    }

    [Fact]
    public async Task Tempo_real_envia_quadros_seguidos()
    {
        var api = Subir();
        await using var conexao = new HubConnectionBuilder()
            .WithUrl(new Uri(api.Server.BaseAddress, "tempo-real"), o => o.HttpMessageHandlerFactory = _ => api.Server.CreateHandler())
            .Build();
        var chegaram = 0;
        var tres = new TaskCompletionSource();
        conexao.On<JsonElement>("quadro", _ => { if (Interlocked.Increment(ref chegaram) == 3) tres.TrySetResult(); });
        await conexao.StartAsync();
        await tres.Task.WaitAsync(TimeSpan.FromSeconds(10));
    }
}
