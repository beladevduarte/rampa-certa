using System.Diagnostics;
using System.Threading.Channels;
using Microsoft.EntityFrameworkCore;
using RampaCerta.Motor;
using RampaCerta.Motor.Triagem;

namespace RampaCerta.Api;

/// <summary>
/// Dono do centro em memória. O laço da esteira e os comandos do painel disputam a mesma
/// trava, e as gravações vão para uma fila para o banco nunca segurar a esteira.
/// </summary>
public sealed class CentroAoVivo(
    Transmissao transmissao, IServiceScopeFactory escopos, IConfiguration configuracao, ILogger<CentroAoVivo> log)
    : BackgroundService
{
    private static readonly TimeSpan Batida = TimeSpan.FromMilliseconds(100);
    private readonly object _trava = new();
    private readonly Channel<object> _gravacoes = Channel.CreateUnbounded<object>(new() { SingleReader = true });
    private CentroDeDistribuicao _centro = null!;

    public override async Task StartAsync(CancellationToken parar)
    {
        await using (var escopo = escopos.CreateAsyncScope())
        {
            var banco = escopo.ServiceProvider.GetRequiredService<Banco>();
            await banco.Database.MigrateAsync(parar);
            var destinos = await banco.Destinos.ToDictionaryAsync(d => d.Rampa, d => d.Codigo, parar);

            var aquecimento = TimeSpan.FromMinutes(configuracao.GetValue("Centro:MinutosDeAquecimento", 25));
            _centro = new(DateTimeOffset.Now - aquecimento, configuracao.GetValue("Centro:Semente", 7), destinos);
            _centro.Avancar(aquecimento);
            _centro.GaiolaFechada += gaiola => _gravacoes.Writer.TryWrite(gaiola);
        }
        await base.StartAsync(parar);
    }

    public Planta Planta => _centro.Planta;

    public Quadro Fotografar()
    {
        lock (_trava) return _centro.Fotografar();
    }

    public Resultado Executar(Comando comando)
    {
        // A ação entra na fila dentro da trava: fora dela, duas trocas de destino ao mesmo tempo
        // poderiam ser gravadas na ordem inversa da que valeu.
        lock (_trava)
        {
            var resultado = _centro.Executar(comando);
            if (resultado.Ok) _gravacoes.Writer.TryWrite(new Acao(comando, resultado.Mensagem, DateTime.UtcNow));
            return resultado;
        }
    }

    private sealed record Acao(Comando Comando, string Detalhe, DateTime QuandoUtc);

    protected override Task ExecuteAsync(CancellationToken parar) => Task.WhenAll(Rodar(parar), Gravar());

    private async Task Rodar(CancellationToken parar)
    {
        using var relogio = new PeriodicTimer(Batida);
        var medida = Stopwatch.StartNew();
        var impar = false;
        try
        {
            while (await relogio.WaitForNextTickAsync(parar))
            {
                var passou = medida.Elapsed;
                medida.Restart();
                Quadro? quadro = null;
                lock (_trava)
                {
                    _centro.Avancar(passou);
                    if (impar = !impar) quadro = _centro.Fotografar();
                }
                if (quadro is not null) transmissao.Enviar(quadro);
            }
        }
        catch (OperationCanceledException) { }
        finally { _gravacoes.Writer.TryComplete(); }
    }

    /// <summary>Continua até esvaziar a fila, mesmo com o servidor desligando.</summary>
    private async Task Gravar()
    {
        await foreach (var item in _gravacoes.Reader.ReadAllAsync())
        {
            try
            {
                await using var escopo = escopos.CreateAsyncScope();
                var banco = escopo.ServiceProvider.GetRequiredService<Banco>();
                if (item is GaiolaFechada gaiola) banco.Gaiolas.Add(Registrar(gaiola));
                else if (item is Acao acao) await Registrar(banco, acao);
                await banco.SaveChangesAsync();
            }
            catch (Exception erro)
            {
                log.LogError(erro, "Falha ao gravar {Item}", item);
            }
        }
    }

    private static GaiolaRegistrada Registrar(GaiolaFechada g) => new()
    {
        Codigo = g.Codigo, Rampa = g.Rampa, Destino = g.Destino, Quantidade = g.Quantidade, PesoGramas = g.PesoGramas,
        AberturaUtc = g.Abertura.UtcDateTime, FechamentoUtc = g.Fechamento.UtcDateTime,
    };

    private static async Task Registrar(Banco banco, Acao acao)
    {
        var comando = acao.Comando;
        banco.Acoes.Add(new()
        {
            QuandoUtc = acao.QuandoUtc, Tipo = comando.Tipo.ToString(), Rampa = comando.Rampa, Detalhe = acao.Detalhe,
        });

        if (comando is not { Tipo: TipoComando.MudarDestino, Rampa: { } rampa, Destino: { } codigo }) return;
        if (await banco.Destinos.FindAsync(rampa) is { } salvo) salvo.Codigo = codigo;
        else banco.Destinos.Add(new() { Rampa = rampa, Codigo = codigo });
    }
}
