import { Component, DestroyRef, ElementRef, afterNextRender, effect, inject, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { Centro } from '../centro/centro';
import { Preferencias } from '../centro/preferencias';
import type { Cena } from './cena';

@Component({
  selector: 'app-galpao',
  template: `
    <canvas #tela role="img" aria-label="Vista da esteira com as rampas numeradas. A mesma informação está na lista de rampas."></canvas>
    @if (semVideo()) {
      <p>Este aparelho não mostra o desenho da esteira. Use a lista de rampas abaixo.</p>
    }
  `,
  styles: `
    :host { display: block; position: relative; min-width: 0; overflow: hidden; }
    canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
    p { position: absolute; inset: 0; display: grid; place-items: center; padding: 24px; text-align: center; }
  `,
})
export class Galpao {
  private readonly centro = inject(Centro);
  private readonly preferencias = inject(Preferencias);
  private readonly rotas = inject(Router);
  private readonly tela = viewChild.required<ElementRef<HTMLCanvasElement>>('tela');
  private readonly cena = signal<Cena | null>(null);
  readonly semVideo = signal(false);

  constructor() {
    let destruido = false;
    afterNextRender(async () => {
      const [{ Cena }] = await Promise.all([import('./cena'), document.fonts.load('700 100px "Barlow Condensed"')]);
      if (destruido) return;
      try {
        const planta = this.centro.planta()!;
        this.cena.set(new Cena(this.tela().nativeElement, planta, (rampa) =>
          this.rotas.navigate(rampa === planta.rampaConferencia ? ['/conferencia'] : ['/rampa', rampa])));
      } catch {
        this.semVideo.set(true);
      }
    });
    effect(() => this.cena()?.tema(this.preferencias.escuro()));
    effect(() => {
      const quadro = this.centro.quadro();
      if (quadro) this.cena()?.atualizar(quadro);
    });
    inject(DestroyRef).onDestroy(() => {
      destruido = true;
      this.cena()?.destruir();
    });
  }
}
