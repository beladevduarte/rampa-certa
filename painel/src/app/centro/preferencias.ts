import { Injectable, effect, signal } from '@angular/core';

const ler = (chave: string) => {
  try { return localStorage.getItem(chave); } catch { return null; }
};
const guardar = (chave: string, valor: string) => {
  try { localStorage.setItem(chave, valor); } catch { /* navegação privada */ }
};

@Injectable({ providedIn: 'root' })
export class Preferencias {
  readonly escuro = signal(ler('rc-tema') ? ler('rc-tema') === 'escuro' : matchMedia('(prefers-color-scheme: dark)').matches);
  readonly som = signal(ler('rc-som') !== 'nao');
  private audio?: AudioContext;

  constructor() {
    effect(() => {
      document.documentElement.dataset['tema'] = this.escuro() ? 'escuro' : 'claro';
    });
  }

  trocarTema(): void {
    this.escuro.update((e) => !e);
    guardar('rc-tema', this.escuro() ? 'escuro' : 'claro');
  }

  trocarSom(): void {
    this.som.update((s) => !s);
    guardar('rc-som', this.som() ? 'sim' : 'nao');
    if (this.som()) this.chamar();
  }

  /** Dois toques curtos e vibração, para quem está de costas para a tela. */
  chamar(): void {
    navigator.vibrate?.([200, 100, 200]);
    if (!this.som()) return;
    this.audio ??= new AudioContext();
    if (this.audio.state !== 'running') void this.audio.resume();
    for (const [atraso, tom] of [[0, 660], [0.18, 880]]) {
      const inicio = this.audio.currentTime + atraso;
      const nota = this.audio.createOscillator();
      const volume = this.audio.createGain();
      nota.frequency.value = tom;
      volume.gain.setValueAtTime(0.25, inicio);
      volume.gain.exponentialRampToValueAtTime(0.001, inicio + 0.16);
      nota.connect(volume).connect(this.audio.destination);
      nota.start(inicio);
      nota.stop(inicio + 0.17);
    }
  }
}
