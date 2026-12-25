using System.Runtime.InteropServices.JavaScript;
using System.Runtime.Versioning;
using System.Text.Json;
using RampaCerta.Motor;

namespace RampaCerta.Navegador;

/// <summary>O mesmo motor do servidor, exposto ao JavaScript para a demonstração sem servidor.</summary>
[SupportedOSPlatform("browser")]
public static partial class Program
{
    private static readonly CentroDeDistribuicao Centro = Aquecer();

    public static void Main() { }

    private static CentroDeDistribuicao Aquecer()
    {
        var aquecimento = TimeSpan.FromMinutes(21);
        var centro = new CentroDeDistribuicao(DateTimeOffset.UtcNow - aquecimento, Environment.TickCount);
        centro.Avancar(aquecimento);
        return centro;
    }

    [JSExport]
    public static string Planta() => JsonSerializer.Serialize(Centro.Planta, JsonDoMotor.Default.Planta);

    [JSExport]
    public static string Avancar(double milissegundos)
    {
        Centro.Avancar(TimeSpan.FromMilliseconds(milissegundos));
        return JsonSerializer.Serialize(Centro.Fotografar(), JsonDoMotor.Default.Quadro);
    }

    [JSExport]
    public static string Executar(string json)
    {
        var comando = JsonSerializer.Deserialize(json, JsonDoMotor.Default.Comando)!;
        return JsonSerializer.Serialize(Centro.Executar(comando), JsonDoMotor.Default.Resultado);
    }
}
