import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ambiente } from '../ambiente';
import { Centro } from './centro/centro';
import { Preferencias } from './centro/preferencias';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <header>
      <a class="marca" routerLink="/" aria-label="Rampa Certa, início">
        <img src="marca.svg" alt="" width="36" height="36"><span>Rampa Certa</span>
      </a>
      <nav aria-label="Telas">
        <a routerLink="/" routerLinkActive="aqui" [routerLinkActiveOptions]="{ exact: true }">Esteira</a>
        <a routerLink="/rampa" routerLinkActive="aqui">Minha rampa</a>
        <a routerLink="/conferencia" routerLinkActive="aqui">
          Conferência @if (naConferencia(); as n) { <b>{{ n }}</b> }
        </a>
        <a routerLink="/destinos" routerLinkActive="aqui">Destinos</a>
        <a routerLink="/analise" routerLinkActive="aqui">Análise</a>
      </nav>
      <div class="lado">
        <button class="pequeno" type="button" (click)="preferencias.trocarSom()" [attr.aria-pressed]="preferencias.som()">
          {{ preferencias.som() ? 'Som ligado' : 'Som desligado' }}
        </button>
        <button class="pequeno" type="button" (click)="preferencias.trocarTema()">
          {{ preferencias.escuro() ? 'Tela clara' : 'Tela escura' }}
        </button>
        @if (centro.quadro()?.ligada === false) {
          <button class="ligar" type="button" (click)="confirmando.set(true)">Ligar esteira</button>
        } @else {
          <button class="parar" type="button" [disabled]="!centro.quadro()" (click)="parar()">Parar esteira</button>
        }
      </div>
    </header>

    @if (!centro.conectado()) {
      <p class="faixa" role="alert">Sem conexão. Os números podem estar atrasados, tentando de novo.</p>
    }

    @if (centro.planta() && centro.quadro()) {
      <main><router-outlet /></main>
    } @else if (centro.falhou()) {
      <p class="carregando" role="alert">Este navegador não conseguiu abrir o sistema. Atualize o navegador e tente de novo.</p>
    } @else {
      <p class="carregando" role="status">{{ demonstracao ? 'Ligando a esteira. Leva alguns segundos.' : 'Procurando o servidor.' }}</p>
    }

    @if (confirmando()) {
      <div class="fundo" (keydown.escape)="confirmando.set(false)">
        <section role="alertdialog" aria-modal="true" aria-labelledby="ligar-titulo">
          <h2 id="ligar-titulo">Todo mundo longe da esteira?</h2>
          <p>Ela volta a andar na hora.</p>
          <button class="ligar" type="button" (click)="ligar()">Sim, ligar</button>
          <button class="botao" type="button" autofocus (click)="confirmando.set(false)">Ainda não</button>
        </section>
      </div>
    }

    <div class="avisos" aria-live="polite">
      @if (centro.aviso(); as aviso) {
        <p [class.recusado]="!aviso.ok">{{ aviso.mensagem }}</p>
      }
    </div>
  `,
  styles: `
    :host { display: flex; flex-direction: column; min-height: 100dvh; }
    header { display: flex; align-items: center; gap: 8px 24px; padding: 8px 20px; background: #15232b; color: #fff; }
    .marca { display: flex; align-items: center; gap: 10px; font: 700 26px/1 var(--estreita); white-space: nowrap; }
    .marca img { outline: 1px solid #3a4c56; border-radius: 8px; }
    nav { display: flex; gap: 4px; flex: 1; }
    nav a { display: flex; align-items: center; gap: 8px; min-height: 48px; padding: 0 16px; border-radius: 8px; font-weight: 600; color: #c3d0d6; white-space: nowrap; }
    nav a.aqui { background: #fff; color: #15232b; }
    nav b { min-width: 24px; padding: 1px 6px; border-radius: 6px; background: #ffb400; color: #231a00; text-align: center; font-size: 15px; }
    .lado { display: flex; gap: 8px; align-items: center; }
    .pequeno { min-height: 48px; padding: 0 12px; border: 0; border-radius: 8px; background: transparent; color: #c3d0d6; font-weight: 500; font-size: 16px; white-space: nowrap; }
    .parar, .ligar { min-height: 48px; padding: 0 20px; border: 0; border-radius: 8px; color: #fff; font-weight: 700; white-space: nowrap; }
    .parar { background: #d42c20; }
    .ligar { background: #167a41; }
    main { flex: 1; display: flex; flex-direction: column; min-height: 0; }
    main ::ng-deep > *:not(router-outlet) { flex: 1; min-height: 0; }
    .faixa { padding: 10px 20px; background: var(--atencao); color: var(--na-atencao); font-weight: 600; text-align: center; }
    .carregando { margin: auto; padding: 24px; font-size: 22px; text-align: center; }
    .fundo { position: fixed; inset: 0; z-index: 10; display: grid; place-items: center; padding: 20px; background: rgb(10 18 23 / 0.72); }
    .fundo section { display: grid; gap: 14px; width: min(440px, 100%); padding: 28px; border-radius: 14px; background: var(--mesa); }
    .fundo h2 { font-size: 30px; }
    .fundo .ligar { min-height: 68px; font-size: 22px; }
    .avisos { position: fixed; inset: auto 0 24px; z-index: 11; display: grid; place-items: center; padding: 0 16px; pointer-events: none; }
    .avisos p { padding: 14px 22px; border-radius: 10px; background: #15232b; color: #fff; font-size: 19px; font-weight: 600; box-shadow: 0 0 0 1px #45565f, 0 8px 24px rgb(0 0 0 / 0.3); }
    .avisos .recusado { background: #c8261b; }

    @media (max-width: 1080px) {
      header { flex-wrap: wrap; padding: 8px 12px; }
      .marca { flex: 1; }
      nav { order: 3; flex: 1 0 100%; gap: 2px; }
      nav a { flex: 1; justify-content: center; padding: 0 6px; }
    }
    @media (max-width: 620px) {
      .marca span { display: none; }
      nav { gap: 0; }
      nav a { flex: 1 1 auto; font-size: 14px; gap: 4px; padding: 0 3px; }
      .pequeno { padding: 0 6px; font-size: 14px; white-space: normal; max-width: 84px; line-height: 1.15; }
      .parar, .ligar { padding: 0 14px; }
    }
  `,
})
export class App {
  protected readonly centro = inject(Centro);
  protected readonly preferencias = inject(Preferencias);
  protected readonly demonstracao = ambiente.demonstracao;
  protected readonly confirmando = signal(false);
  protected readonly naConferencia = computed(() => this.centro.quadro()?.conferencia.pacotes.length ?? 0);

  // Parar é imediato; ligar de novo pede confirmação.
  protected parar(): void {
    void this.centro.executar({ tipo: 'PararEsteira' });
  }

  protected ligar(): void {
    this.confirmando.set(false);
    void this.centro.executar({ tipo: 'LigarEsteira' });
  }
}
