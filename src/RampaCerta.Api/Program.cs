using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using RampaCerta.Api;
using RampaCerta.Motor;

var construtor = WebApplication.CreateBuilder(args);
var servicos = construtor.Services;

servicos.AddDbContext<Banco>(o => o.UseSqlite(construtor.Configuration.GetConnectionString("Banco")));
servicos.AddSingleton(s =>
{
    var painel = s.GetRequiredService<IHubContext<TempoReal>>();
    return new Transmissao((conexao, quadro) => painel.Clients.Client(conexao).SendAsync("quadro", quadro));
});
servicos.AddSingleton<CentroAoVivo>();
servicos.AddHostedService(s => s.GetRequiredService<CentroAoVivo>());
servicos.AddProblemDetails();
servicos.Configure<RouteHandlerOptions>(o => o.ThrowOnBadRequest = false);
servicos.ConfigureHttpJsonOptions(o => o.SerializerOptions.TypeInfoResolverChain.Insert(0, JsonDoMotor.Default));
servicos.AddSignalR().AddJsonProtocol(o => o.PayloadSerializerOptions.TypeInfoResolverChain.Insert(0, JsonDoMotor.Default));

var app = construtor.Build();

app.UseExceptionHandler();
app.UseStatusCodePages();
app.UseDefaultFiles();
app.UseStaticFiles();

app.MapHub<TempoReal>("/tempo-real");

var api = app.MapGroup("/api");

api.MapGet("/planta", (CentroAoVivo centro) => centro.Planta);
api.MapGet("/quadro", (CentroAoVivo centro) => centro.Fotografar());

// Recusa de regra (gaiola vazia, rampa travada) é conflito com o estado atual, não erro de formato.
api.MapPost("/comandos", (Comando comando, CentroAoVivo centro) =>
{
    var resultado = centro.Executar(comando);
    return Results.Json(resultado, statusCode: resultado.Ok ? StatusCodes.Status200OK : StatusCodes.Status409Conflict);
});

api.MapGet("/gaiolas", async (Banco banco, int? quantas) =>
    await banco.Gaiolas.AsNoTracking()
        .OrderByDescending(g => g.FechamentoUtc)
        .Take(Math.Clamp(quantas ?? 50, 1, 200))
        .ToListAsync());

api.MapGet("/acoes", async (Banco banco, int? quantas) =>
    await banco.Acoes.AsNoTracking()
        .OrderByDescending(a => a.Id)
        .Take(Math.Clamp(quantas ?? 50, 1, 200))
        .ToListAsync());

app.MapFallbackToFile("index.html");

app.Run();

public partial class Program;
