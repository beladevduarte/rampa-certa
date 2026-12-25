import { Fonte, Ouvinte } from './fonte';
import { Comando, Resultado } from './modelos';

interface Motor {
  Planta(): string;
  Avancar(milissegundos: number): string;
  Executar(comando: string): string;
}

/** Roda o motor C# compilado para WebAssembly, sem servidor. */
export class FonteNavegador extends Fonte {
  private motor!: Motor;
  private ouvinte!: Ouvinte;

  async iniciar(ouvinte: Ouvinte): Promise<void> {
    const endereco = new URL('motor/dotnet.js', document.baseURI).href;
    const { dotnet } = await import(/* @vite-ignore */ endereco);
    const ambiente = await dotnet.create();
    const exportados = await ambiente.getAssemblyExports('RampaCerta.Navegador.dll');

    this.motor = exportados.RampaCerta.Navegador.Program;
    this.ouvinte = ouvinte;
    ouvinte.planta(JSON.parse(this.motor.Planta()));
    ouvinte.conexao(true);

    let antes = performance.now();
    const bater = () => {
      const agora = performance.now();
      // Aba em segundo plano dorme; ao voltar, recupera no máximo um minuto.
      this.avancar(Math.min(agora - antes, 60_000));
      antes = agora;
    };
    bater();
    setInterval(bater, 200);
  }

  async executar(comando: Comando): Promise<Resultado> {
    const resultado: Resultado = JSON.parse(this.motor.Executar(JSON.stringify(comando)));
    this.avancar(0);
    return resultado;
  }

  private avancar(milissegundos: number): void {
    this.ouvinte.quadro(JSON.parse(this.motor.Avancar(milissegundos)));
  }
}
