import { Tracado } from '../centro/modelos';

export interface Ponto { x: number; z: number; direcao: number }

export const raioDa = (t: Tracado) => t.curva / Math.PI;

/** Converte metros percorridos na esteira em posição no chão do galpão. */
export function pontoEm(metros: number, t: Tracado): Ponto {
  const s = ((metros % t.comprimento) + t.comprimento) % t.comprimento;
  const raio = raioDa(t);
  const meio = t.reta / 2;

  if (s < t.reta) return { x: s - meio, z: -raio, direcao: 0 };
  if (s < t.reta + t.curva) {
    const a = (s - t.reta) / raio - Math.PI / 2;
    return { x: meio + raio * Math.cos(a), z: raio * Math.sin(a), direcao: a + Math.PI / 2 };
  }
  if (s < 2 * t.reta + t.curva) return { x: meio - (s - t.reta - t.curva), z: raio, direcao: Math.PI };
  const a = (s - 2 * t.reta - t.curva) / raio + Math.PI / 2;
  return { x: -meio + raio * Math.cos(a), z: raio * Math.sin(a), direcao: a + Math.PI / 2 };
}

/** Menor diferença de "de" até "ate" andando na volta, com sinal. */
export function diferenca(de: number, ate: number, comprimento: number): number {
  const d = (((ate - de) % comprimento) + comprimento) % comprimento;
  return d > comprimento / 2 ? d - comprimento : d;
}
