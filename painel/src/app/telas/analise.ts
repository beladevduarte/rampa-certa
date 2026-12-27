import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Centro } from '../centro/centro';
import { CAUSAS, corredorDa, emQuantoTempo } from '../centro/regras';

@Component({
  selector: 'app-tela-analise',
  imports: [RouterLink],
  template: `
    <section class="voltas" aria-labelledby="titulo-voltas">
      <h1 id="titulo-voltas">Por que pacotes deram mais uma volta</h1>
      <p class="resumo">
        @if (total(); as n) { {{ n === 1 ? '1 volta extra' : n + ' voltas extras' }} na última hora. Cada uma ocupa o lugar de um pacote novo. }
        @else { Nenhuma volta extra na última hora. }
      </p>
      <ol>
        @for (volta of voltas(); track volta.causa) {
          <li>
            <span class="nome">{{ volta.nome }}</span>
            <strong>{{ volta.quantidade }}</strong>
            <span class="barra"><i [style.width.%]="volta.parte"></i></span>
            <span class="acao">
              @if (volta.rampa) { Mais na <b>{{ volta.rampa === conferencia() ? 'conferência' : 'rampa ' + volta.rampa }}</b>. }
              {{ volta.acao }}
            </span>
          </li>
        }
      </ol>
    </section>

    <section class="trocas" aria-labelledby="titulo-trocas">
      <h2 id="titulo-trocas">Próximas gaiolas a encher</h2>
      <p class="resumo">Previsão pelo ritmo dos últimos 15 minutos.</p>
      <ol>
        @for (rampa of trocas(); track rampa.numero) {
          <li>
            <a [routerLink]="['/rampa', rampa.numero]">
              <span [class]="'numero-rampa corredor-' + corredorDa(rampa.numero)">{{ rampa.numero }}</span>
              <span class="nome">{{ rampa.destino.nome }}<small>{{ rampa.quantidade }} de {{ rampa.capacidade }}</small></span>
              <strong>{{ emQuantoTempo(rampa.encheEmSegundos!) }}</strong>
            </a>
          </li>
        } @empty {
          <li class="vazio">{{ quadro().ligada ? 'Ainda sem ritmo para prever.' : 'Esteira parada.' }}</li>
        }
      </ol>
    </section>

    <section class="desviadores" aria-labelledby="titulo-desviadores">
      <h2 id="titulo-desviadores">Tempo de resposta dos desviadores</h2>
      <p class="resumo">O normal é {{ planta().desviadorNormal }} ms. Em {{ planta().desviadorLimite }} ms a rampa para de receber, para não errar pacote.</p>
      <ul>
        @for (d of desviadores(); track d.numero) {
          <li [class]="d.estado">
            <a [routerLink]="['/rampa', d.numero]">
              <span [class]="'numero-rampa corredor-' + corredorDa(d.numero)">{{ d.numero }}</span>
              <span class="barra"><i [style.width.%]="d.parte"></i></span>
              <strong>{{ d.milissegundos }} ms</strong>
              <span class="situacao">{{ d.situacao }}</span>
            </a>
          </li>
        }
      </ul>
    </section>
  `,
  styles: `
    :host { display: grid; gap: 12px; padding: 12px 20px 20px; align-content: start; grid-template: 'voltas trocas' auto 'desviadores desviadores' auto / minmax(0, 1.35fr) minmax(0, 1fr); }
    section { padding: 20px 22px; border-radius: 12px; background: var(--mesa); }
    .voltas { grid-area: voltas; }
    .trocas { grid-area: trocas; }
    .desviadores { grid-area: desviadores; }
    h1, h2 { font-size: 26px; }
    .resumo { margin: 4px 0 12px; color: var(--tinta-2); }
    ol, ul { margin: 0; padding: 0; list-style: none; }
    strong { font: 700 26px/1.1 var(--estreita); white-space: nowrap; }
    .barra { display: block; height: 10px; border-radius: 5px; background: var(--vazio); overflow: hidden; }
    .barra i { display: block; height: 100%; border-radius: 5px; background: var(--tinta-2); transition: width 0.3s; }

    .voltas li { display: grid; grid-template-columns: 1fr auto; gap: 4px 16px; padding: 12px 0; border-top: 1px solid var(--risco); }
    .voltas .nome { font-size: 19px; font-weight: 700; }
    .voltas .barra, .voltas .acao { grid-column: 1 / -1; }
    .voltas .acao { color: var(--tinta-2); }

    .trocas li { border-top: 1px solid var(--risco); }
    .trocas a { display: flex; align-items: center; gap: 12px; min-height: 56px; }
    .trocas .numero-rampa { font-size: 24px; }
    .trocas .nome { flex: 1; font-weight: 600; line-height: 1.2; }
    .trocas small { display: block; color: var(--tinta-2); font-size: 15px; font-weight: 500; }
    .trocas .vazio { padding: 16px 0; color: var(--tinta-2); }

    .desviadores ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(330px, 1fr)); gap: 4px 28px; }
    .desviadores a { display: grid; grid-template-columns: auto minmax(40px, 1fr) 4.2em; align-items: center; gap: 0 12px; min-height: 60px; }
    .desviadores .numero-rampa { grid-row: 1 / 3; font-size: 24px; }
    .desviadores strong { text-align: right; font-size: 22px; }
    .desviadores .situacao { grid-column: 2 / -1; color: var(--tinta-2); font-size: 15px; }
    .desviadores .barra i { background: var(--bom); }
    .desviadores .Lento .barra i { background: var(--atencao); }
    .desviadores .NoLimite .barra i { background: var(--urgente); }
    .desviadores .Lento .situacao, .desviadores .NoLimite .situacao { color: var(--tinta); font-weight: 700; }

    @media (max-width: 1080px) {
      :host { padding: 12px; grid-template: 'voltas' auto 'trocas' auto 'desviadores' auto / minmax(0, 1fr); }
      section { padding: 16px; }
      .desviadores ul { grid-template-columns: repeat(auto-fill, minmax(270px, 1fr)); }
    }
  `,
})
export class TelaAnalise {
  private readonly centro = inject(Centro);
  protected readonly planta = computed(() => this.centro.planta()!);
  protected readonly quadro = computed(() => this.centro.quadro()!);
  protected readonly conferencia = computed(() => this.planta().rampaConferencia);
  protected readonly corredorDa = corredorDa;
  protected readonly emQuantoTempo = emQuantoTempo;

