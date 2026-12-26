import { Alerta, Caixa, FaixaDeCep, Planta, Rampa } from './modelos';

/** Cada corredor tem uma cor, para a pessoa se achar de longe. A cor nunca indica problema. */
export type Corredor = 'azul' | 'roxo' | 'petroleo' | 'rosa' | 'grafite';

export function corredorDa(rampa: number): Corredor {
  if (rampa <= 3) return 'azul';
  if (rampa <= 6) return 'roxo';
  if (rampa <= 9) return 'petroleo';
  if (rampa <= 11) return 'rosa';
  return 'grafite';
}

export type Tom = 'bom' | 'atencao' | 'urgente';

export function tomDa(rampa: Rampa): Tom {
  if (rampa.estado === 'Cheia' || rampa.estado === 'Travada' || rampa.errados.length || rampa.ajuda) return 'urgente';
  if (rampa.estado === 'TrocandoGaiola' || rampa.quantidade >= rampa.capacidade * 0.8) return 'atencao';
  return 'bom';
}

export function situacaoDa(rampa: Rampa): string {
  if (rampa.errados.length) return 'Pacote errado';
  if (rampa.estado === 'Travada') return 'Travada';
  if (rampa.estado === 'Cheia') return 'Cheia';
  if (rampa.estado === 'TrocandoGaiola') return 'Sem gaiola';
  return rampa.quantidade >= rampa.capacidade * 0.8 ? 'Quase cheia' : 'Recebendo';
}

/** Destino sem rampa entope a esteira, então a única rampa de um destino não pode mudar. */
export const unicaDoDestino = (rampa: Rampa, rampas: Rampa[]): boolean =>
  !rampas.some((r) => r.numero !== rampa.numero && r.destino.codigo === rampa.destino.codigo);

/** Segundos até cada pacote chegar à rampa, do mais próximo para o mais distante. */
export function chegandoNa(rampa: number, caixas: Caixa[], planta: Planta): number[] {
  const { comprimento, rampas } = planta.tracado;
  const ponto = rampas[rampa - 1];
  return caixas
    .filter((c) => c.rampa === rampa)
    .map((c) => ((ponto - c.posicao + comprimento) % comprimento) / planta.velocidade)
    .sort((a, b) => a - b);
}

export const soNumeros = (texto: string) => texto.replace(/\D/g, '');

export function formatarCep(texto: string): string {
  const numeros = soNumeros(texto).slice(0, 8);
  return numeros.length > 5 ? `${numeros.slice(0, 5)}-${numeros.slice(5)}` : numeros;
}

export function destinoDoCep(cep: string, faixas: FaixaDeCep[]): string | null {
  const numeros = soNumeros(cep);
  if (numeros.length !== 8) return null;
  const valor = Number(numeros);
  return faixas.find((f) => valor >= f.inicio && valor <= f.fim)?.destino ?? null;
}

export function haQuantoTempo(desde: string, agora: string): string {
  const segundos = Math.max(0, Math.round((Date.parse(agora) - Date.parse(desde)) / 1000));
  if (segundos < 60) return `${segundos} s`;
  const minutos = Math.floor(segundos / 60);
  return minutos < 60 ? `${minutos} min` : `${Math.floor(minutos / 60)} h ${minutos % 60} min`;
}

export const numero = (valor: number) => valor.toLocaleString('pt-BR');
export const quilos = (gramas: number) =>
  `${(gramas / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} kg`;

export const rotaDoAlerta = (alerta: Alerta, conferencia: number): string[] | null =>
  alerta.rampa === null ? null : alerta.rampa === conferencia ? ['/conferencia'] : ['/rampa', String(alerta.rampa)];
