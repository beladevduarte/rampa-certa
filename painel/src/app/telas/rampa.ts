import { Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Centro } from '../centro/centro';
import { Comando, TipoComando } from '../centro/modelos';
import { Preferencias } from '../centro/preferencias';
import { chegandoNa, corredorDa, destinoDoCep, emQuantoTempo, numero, quilos } from '../centro/regras';

interface Tarefa { titulo: string; detalhe: string; botao: string; comando: Omit<Comando, 'rampa'>; tom: 'calmo' | 'atencao' | 'urgente' }

@Component({
  selector: 'app-tela-rampa',
  imports: [RouterLink],
  template: `
    @if (rampa(); as r) {
      <section [class]="'placa corredor-' + corredor()">
        <strong>{{ r.numero }}</strong>
        <div>
          <h1>{{ r.destino.nome }}</h1>
          <p>{{ numero(r.porHora) }} pacotes por hora nesta rampa</p>
          <a routerLink="/rampa">Trocar de rampa</a>
        </div>
      </section>

      <section class="gaiola" aria-label="Gaiola">
        <div class="vagas" role="img" [attr.aria-label]="r.quantidade + ' de ' + r.capacidade + ' lugares ocupados'">
          @for (vaga of vagas(); track $index) { <i [class.cheia]="vaga"></i> }
        </div>
        <div class="conta">
          <p><b>{{ r.quantidade }}</b> de {{ r.capacidade }}</p>
          <p>{{ quilos(r.pesoGramas) }}</p>
          <p class="chegando">{{ chegando() }}</p>
        </div>
      </section>

      <section [class]="'tarefa ' + tarefa().tom" aria-live="assertive">
        <h2>{{ tarefa().titulo }}</h2>
        <p>{{ tarefa().detalhe }}</p>
        <button type="button" class="principal" [disabled]="ocupado() || !podeAgir()" (click)="fazer(tarefa().comando)">{{ tarefa().botao }}</button>
      </section>

      <section class="outras" aria-label="Outras ações">
        <button class="botao" type="button" [disabled]="ocupado() || r.estado === 'Travada'" (click)="fazer({ tipo: 'TravarRampa' })">Rampa travou</button>
        <button class="botao" type="button" [class.pedindo]="r.ajuda" [disabled]="ocupado()"
          (click)="fazer({ tipo: r.ajuda ? 'EncerrarAjuda' : 'PedirAjuda' })">{{ r.ajuda ? 'Ajuda chegou' : 'Chamar ajuda' }}</button>
      </section>
    } @else {
      <section class="nada">
        <h1>Essa rampa não existe</h1>
        <a class="botao forte" routerLink="/rampa">Escolher rampa</a>
      </section>
    }
  `,
  styles: `
    :host { display: grid; gap: 12px; padding: 12px; grid-template: 'placa tarefa' auto 'gaiola tarefa' minmax(0, 1fr) 'gaiola outras' auto / minmax(0, 1fr) minmax(0, 1.15fr); }
    section { border-radius: 14px; }
    .placa { grid-area: placa; display: flex; align-items: center; gap: 22px; padding: 18px 26px; background: var(--corredor); color: #fff; }
    .placa strong { font: 700 clamp(110px, 17vw, 210px)/0.8 var(--estreita); }
    .placa h1 { font-size: clamp(26px, 3.4vw, 44px); }
    .placa p { margin: 6px 0 12px; font-size: 18px; }
    .placa a { display: inline-flex; align-items: center; min-height: 48px; padding: 0 16px; border: 2px solid rgb(255 255 255 / 0.7); border-radius: 9px; font-weight: 600; }

    .gaiola { grid-area: gaiola; display: flex; gap: 24px; align-items: stretch; padding: 22px 26px; background: var(--mesa); min-height: 220px; }
    .vagas { flex: 1.3; display: grid; grid-template: repeat(4, 1fr) / repeat(6, 1fr); gap: 6px; padding: 8px; border: 4px solid var(--tinta-2); border-top: 0; border-radius: 0 0 8px 8px; }
    .vagas i { border-radius: 4px; background: var(--vazio); }
    .vagas i.cheia { background: #c99a62; box-shadow: inset 0 0 0 2px #a87b45; }
    .conta { flex: 1; align-self: center; font-size: 22px; color: var(--tinta-2); }
    .conta b { color: var(--tinta); font: 700 88px/0.9 var(--estreita); }
    .chegando { margin-top: 14px; color: var(--tinta); font-weight: 600; font-size: 20px; }

    .tarefa { grid-area: tarefa; display: flex; flex-direction: column; justify-content: center; gap: 14px; padding: 30px; background: var(--mesa); }
    .tarefa h2 { font-size: clamp(34px, 5vw, 64px); }
    .tarefa p { font-size: clamp(20px, 2.2vw, 28px); line-height: 1.3; }
    .principal { min-height: 132px; margin-top: 16px; padding: 12px 20px; border: 0; border-radius: 14px; background: var(--acao); color: var(--na-acao); font-size: clamp(28px, 3.6vw, 44px); font-weight: 700; line-height: 1.1; }
    .principal:active:not(:disabled) { transform: translateY(2px); }
    .calmo .principal { min-height: 84px; border: 2px solid var(--risco); background: transparent; color: var(--tinta); font-size: 26px; }
    .atencao { background: var(--atencao); color: var(--na-atencao); }
    .atencao .principal { background: #231a00; color: #fff; }
    .urgente { background: var(--urgente); color: #fff; }
    .urgente .principal { background: #fff; color: #a51c13; }

    .outras { grid-area: outras; display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .outras .botao { min-height: 84px; font-size: 22px; white-space: normal; }
    .outras .pedindo { background: var(--atencao); border-color: var(--atencao); color: var(--na-atencao); }
    .nada { grid-column: 1 / -1; display: grid; gap: 20px; place-content: center; justify-items: center; }

    @media (max-width: 860px) {
      :host { gap: 8px; padding: 8px; grid-template: 'placa' auto 'tarefa' 1fr 'gaiola' auto 'outras' auto / minmax(0, 1fr); }
      .placa { padding: 12px 18px; gap: 18px; }
      .placa strong { font-size: 104px; }
      .placa p { display: none; }
      .placa a { margin-top: 8px; min-height: 44px; }
      .tarefa { padding: 20px; gap: 8px; }
      .principal { min-height: 104px; margin-top: 8px; }
      .gaiola { padding: 14px 16px; gap: 16px; min-height: 150px; }
      .vagas { gap: 4px; padding: 5px; }
      .conta { font-size: 18px; }
      .conta b { font-size: 60px; }
      .chegando { margin-top: 6px; font-size: 17px; }
      .outras { gap: 8px; }
      .outras .botao { min-height: 68px; font-size: 19px; }
    }
  `,
})
export class TelaRampa {
  readonly numero_ = input.required<string>({ alias: 'numero' });
  private readonly centro = inject(Centro);
  private readonly preferencias = inject(Preferencias);
  private readonly id = computed(() => Number(this.numero_()));

