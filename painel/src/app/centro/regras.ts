import { Alerta, Caixa, CausaDeVolta, FaixaDeCep, Planta, Rampa } from './modelos';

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
  if (rampa.desviador.estado === 'NoLimite') return 'urgente';
  if (rampa.estado === 'TrocandoGaiola' || rampa.desviador.estado === 'Lento' || rampa.quantidade >= rampa.capacidade * 0.8) return 'atencao';
  return 'bom';
}

export function situacaoDa(rampa: Rampa): string {
  if (rampa.errados.length) return 'Pacote errado';
  if (rampa.estado === 'Travada') return 'Travada';
  if (rampa.estado === 'Cheia') return 'Cheia';
  if (rampa.desviador.estado === 'NoLimite') return 'Desviador parado';
  if (rampa.estado === 'TrocandoGaiola') return 'Sem gaiola';
  const falta = rampa.encheEmSegundos;
  if (rampa.quantidade >= rampa.capacidade * 0.8 || (falta !== null && falta < 60)) return 'Quase cheia';
  return falta === null ? 'Livre' : `Enche: ${emQuantoTempo(falta)}`;
}

/** Previsão não tem precisão de segundos, então arredonda para minutos. */
export function emQuantoTempo(segundos: number): string {
  if (segundos < 60) return 'menos de 1 min';
  const minutos = Math.round(segundos / 60);
  return minutos < 60 ? `${minutos} min` : 'mais de 1 h';
}

/** Por que o pacote deu mais uma volta e o que fazer a respeito. */
export const CAUSAS: Record<CausaDeVolta, { nome: string; acao: string }> = {
  EtiquetaNaoLida: { nome: 'Etiqueta não lida', acao: 'Limpe o leitor e confira a impressão das etiquetas.' },
  GaiolaCheia: { nome: 'Gaiola cheia', acao: 'Deixe a próxima gaiola na rampa antes de encher.' },
  TrocaDeGaiola: { nome: 'Troca de gaiola', acao: 'Abra uma segunda rampa para o destino de mais volume.' },
  RampaTravada: { nome: 'Rampa travada', acao: 'Veja o que está prendendo na rampa.' },
  PacoteErrado: { nome: 'Pacote errado na rampa', acao: 'Tire o pacote errado para a rampa voltar.' },
  DesviadorNoLimite: { nome: 'Desviador no limite', acao: 'Troque o desviador quando ele avisar que está lento.' },
  ConferenciaCheia: { nome: 'Conferência cheia', acao: 'Reforce a conferência.' },
  DestinoMudou: { nome: 'Destino mudou', acao: 'Mude destinos com a esteira vazia desse destino.' },
};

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
