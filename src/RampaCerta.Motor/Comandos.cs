namespace RampaCerta.Motor;

public enum TipoComando
{
    PararEsteira, LigarEsteira,
    FecharGaiola, ColocarGaiolaNova,
    TravarRampa, DestravarRampa,
    PedirAjuda, EncerrarAjuda,
    AssumirRampa, LiberarRampa,
    DevolverErrado,
    ResolverConferencia, SepararDevolucao,
    MudarDestino,
    Simular,
}

public enum EventoSimulado { Pico, LeitorSujo, RampaErrada, RampaTravada, EquipeLigada, EquipeDesligada }

public sealed record Comando(
    TipoComando Tipo, int? Rampa = null, string? Etiqueta = null, string? Cep = null,
    string? Destino = null, EventoSimulado? Evento = null);

public sealed record Resultado(bool Ok, string Mensagem)
{
    public static Resultado Feito(string mensagem) => new(true, mensagem);
    public static Resultado Recusado(string mensagem) => new(false, mensagem);
}
