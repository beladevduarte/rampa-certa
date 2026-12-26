import { Injectable, signal } from '@angular/core';
import { ambiente } from '../../ambiente';
import { Comando, EventoSimulado, Planta, Quadro, Resultado } from './modelos';

export interface Aviso extends Resultado { id: number }

@Injectable({ providedIn: 'root' })
export class Centro {
  private readonly fonte = ambiente.criarFonte();
  private proximoAviso = 0;

  readonly planta = signal<Planta | null>(null);
  readonly quadro = signal<Quadro | null>(null);
  readonly conectado = signal(true);
  /** Quantas vezes a conexão voltou. O servidor pode ter reiniciado e esquecido quem está em cada rampa. */
  readonly voltas = signal(0);
  readonly falhou = signal(false);
  readonly aviso = signal<Aviso | null>(null);

  constructor() {
    this.fonte
      .iniciar({
        planta: (p) => this.planta.set(p),
        quadro: (q) => this.quadro.set(q),
        conexao: (ligada) => {
          if (ligada && !this.conectado()) this.voltas.update((v) => v + 1);
          this.conectado.set(ligada);
        },
      })
      .catch(() => this.falhou.set(true));
  }

  async executar(comando: Comando, silencioso = false): Promise<boolean> {
    let resultado: Resultado;
    try {
      resultado = await this.fonte.executar(comando);
    } catch {
      resultado = { ok: false, mensagem: 'Sem conexão. Tente de novo.' };
    }
    if (!silencioso || !resultado.ok) this.avisar(resultado);
    return resultado.ok;
  }

  simular(evento: EventoSimulado): Promise<boolean> {
    return this.executar({ tipo: 'Simular', evento });
  }

  private avisar(resultado: Resultado): void {
    const id = ++this.proximoAviso;
    this.aviso.set({ ...resultado, id });
    setTimeout(() => this.aviso()?.id === id && this.aviso.set(null), resultado.ok ? 2500 : 5000);
  }
}
