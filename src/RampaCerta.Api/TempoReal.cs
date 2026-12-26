using System.Collections.Concurrent;
using Microsoft.AspNetCore.SignalR;
using RampaCerta.Motor;

namespace RampaCerta.Api;

public sealed class TempoReal(Transmissao transmissao) : Hub
{
    public override Task OnConnectedAsync()
    {
        transmissao.Entrou(Context.ConnectionId);
        return base.OnConnectedAsync();
    }

    public override Task OnDisconnectedAsync(Exception? erro)
    {
        transmissao.Saiu(Context.ConnectionId);
        return base.OnDisconnectedAsync(erro);
    }
}

/// <summary>
/// Envia os quadros sem esperar por ninguém. Um painel com o wi-fi ruim perde os quadros do meio
/// e recebe o próximo quando conseguir; a esteira e os outros painéis seguem no ritmo normal.
/// </summary>
public sealed class Transmissao(Func<string, Quadro, Task> enviar)
{
    private readonly ConcurrentDictionary<string, Task> _envios = new();

    public void Entrou(string conexao) => _envios[conexao] = Task.CompletedTask;

    public void Saiu(string conexao) => _envios.TryRemove(conexao, out _);

    public void Enviar(Quadro quadro)
    {
        foreach (var (conexao, anterior) in _envios)
            if (anterior.IsCompleted) _envios.TryUpdate(conexao, enviar(conexao, quadro), anterior);
    }
}
