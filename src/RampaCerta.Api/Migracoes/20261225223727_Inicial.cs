using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace RampaCerta.Api.Migracoes
{
    /// <inheritdoc />
    public partial class Inicial : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "Acoes",
                columns: table => new
                {
                    Id = table.Column<int>(type: "INTEGER", nullable: false)
                        .Annotation("Sqlite:Autoincrement", true),
                    QuandoUtc = table.Column<DateTime>(type: "TEXT", nullable: false),
                    Tipo = table.Column<string>(type: "TEXT", maxLength: 30, nullable: false),
                    Rampa = table.Column<int>(type: "INTEGER", nullable: true),
                    Detalhe = table.Column<string>(type: "TEXT", maxLength: 200, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Acoes", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "Destinos",
                columns: table => new
                {
                    Rampa = table.Column<int>(type: "INTEGER", nullable: false),
                    Codigo = table.Column<string>(type: "TEXT", maxLength: 3, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Destinos", x => x.Rampa);
                });

            migrationBuilder.CreateTable(
                name: "Gaiolas",
                columns: table => new
                {
                    Codigo = table.Column<string>(type: "TEXT", maxLength: 20, nullable: false),
                    Rampa = table.Column<int>(type: "INTEGER", nullable: false),
                    Destino = table.Column<string>(type: "TEXT", maxLength: 60, nullable: false),
                    Quantidade = table.Column<int>(type: "INTEGER", nullable: false),
                    PesoGramas = table.Column<int>(type: "INTEGER", nullable: false),
                    AberturaUtc = table.Column<DateTime>(type: "TEXT", nullable: false),
                    FechamentoUtc = table.Column<DateTime>(type: "TEXT", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Gaiolas", x => x.Codigo);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Acoes_QuandoUtc",
                table: "Acoes",
                column: "QuandoUtc");

            migrationBuilder.CreateIndex(
                name: "IX_Gaiolas_FechamentoUtc",
                table: "Gaiolas",
                column: "FechamentoUtc");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "Acoes");

            migrationBuilder.DropTable(
                name: "Destinos");

            migrationBuilder.DropTable(
                name: "Gaiolas");
        }
    }
}