  protected readonly numero = numero;
  protected readonly quilos = quilos;
  protected readonly ocupado = signal(false);
  protected readonly rampa = computed(() => this.centro.quadro()!.rampas.find((r) => r.numero === this.id()));
  protected readonly corredor = computed(() => corredorDa(this.id()));

  protected readonly vagas = computed(() => {
    const { quantidade, capacidade } = this.rampa()!;
    // Enche de baixo para cima, como a gaiola de verdade.
    return Array.from({ length: capacidade }, (_, i) => {
      const linha = 3 - Math.floor(i / 6);
      return linha * 6 + (i % 6) < quantidade;
    });
  });

  protected readonly chegando = computed(() => {
    if (!this.centro.quadro()!.ligada) return 'Esteira parada';
    const segundos = chegandoNa(this.id(), this.centro.quadro()!.caixas, this.centro.planta()!);
    if (!segundos.length) return 'Nenhum pacote a caminho';
    const proximo = `próximo em ${Math.ceil(segundos[0])}\u00a0s`;
    return segundos.length === 1 ? `1 a caminho, ${proximo}` : `${segundos.length} a caminho, ${proximo}`;
  });

  /** Uma tarefa por vez, a mais importante primeiro. */
  protected readonly tarefa = computed<Tarefa>(() => {
    const r = this.rampa()!;
    const errado = r.errados[0];
    if (errado) {
      return {
        titulo: 'Tire este pacote', tom: 'urgente', botao: 'Tirei, está na esteira',
        detalhe: `${errado.etiqueta} caiu aqui por engano. ${this.destinoDo(errado.cepLido, errado.destino)}`,
        comando: { tipo: 'DevolverErrado', etiqueta: errado.etiqueta },
      };
    }
    switch (r.estado) {
      case 'Travada':
        return { titulo: 'Rampa travada', tom: 'urgente', botao: 'Soltei, pode liberar', detalhe: 'Nada mais cai aqui até você liberar.', comando: { tipo: 'DestravarRampa' } };
      case 'Cheia':
        return { titulo: 'Gaiola cheia', tom: 'urgente', botao: 'Fechar gaiola', detalhe: 'Os próximos pacotes estão dando volta na esteira.', comando: { tipo: 'FecharGaiola' } };
      case 'TrocandoGaiola':
        return { titulo: 'Coloque a gaiola nova', tom: 'atencao', botao: 'Gaiola no lugar', detalhe: 'A rampa volta a receber quando você confirmar.', comando: { tipo: 'ColocarGaiolaNova' } };
    }
    const { estado, milissegundos, pacotesAteOLimite } = r.desviador;
    if (estado === 'NoLimite') {
      return { titulo: 'Desviador no limite', tom: 'urgente', botao: 'Desviador trocado', detalhe: 'A rampa parou de receber para não errar pacote.', comando: { tipo: 'TrocarDesviador' } };
    }
    if (estado === 'Lento') {
      const prazo = pacotesAteOLimite ? `Troque antes de mais ${pacotesAteOLimite} pacotes.` : 'Troque antes que pare.';
      return {
        titulo: 'Desviador lento', tom: 'atencao', botao: 'Desviador trocado', comando: { tipo: 'TrocarDesviador' },
        detalhe: `Está demorando ${milissegundos} ms e o normal é ${this.centro.planta()!.desviadorNormal}. ${prazo}`,
      };
    }
    const faltam = r.capacidade - r.quantidade;
    const quase = r.quantidade >= r.capacidade * 0.8;
    return {
      titulo: quase ? 'Quase cheia' : 'Tudo certo', tom: quase ? 'atencao' : 'calmo', botao: 'Fechar gaiola', comando: { tipo: 'FecharGaiola' },
      detalhe: quase ? `${faltam === 1 ? 'Falta 1 pacote' : `Faltam ${faltam} pacotes`}. Deixe a próxima gaiola perto.` : `Cabem mais ${faltam} pacotes.${r.encheEmSegundos === null ? '' : ` Enche em ${emQuantoTempo(r.encheEmSegundos)}.`}`,
    };
  });

