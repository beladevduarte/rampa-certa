using System.Text.Json;
using System.Text.Json.Serialization;
using RampaCerta.Motor.Triagem;

namespace RampaCerta.Motor;

/// <summary>O que não muda durante a operação. O painel busca uma vez só.</summary>
public sealed record Planta(
    double Velocidade, int Meta, int DesviadorNormal, int DesviadorLimite, int RampaConferencia, QuadroTracado Tracado,
    IReadOnlyList<Destino> Destinos, IReadOnlyList<FaixaDeCep> Faixas);

/// <summary>Fotografia do centro num instante, enviada cinco vezes por segundo.</summary>
public sealed record Quadro(
    DateTimeOffset Agora, bool Ligada,
    IReadOnlyList<QuadroCaixa> Caixas, IReadOnlyList<QuadroRampa> Rampas,
    QuadroConferencia Conferencia, IReadOnlyList<Alerta> Alertas, QuadroRitmo Ritmo,
    IReadOnlyList<VoltasExtras> VoltasExtras,
    IReadOnlyList<QuadroDesvio> Desvios, QuadroSimulacao Simulacao);

public sealed record QuadroTracado(
    double Reta, double Curva, double Comprimento, double Entrada, double Leitor, IReadOnlyList<double> Rampas);

public sealed record QuadroCaixa(string Etiqueta, double Posicao, int? Rampa, bool Lida, int Voltas, int PesoGramas);

public sealed record QuadroRampa(
    int Numero, Destino Destino, EstadoRampa Estado, int Quantidade, int Capacidade, int PesoGramas,
    DateTimeOffset Desde, bool Assumida, bool Ajuda, IReadOnlyList<PacoteErrado> Errados, int PorHora,
    int? EncheEmSegundos, QuadroDesviador Desviador);

public sealed record QuadroDesviador(EstadoDesviador Estado, int Milissegundos, int? PacotesAteOLimite);

public sealed record QuadroConferencia(
    int Capacidade, bool Assumida, bool Ajuda, IReadOnlyList<QuadroPacoteConferencia> Pacotes);

public sealed record QuadroPacoteConferencia(
    string Etiqueta, MotivoConferencia Motivo, string? CepLido, string? CepImpresso, int PesoGramas, DateTimeOffset Desde);

public enum NivelAlerta { Agora, Logo }

public sealed record Alerta(string Chave, NivelAlerta Nivel, int? Rampa, string Titulo, string Acao, DateTimeOffset Desde);

public sealed record QuadroRitmo(
    int PorHora, double DePrimeira, int Total, int Erros, int Fila, int NaEsteira, int Lotacao, IReadOnlyList<int> PorMinuto);

public sealed record QuadroDesvio(long Sequencia, string Etiqueta, int Rampa);

public sealed record QuadroSimulacao(bool Equipe, bool Pico, bool LeitorSujo);

[JsonSourceGenerationOptions(JsonSerializerDefaults.Web, UseStringEnumConverter = true)]
[JsonSerializable(typeof(Planta))]
[JsonSerializable(typeof(Quadro))]
[JsonSerializable(typeof(Comando))]
[JsonSerializable(typeof(Resultado))]
public sealed partial class JsonDoMotor : JsonSerializerContext;
