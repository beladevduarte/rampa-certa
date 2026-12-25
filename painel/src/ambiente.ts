import { Fonte } from './app/centro/fonte';
import { FonteServidor } from './app/centro/fonte-servidor';

export const ambiente = { demonstracao: false, criarFonte: (): Fonte => new FonteServidor() };
