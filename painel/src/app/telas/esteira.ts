import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Galpao } from '../cena/galpao';
import { Centro } from '../centro/centro';
import { corredorDa, haQuantoTempo, numero, rotaDoAlerta, situacaoDa, tomDa } from '../centro/regras';

@Component({
  selector: 'app-tela-esteira',
  imports: [Galpao, RouterLink],
  template: `
    <section class="ritmo" aria-label="Ritmo da esteira">
      <div class="agora">
        <strong>{{ numero(ritmo().porHora) }}</strong>
        <span>pacotes por hora<br><em [class.abaixo]="ritmo().porHora < planta().meta">meta {{ numero(planta().meta) }}</em></span>
      </div>
      <div class="minutos" role="img" [attr.aria-label]="'Pacotes por minuto nos últimos 20 minutos. No último minuto completo: ' + ritmo().porMinuto[18]">
        @for (minuto of minutos(); track $index) {
          <i [style.height.%]="minuto.altura" [class.parcial]="$last" [title]="minuto.titulo"></i>
        }
        <small>pacotes por minuto, últimos 20 min</small>
      </div>
      <dl>
        <div><dt>Saíram de primeira</dt><dd>{{ dePrimeira() }}%</dd></div>
        <div><dt>Na esteira</dt><dd>{{ ritmo().naEsteira }}<small> de {{ ritmo().lotacao }}</small></dd></div>
        <div><dt>Esperando entrar</dt><dd>{{ ritmo().fila }}</dd></div>
      </dl>
    </section>

    <app-galpao />

    <aside aria-labelledby="titulo-alertas">
      <h2 id="titulo-alertas">Precisa de alguém</h2>
      <ul>
        @for (alerta of quadro().alertas; track alerta.chave) {
          <li [class.urgente]="alerta.nivel === 'Agora'">
            @if (rota(alerta); as destino) {
              <a [routerLink]="destino">
                <span [class]="'numero-rampa corredor-' + corredorDa(alerta.rampa!)">{{ alerta.rampa }}</span>
                <span><b>{{ alerta.titulo }}</b>{{ alerta.acao }}</span>
                <time>{{ haQuantoTempo(alerta.desde, quadro().agora) }}</time>
              </a>
            } @else {
              <div>
                <span><b>{{ alerta.titulo }}</b>{{ alerta.acao }}</span>
                <time>{{ haQuantoTempo(alerta.desde, quadro().agora) }}</time>
              </div>
            }
          </li>
        } @empty {
          <li class="calmo">Tudo andando. Nenhuma rampa precisa de ajuda agora.</li>
        }
      </ul>
    </aside>

    <section class="rampas" aria-label="Rampas">
      @for (rampa of rampas(); track rampa.numero) {
        <a [routerLink]="rampa.rota" [class]="'rampa corredor-' + rampa.corredor + ' ' + rampa.tom" [style.order]="rampa.ordem">
          <span class="numero-rampa">{{ rampa.numero }}</span>
          <span class="nome">{{ rampa.nome }}</span>
          <span class="barra"><i [style.width.%]="rampa.ocupacao"></i></span>
          <span class="situacao">{{ rampa.situacao }}</span>
          <span class="conta">{{ rampa.quantidade }}<span>/{{ rampa.capacidade }}</span></span>
        </a>
      }
    </section>

    <section class="simular" aria-label="Simulação">
      <h2>Simular</h2>
      <button class="botao" type="button" [disabled]="quadro().simulacao.pico" (click)="centro.simular('Pico')">Pico de chegada</button>
      <button class="botao" type="button" [disabled]="quadro().simulacao.leitorSujo" (click)="centro.simular('LeitorSujo')">Leitor sujo</button>
      <button class="botao" type="button" (click)="centro.simular('RampaErrada')">Pacote na rampa errada</button>
      <button class="botao" type="button" (click)="centro.simular('RampaTravada')">Rampa travada</button>
      <button class="botao" type="button" (click)="centro.simular('DesviadorGasto')">Desviador gasto</button>
      <button class="botao" type="button" (click)="centro.simular(quadro().simulacao.equipe ? 'EquipeDesligada' : 'EquipeLigada')">
        {{ quadro().simulacao.equipe ? 'Tirar a equipe virtual' : 'Chamar a equipe virtual' }}
      </button>
    </section>
  `,
  styles: `
    :host {
      display: grid; gap: 12px; padding: 12px 20px 16px;
      grid-template: 'ritmo alertas' auto 'galpao alertas' minmax(300px, 1fr) 'rampas rampas' auto 'simular simular' auto / minmax(0, 1fr) 350px;
    }
    .ritmo { grid-area: ritmo; display: flex; align-items: center; gap: 16px 36px; flex-wrap: wrap; }
    .agora { display: flex; align-items: center; gap: 12px; }
    .agora strong { font: 700 72px/0.9 var(--estreita); min-width: 2.1em; }
    .agora span { font-weight: 600; line-height: 1.25; }
    .agora em { font-style: normal; color: var(--bom); }
    .agora em.abaixo { color: var(--tinta-2); }
    .minutos { position: relative; display: flex; align-items: flex-end; gap: 3px; flex: 1 1 220px; max-width: 420px; height: 44px; padding-bottom: 20px; box-sizing: content-box; }
    .minutos i { flex: 1; min-height: 2px; border-radius: 2px 2px 0 0; background: var(--tinta-2); }
    .minutos i.parcial { opacity: 0.4; }
    .minutos small { position: absolute; bottom: 0; left: 0; color: var(--tinta-2); font-size: 14px; white-space: nowrap; }
    dl { display: flex; gap: 28px; margin: 0; }
    dt { color: var(--tinta-2); font-size: 15px; white-space: nowrap; }
    dd { margin: 0; font: 700 32px/1.1 var(--estreita); }
    dd small { font-size: 19px; font-weight: 600; color: var(--tinta-2); }

    app-galpao { grid-area: galpao; min-height: 300px; }

    aside { grid-area: alertas; display: flex; flex-direction: column; min-height: 0; border-radius: 12px; background: var(--mesa); overflow: hidden; }
    aside h2 { padding: 16px 18px 12px; font-size: 21px; }
    aside ul { flex: 1 1 0; min-height: 200px; margin: 0; padding: 0; list-style: none; overflow-y: auto; }
    aside li { border-top: 1px solid var(--risco); }
    aside li > * { display: flex; align-items: center; gap: 12px; min-height: 70px; padding: 10px 18px; }
    aside li span:not(.numero-rampa) { flex: 1; color: var(--tinta-2); line-height: 1.25; }
    aside b { display: block; color: var(--tinta); font-size: 19px; font-weight: 700; }
    aside .numero-rampa { font-size: 27px; }
    aside time { color: var(--tinta-2); font-weight: 600; white-space: nowrap; }
    aside .urgente { background: var(--urgente-fundo); }
    aside .urgente time { color: var(--urgente); }
    aside .calmo { padding: 18px; color: var(--tinta-2); }

    .rampas { grid-area: rampas; display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 8px; }
    .rampa {
      display: grid; grid-template: 'numero nome nome' auto 'numero barra barra' auto 'numero situacao conta' auto / auto minmax(0, 1fr) auto;
      gap: 3px 10px; align-items: center; padding: 9px 12px; border-radius: 10px; background: var(--mesa);
    }
    .rampa .numero-rampa { grid-area: numero; font-size: 32px; }
    .nome { grid-area: nome; font: 600 20px/1.2 var(--estreita); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .barra { grid-area: barra; height: 8px; border-radius: 4px; background: var(--vazio); overflow: hidden; }
    .barra i { display: block; height: 100%; background: var(--bom); transition: width 0.3s; }
    .situacao { grid-area: situacao; font-size: 15px; color: var(--tinta-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .conta { grid-area: conta; font-size: 15px; font-weight: 600; }
    .atencao .barra i { background: var(--atencao); }
    .urgente .barra i { background: var(--urgente); }
    .rampa.urgente { background: var(--urgente); color: #fff; }
    .rampa.urgente .situacao { color: #fff; font-weight: 700; }
    .rampa.urgente .barra { background: rgb(0 0 0 / 0.25); }
    .rampa.urgente .barra i { background: #fff; }

    .simular { grid-area: simular; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .simular h2 { margin-right: 6px; font-size: 17px; color: var(--tinta-2); }
    .simular .botao { min-height: 46px; padding: 0 14px; font-size: 16px; background: transparent; }

    @media (min-width: 1081px) and (min-height: 700px) { :host { height: calc(100dvh - 64px); } }
    @media (max-width: 1080px) {
      :host { padding: 12px; grid-template: 'ritmo' auto 'alertas' auto 'galpao' 420px 'rampas' auto 'simular' auto / minmax(0, 1fr); }
      aside ul { flex: none; min-height: 0; max-height: 222px; }
      .rampas { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      .rampa { order: 0 !important; }
    }
    @media (max-width: 620px) {
      .agora strong { font-size: 60px; }
      dl { width: 100%; justify-content: space-between; gap: 12px; }
      dt { font-size: 14px; }
      .rampas { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .rampa { padding: 9px 10px; gap: 3px 8px; }
      .rampa .numero-rampa { font-size: 26px; }
      .nome { font-size: 18px; }
      .conta span { display: none; }
      .situacao { font: 600 16px/1.3 var(--estreita); }
      .simular h2 { width: 100%; }
      .simular .botao { flex: 1 1 auto; }
    }
  `,
})
export class TelaEsteira {
  protected readonly centro = inject(Centro);
  protected readonly planta = computed(() => this.centro.planta()!);
  protected readonly quadro = computed(() => this.centro.quadro()!);
  protected readonly ritmo = computed(() => this.quadro().ritmo);
  protected readonly numero = numero;
  protected readonly corredorDa = corredorDa;
  protected readonly haQuantoTempo = haQuantoTempo;

