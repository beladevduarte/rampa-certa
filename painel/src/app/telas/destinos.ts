import { Component, computed, inject, signal } from '@angular/core';
import { Centro } from '../centro/centro';
import { Rampa } from '../centro/modelos';
import { corredorDa, situacaoDa } from '../centro/regras';

@Component({
  selector: 'app-tela-destinos',
  template: `
    <h1>Destino de cada rampa</h1>
    <p>Uma gaiola leva um destino só. Se houver pacotes nela, a gaiola é fechada antes da troca.</p>
    @if (semRampa().length) {
      <p class="falta" role="alert">Sem rampa: {{ semRampa().join(', ') }}. Esses pacotes vão para a conferência.</p>
    }
    <ul>
      @for (rampa of rampas(); track rampa.numero) {
        <li [class]="'corredor-' + corredorDa(rampa.numero)">
          <span class="numero-rampa">{{ rampa.numero }}</span>
          <label>
            <span>{{ situacaoDa(rampa) }}, {{ rampa.quantidade }} na gaiola</span>
            <select #lista [disabled]="ocupada() === rampa.numero" (change)="escolher(rampa, lista.value)"
              [attr.aria-label]="'Destino da rampa ' + rampa.numero">
              @for (destino of destinos(); track destino.codigo) {
                <option [value]="destino.codigo" [selected]="destino.codigo === (escolhas()[rampa.numero] ?? rampa.destino.codigo)">{{ destino.nome }}</option>
              }
            </select>
          </label>
          @if (mudou(rampa)) {
            <button class="botao forte" type="button" [disabled]="ocupada() === rampa.numero" (click)="trocar(rampa)">
              {{ rampa.quantidade ? 'Fechar gaiola e trocar' : 'Trocar' }}
            </button>
          }
        </li>
      }
    </ul>
  `,
  styles: `
    :host { display: block; width: min(1180px, 100%); margin: 0 auto; padding: 24px 20px 40px; }
    h1 { font-size: clamp(28px, 4vw, 40px); }
    p { margin-top: 8px; font-size: 19px; color: var(--tinta-2); max-width: 62ch; }
    .falta { max-width: none; padding: 14px 18px; border-radius: 10px; background: var(--atencao); color: var(--na-atencao); font-weight: 600; }
    ul { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 480px), 1fr)); gap: 10px; margin: 22px 0 0; padding: 0; list-style: none; }
    li { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 16px; padding: 12px 16px; border-radius: 12px; background: var(--mesa); }
    .numero-rampa { font-size: 42px; }
    label { flex: 1 1 230px; min-width: 0; }
    label span { display: block; margin-bottom: 4px; color: var(--tinta-2); font-size: 16px; }
    select { width: 100%; height: 52px; padding: 0 12px; border: 2px solid var(--risco); border-radius: 9px; background: var(--mesa); font-size: 19px; font-weight: 600; }
  `,
})
export class TelaDestinos {
  private readonly centro = inject(Centro);
  protected readonly corredorDa = corredorDa;
  protected readonly situacaoDa = situacaoDa;
  protected readonly escolhas = signal<Record<number, string>>({});
  protected readonly ocupada = signal<number | null>(null);
  protected readonly rampas = computed(() => this.centro.quadro()!.rampas);
  protected readonly destinos = computed(() => this.centro.planta()!.destinos);
  protected readonly semRampa = computed(() => {
    const atendidos = new Set(this.rampas().map((r) => r.destino.codigo));
    return this.destinos().filter((d) => !atendidos.has(d.codigo)).map((d) => d.nome);
  });

  protected mudou(rampa: Rampa): boolean {
    return (this.escolhas()[rampa.numero] ?? rampa.destino.codigo) !== rampa.destino.codigo;
  }

  protected escolher(rampa: Rampa, codigo: string): void {
    this.escolhas.update((e) => ({ ...e, [rampa.numero]: codigo }));
  }

  protected async trocar(rampa: Rampa): Promise<void> {
    this.ocupada.set(rampa.numero);
    const fechou = !rampa.quantidade || (await this.centro.executar({ tipo: 'FecharGaiola', rampa: rampa.numero }, true));
    const destino = this.escolhas()[rampa.numero];
    if (fechou && (await this.centro.executar({ tipo: 'MudarDestino', rampa: rampa.numero, destino }))) {
      this.escolhas.update(({ [rampa.numero]: _, ...resto }) => resto);
    }
    this.ocupada.set(null);
  }
}
