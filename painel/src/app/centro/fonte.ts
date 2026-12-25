import { Comando, Planta, Quadro, Resultado } from './modelos';

export interface Ouvinte {
  planta(planta: Planta): void;
  quadro(quadro: Quadro): void;
  conexao(ligada: boolean): void;
}

/** De onde vêm os dados: servidor .NET ou o mesmo motor rodando no navegador. */
export abstract class Fonte {
  abstract iniciar(ouvinte: Ouvinte): Promise<void>;
  abstract executar(comando: Comando): Promise<Resultado>;
}