  protected readonly total = computed(() => this.quadro().voltasExtras.reduce((soma, v) => soma + v.quantidade, 0));

  protected readonly voltas = computed(() =>
    this.quadro().voltasExtras.map((v) => ({
      causa: v.causa, quantidade: v.quantidade, rampa: v.rampaMaisAfetada, parte: (v.quantidade / this.total()) * 100, ...CAUSAS[v.causa],
    })),
  );

  protected readonly trocas = computed(() =>
    this.quadro().rampas.filter((r) => r.encheEmSegundos !== null).sort((a, b) => a.encheEmSegundos! - b.encheEmSegundos!).slice(0, 6),
  );

  protected readonly desviadores = computed(() => {
    const { desviadorNormal: normal, desviadorLimite: limite } = this.planta();
    return this.quadro().rampas.map(({ numero, desviador: d }) => ({
      numero, estado: d.estado, milissegundos: d.milissegundos,
      // A barra mostra quanto do caminho até o limite já foi, com um mínimo visível.
      parte: Math.min(100, Math.max(4, ((d.milissegundos - normal) / (limite - normal)) * 100)),
      situacao:
        d.estado === 'NoLimite' ? 'Parado. Troque a peça.'
        : d.estado === 'Bom' ? 'Bom'
        : d.pacotesAteOLimite ? `Lento. Troque antes de ${d.pacotesAteOLimite} pacotes.` : 'Lento. Troque a peça.',
    }));
  });
}
