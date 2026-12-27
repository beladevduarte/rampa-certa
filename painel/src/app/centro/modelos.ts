export type EstadoRampa = 'Livre' | 'Cheia' | 'Travada' | 'TrocandoGaiola';
export type MotivoConferencia = 'EtiquetaNaoLida' | 'CepSemRota' | 'DestinoSemRampa' | 'RampaIndisponivel';

export type EstadoDesviador = 'Bom' | 'Lento' | 'NoLimite';
export type CausaDeVolta =
  | 'EtiquetaNaoLida' | 'GaiolaCheia' | 'TrocaDeGaiola' | 'RampaTravada' | 'PacoteErrado'
  | 'DesviadorNoLimite' | 'ConferenciaCheia' | 'DestinoMudou';

export interface Destino { codigo: string; nome: string }
export interface FaixaDeCep { inicio: number; fim: number; destino: string }

export interface Tracado {
  reta: number; curva: number; comprimento: number; entrada: number; leitor: number; rampas: number[];
}

export interface Planta {
  velocidade: number; meta: number; desviadorNormal: number; desviadorLimite: number; rampaConferencia: number; tracado: Tracado; destinos: Destino[]; faixas: FaixaDeCep[];
}

export interface Caixa {
  etiqueta: string; posicao: number; rampa: number | null; lida: boolean; voltas: number; pesoGramas: number;
}

export interface PacoteErrado { etiqueta: string; cepLido: string | null; destino: string | null; pesoGramas: number; desde: string }

export interface Rampa {
  numero: number; destino: Destino; estado: EstadoRampa; quantidade: number; capacidade: number; pesoGramas: number;
  desde: string; assumida: boolean; ajuda: boolean; errados: PacoteErrado[]; porHora: number;
  encheEmSegundos: number | null; desviador: Desviador;
}

export interface Desviador { estado: EstadoDesviador; milissegundos: number; pacotesAteOLimite: number | null }

export interface VoltasExtras { causa: CausaDeVolta; quantidade: number; rampaMaisAfetada: number | null }

export interface PacoteEmConferencia {
  etiqueta: string; motivo: MotivoConferencia; cepLido: string | null; cepImpresso: string | null; pesoGramas: number; desde: string;
}

export interface Alerta { chave: string; nivel: 'Agora' | 'Logo'; rampa: number | null; titulo: string; acao: string; desde: string }

export interface Quadro {
  agora: string;
  ligada: boolean;
  caixas: Caixa[];
  rampas: Rampa[];
  conferencia: { capacidade: number; assumida: boolean; ajuda: boolean; pacotes: PacoteEmConferencia[] };
  alertas: Alerta[];
  ritmo: {
    porHora: number; dePrimeira: number; total: number; erros: number;
    fila: number; naEsteira: number; lotacao: number; porMinuto: number[];
  };
  voltasExtras: VoltasExtras[];
  desvios: { sequencia: number; etiqueta: string; rampa: number }[];
  simulacao: { equipe: boolean; pico: boolean; leitorSujo: boolean };
}

export type TipoComando =
  | 'PararEsteira' | 'LigarEsteira' | 'FecharGaiola' | 'ColocarGaiolaNova' | 'TravarRampa' | 'DestravarRampa'
  | 'PedirAjuda' | 'EncerrarAjuda' | 'AssumirRampa' | 'LiberarRampa' | 'DevolverErrado'
  | 'ResolverConferencia' | 'SepararDevolucao' | 'MudarDestino' | 'Simular' | 'TrocarDesviador';

export type EventoSimulado = 'Pico' | 'LeitorSujo' | 'RampaErrada' | 'RampaTravada' | 'EquipeLigada' | 'EquipeDesligada' | 'DesviadorGasto';

export interface Comando {
  tipo: TipoComando; rampa?: number; etiqueta?: string; cep?: string; destino?: string; evento?: EventoSimulado;
}

export interface Resultado { ok: boolean; mensagem: string }