  protected readonly podeAgir = computed(() => {
    const r = this.rampa()!;
    return r.estado !== 'Livre' || r.quantidade > 0 || r.errados.length > 0 || r.desviador.estado !== 'Bom';
  });

  constructor() {
    // Quem abre a tela assume a rampa; ao sair, ela volta para a equipe.
    effect((aoSair) => {
      const rampa = this.id();
      if (!untracked(this.rampa)) return;
      void this.centro.executar({ tipo: 'AssumirRampa', rampa }, true);
      aoSair(() => void this.centro.executar({ tipo: 'LiberarRampa', rampa }, true));
    });

    effect(() => {
      if (this.centro.voltas() && untracked(this.rampa))
        void this.centro.executar({ tipo: 'AssumirRampa', rampa: untracked(this.id) }, true);
    });

    const urgencia = computed(() => (this.rampa() && this.tarefa().tom === 'urgente' ? this.tarefa().titulo : ''));
    effect(() => {
      if (urgencia()) untracked(() => this.preferencias.chamar());
    });

    const soltar = () => void this.centro.executar({ tipo: 'LiberarRampa', rampa: this.id() }, true);
    addEventListener('pagehide', soltar);
    inject(DestroyRef).onDestroy(() => removeEventListener('pagehide', soltar));
  }

  protected async fazer(comando: { tipo: TipoComando; etiqueta?: string }): Promise<void> {
    this.ocupado.set(true);
    await this.centro.executar({ ...comando, rampa: this.id() });
    this.ocupado.set(false);
  }

  private destinoDo(cep: string | null, nome: string | null): string {
    const codigo = cep && destinoDoCep(cep, this.centro.planta()!.faixas);
    const certa = this.centro.quadro()!.rampas.find((r) => r.destino.codigo === codigo);
    return certa ? `O lugar dele é a rampa ${certa.numero}, ${nome}.` : 'Leve para a conferência.';
  }
}
