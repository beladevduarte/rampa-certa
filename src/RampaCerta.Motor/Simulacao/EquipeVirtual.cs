using RampaCerta.Motor.Triagem;

namespace RampaCerta.Motor.Simulacao;

/// <summary>Atende as rampas que ninguém assumiu, com tempo de reação de gente.</summary>
internal sealed class EquipeVirtual(CentroDeDistribuicao centro, Triador triador, Random sorteio)
{
    private readonly Dictionary<int, (TipoComando Tarefa, DateTimeOffset Quando)> _tarefas = [];

    public bool Ligada { get; set; } = true;

    public void Avancar(DateTimeOffset agora)
    {
        if (!Ligada) return;

        foreach (var rampa in triador.Rampas)
            Atender(rampa.Numero, rampa.Assumida ? null : TarefaDa(rampa), agora);

        Atender(triador.RampaConferencia,
            centro.ConferenciaAssumida || triador.Conferencia.Count == 0 ? null : TipoComando.ResolverConferencia, agora);
    }

    private static TipoComando? TarefaDa(Rampa rampa) =>
        rampa.Errados.Count > 0 ? TipoComando.DevolverErrado
        : rampa.Estado switch
        {
            EstadoRampa.Travada => TipoComando.DestravarRampa,
            EstadoRampa.Cheia => TipoComando.FecharGaiola,
            EstadoRampa.TrocandoGaiola => TipoComando.ColocarGaiolaNova,
            _ => rampa.Desviador.Estado == EstadoDesviador.Bom ? null : TipoComando.TrocarDesviador,
        };

    private void Atender(int numero, TipoComando? tarefa, DateTimeOffset agora)
    {
        if (tarefa is null)
        {
            _tarefas.Remove(numero);
            return;
        }

        if (!_tarefas.TryGetValue(numero, out var marcada) || marcada.Tarefa != tarefa)
        {
            _tarefas[numero] = (tarefa.Value, agora.AddSeconds(Demora(tarefa.Value)));
            return;
        }

        if (agora < marcada.Quando) return;
        _tarefas.Remove(numero);
        centro.Executar(Montar(tarefa.Value, numero));
    }

    private double Demora(TipoComando tarefa)
    {
        var (minimo, maximo) = tarefa switch
        {
            TipoComando.FecharGaiola => (4, 14),
            TipoComando.ColocarGaiolaNova => (8, 16),
            TipoComando.DestravarRampa => (15, 28),
            TipoComando.TrocarDesviador => (25, 45),
            TipoComando.DevolverErrado => (10, 18),
            _ => (6, 14),
        };
        return minimo + sorteio.NextDouble() * (maximo - minimo);
    }

    private Comando Montar(TipoComando tarefa, int numero)
    {
        if (tarefa == TipoComando.DevolverErrado)
            return new(tarefa, numero, triador.Rampa(numero)!.Errados[0].Etiqueta);
        if (tarefa != TipoComando.ResolverConferencia)
            return new(tarefa, numero);

        var etiqueta = triador.Conferencia[0].Etiqueta;
        var impresso = centro.CepImpresso(etiqueta);
        return Cep.TentarLer(impresso, out _)
            ? new(tarefa, Etiqueta: etiqueta, Cep: impresso)
            : new(TipoComando.SepararDevolucao, Etiqueta: etiqueta);
    }
}
