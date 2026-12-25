import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Centro } from '../centro/centro';
import { corredorDa, situacaoDa, tomDa } from '../centro/regras';

@Component({
  selector: 'app-tela-escolher-rampa',
  imports: [RouterLink],
  template: `
    <h1>Em qual rampa você está?</h1>
    <div class="grade">
      @for (rampa of rampas(); track rampa.numero) {
        <a [routerLink]="[rampa.numero]" [class]="'corredor-' + corredorDa(rampa.numero)">
          <strong>{{ rampa.numero }}</strong>
          <span>{{ rampa.destino.nome }}</span>
          <small [class.chama]="tomDa(rampa) !== 'bom'">{{ situacaoDa(rampa) }}</small>
        </a>
      }
      <a routerLink="/conferencia" class="corredor-grafite">
        <strong>{{ conferencia() }}</strong><span>Conferência</span><small>{{ naFila() }} para conferir</small>
      </a>
    </div>
  `,
  styles: `
    :host { display: block; padding: 24px 20px; }
    h1 { margin-bottom: 20px; font-size: clamp(28px, 4vw, 40px); }
    .grade { display: grid; grid-auto-rows: minmax(190px, auto); grid-template-columns: repeat(auto-fill, minmax(min(100%, 210px), 1fr)); gap: 12px; }
    a { display: grid; align-content: start; gap: 2px; padding: 16px 18px 18px; border-radius: 12px; background: var(--corredor); color: #fff; }
    strong { font: 700 84px/0.9 var(--estreita); }
    span { font-size: 21px; font-weight: 700; line-height: 1.15; }
    small { justify-self: start; margin-top: 6px; font-size: 17px; }
    .chama { padding: 1px 9px; border-radius: 6px; background: var(--atencao); color: var(--na-atencao); font-weight: 700; }
    @media (max-width: 520px) {
      .grade { grid-auto-rows: auto; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
      a { padding: 12px; }
      strong { font-size: 64px; }
      span { font-size: 18px; }
    }
  `,
})
export class TelaEscolherRampa {
  private readonly centro = inject(Centro);
  protected readonly rampas = computed(() => this.centro.quadro()!.rampas);
  protected readonly conferencia = computed(() => this.centro.planta()!.rampaConferencia);
  protected readonly naFila = computed(() => this.centro.quadro()!.conferencia.pacotes.length);
  protected readonly corredorDa = corredorDa;
  protected readonly situacaoDa = situacaoDa;
  protected readonly tomDa = tomDa;
}
