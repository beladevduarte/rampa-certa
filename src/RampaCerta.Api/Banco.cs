using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;

namespace RampaCerta.Api;

public sealed class Banco(DbContextOptions<Banco> opcoes) : DbContext(opcoes)
{
    public DbSet<GaiolaRegistrada> Gaiolas => Set<GaiolaRegistrada>();
    public DbSet<DestinoDaRampa> Destinos => Set<DestinoDaRampa>();
    public DbSet<AcaoRegistrada> Acoes => Set<AcaoRegistrada>();

    // O SQLite não guarda fuso: sem isto a data volta sem o "Z" e o cliente lê como hora local.
    protected override void ConfigureConventions(ModelConfigurationBuilder convencoes) =>
        convencoes.Properties<DateTime>().HaveConversion<SempreUtc>();

    private sealed class SempreUtc() : ValueConverter<DateTime, DateTime>(d => d, d => DateTime.SpecifyKind(d, DateTimeKind.Utc));

    protected override void OnModelCreating(ModelBuilder modelo)
    {
        modelo.Entity<GaiolaRegistrada>(e =>
        {
            e.HasKey(g => g.Codigo);
            e.Property(g => g.Codigo).HasMaxLength(20);
            e.Property(g => g.Destino).HasMaxLength(60);
            e.HasIndex(g => g.FechamentoUtc);
        });
        modelo.Entity<DestinoDaRampa>(e =>
        {
            e.HasKey(d => d.Rampa);
            e.Property(d => d.Rampa).ValueGeneratedNever();
            e.Property(d => d.Codigo).HasMaxLength(3);
        });
        modelo.Entity<AcaoRegistrada>(e =>
        {
            e.Property(a => a.Tipo).HasMaxLength(30);
            e.Property(a => a.Detalhe).HasMaxLength(200);
            e.HasIndex(a => a.QuandoUtc);
        });
    }
}

public sealed class GaiolaRegistrada
{
    public required string Codigo { get; init; }
    public int Rampa { get; init; }
    public required string Destino { get; init; }
    public int Quantidade { get; init; }
    public int PesoGramas { get; init; }
    public DateTime AberturaUtc { get; init; }
    public DateTime FechamentoUtc { get; init; }
}

public sealed class DestinoDaRampa
{
    public int Rampa { get; init; }
    public required string Codigo { get; set; }
}

public sealed class AcaoRegistrada
{
    public int Id { get; init; }
    public DateTime QuandoUtc { get; init; }
    public required string Tipo { get; init; }
    public int? Rampa { get; init; }
    public required string Detalhe { get; init; }
}