  protected readonly dePrimeira = computed(() => Math.floor(this.ritmo().dePrimeira * 100));

  protected readonly minutos = computed(() => {
    const valores = this.ritmo().porMinuto;
    const maior = Math.max(...valores, 1);
    return valores.map((valor, i) => ({
      altura: (valor / maior) * 100,
      titulo: `${valor} pacotes, ${i === valores.length - 1 ? 'minuto atual' : `há ${valores.length - 1 - i} min`}`,
    }));
  });

  /** A lista repete o desenho do galpão: 1 a 6 em cima e, embaixo, 12 a 7. */
  protected readonly rampas = computed(() => {
    const { conferencia, rampas } = this.quadro();
    const fila = conferencia.pacotes.length;
    const saidas = rampas.map((r) => ({
      numero: r.numero, nome: r.destino.nome, quantidade: r.quantidade, capacidade: r.capacidade,
      ocupacao: (r.quantidade / r.capacidade) * 100, situacao: situacaoDa(r), tom: tomDa(r) as string,
      corredor: corredorDa(r.numero), rota: ['/rampa', String(r.numero)], ordem: r.numero <= 6 ? r.numero : 19 - r.numero,
    }));
    const n = this.planta().rampaConferencia;
    return [...saidas, {
      numero: n, nome: 'Conferência', quantidade: fila, capacidade: conferencia.capacidade,
      ocupacao: (fila / conferencia.capacidade) * 100, situacao: conferencia.ajuda ? 'Pediu ajuda' : fila ? 'Conferir' : 'Vazia',
      tom: fila >= 15 || conferencia.ajuda ? 'urgente' : fila >= 5 ? 'atencao' : 'bom',
      corredor: corredorDa(n), rota: ['/conferencia'], ordem: 19 - n,
    }];
  });

  protected rota = (alerta: Parameters<typeof rotaDoAlerta>[0]) => rotaDoAlerta(alerta, this.planta().rampaConferencia);
}
