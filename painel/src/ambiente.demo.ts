import { Fonte } from './app/centro/fonte';
import { FonteNavegador } from './app/centro/fonte-navegador';

export const ambiente = { demonstracao: true, criarFonte: (): Fonte => new FonteNavegador() };
