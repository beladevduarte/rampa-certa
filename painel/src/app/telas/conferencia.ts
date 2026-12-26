import { Component, DestroyRef, ElementRef, computed, effect, inject, linkedSignal, signal, untracked, viewChild } from '@angular/core';
import { Centro } from '../centro/centro';
import { MotivoConferencia } from '../centro/modelos';
import { corredorDa, destinoDoCep, formatarCep, haQuantoTempo, quilos, soNumeros } from '../centro/regras';

const MOTIVOS: Record<MotivoConferencia, string> = {
  EtiquetaNaoLida: 'O leitor não conseguiu ler a etiqueta.',
  CepSemRota: 'Nenhuma rota atende este CEP.',
  DestinoSemRampa: 'O destino está sem rampa. Abra uma em Destinos.',
  RampaIndisponivel: 'A rampa ficou cheia por muito tempo.',
};

@Component({
  selector: 'app-tela-conferencia',
  template: `
    <section class="fila" aria-labelledby="titulo-fila">
      <h1 id="titulo-fila">Conferência <span>{{ pacotes().length }}</span></h1>
      <ol>
        @for (pacote of pacotes(); track pacote.etiqueta) {
          <li>
            <button type="button" [class.aqui]="pacote.etiqueta === atual()?.etiqueta" (click)="escolher(pacote.etiqueta)">
              <b>{{ pacote.etiqueta }}</b><time>{{ haQuantoTempo(pacote.desde, agora()) }}</time>
            </button>
          </li>
        } @empty {
          <li class="vazia">Nenhum pacote para conferir.</li>
        }
      </ol>
    </section>

    @if (atual(); as pacote) {
      <form (submit)="$event.preventDefault(); enviar()">
        <div class="etiqueta" aria-label="Etiqueta do pacote">
          <div class="codigo" [class.ruim]="pacote.motivo === 'EtiquetaNaoLida'" aria-hidden="true"></div>
          <p>{{ pacote.etiqueta }}<span>{{ quilos(pacote.pesoGramas) }}</span></p>
          <p class="cep">CEP {{ pacote.cepImpresso }}</p>
        </div>
        <p class="motivo">{{ motivos[pacote.motivo] }}</p>

        <label for="cep">Digite o CEP da etiqueta</label>
        <input #campo id="cep" type="text" inputmode="numeric" autocomplete="off" placeholder="00000-000"
          [value]="cep()" (input)="digitar(campo.value)" aria-describedby="resposta">

        <div id="resposta" [class]="'resposta ' + resposta().classe" aria-live="polite">
          @if (resposta().rampa; as rampa) { <strong>{{ rampa }}</strong> }
          <span>{{ resposta().texto }}</span>
        </div>

        <button class="enviar" type="submit" [disabled]="!resposta().pode || ocupado()">Devolver à esteira</button>
        <button class="botao" type="button" [disabled]="ocupado()" (click)="separar()">CEP não existe, separar para devolução</button>
      </form>
    } @else {
      <section class="pronto">
        <h2>Tudo conferido</h2>
        <p>Quando um pacote cair aqui, ele aparece nesta tela.</p>
      </section>
    }
  `,
  styles: `
    :host { display: grid; grid-template-columns: 320px minmax(0, 1fr); gap: 12px; padding: 12px; }
    .fila { display: flex; flex-direction: column; border-radius: 14px; background: var(--mesa); overflow: hidden; }
    h1 { display: flex; justify-content: space-between; padding: 18px; font-size: 27px; }
    ol { flex: 1 1 0; min-height: 0; margin: 0; padding: 0; list-style: none; overflow-y: auto; }
    li { border-top: 1px solid var(--risco); }
    li button { display: flex; justify-content: space-between; align-items: center; width: 100%; min-height: 62px; padding: 0 18px; border: 0; background: transparent; font-size: 19px; }
    li button.aqui { background: var(--acao); color: var(--na-acao); }
    li b { font-weight: 600; }
    .vazia { padding: 18px; color: var(--tinta-2); }

    form, .pronto { display: grid; align-content: center; justify-self: center; gap: 12px; width: min(720px, 100%); }
    .pronto { justify-items: center; text-align: center; font-size: 21px; color: var(--tinta-2); }
    .pronto h2 { font-size: 44px; color: var(--tinta); }
    .etiqueta { display: grid; gap: 4px; padding: 18px 22px; border-radius: 6px; background: #fff; color: #15232b; box-shadow: 0 0 0 10px #c99a62; margin: 10px 10px 8px; }
    .etiqueta p { display: flex; justify-content: space-between; font-size: 18px; }
    .etiqueta .cep { font: 700 46px/1.1 var(--estreita); }
    .codigo { height: 50px; background: repeating-linear-gradient(90deg, #15232b 0 3px, transparent 3px 5px, #15232b 5px 6px, transparent 6px 10px, #15232b 10px 14px, transparent 14px 17px); }
    .codigo.ruim { -webkit-mask: linear-gradient(100deg, #000 24%, transparent 32% 55%, #000 63%); mask: linear-gradient(100deg, #000 24%, transparent 32% 55%, #000 63%); }
    .motivo { font-size: 19px; color: var(--tinta-2); }
    label { font-size: 21px; font-weight: 600; }
    input { width: 100%; height: 92px; padding: 0 22px; border: 3px solid var(--tinta-2); border-radius: 12px; background: var(--mesa); font: 700 58px/1 var(--estreita); letter-spacing: 0.04em; }
    input::placeholder { color: var(--risco); }
    .resposta { display: flex; align-items: center; gap: 18px; min-height: 96px; padding: 8px 22px; border-radius: 12px; background: var(--vazio); color: var(--tinta-2); font-size: 21px; font-weight: 600; }
    .resposta strong { font: 700 84px/0.95 var(--estreita); }
    .resposta[class*='corredor-'] { background: var(--corredor); color: #fff; font-size: 30px; font-weight: 700; line-height: 1.1; }
    .resposta.nao { background: var(--urgente); color: #fff; }
    .enviar { min-height: 84px; border: 0; border-radius: 12px; background: var(--acao); color: var(--na-acao); font-size: 28px; font-weight: 700; }
    form .botao { white-space: normal; }

    @media (max-width: 860px) {
      :host { grid-template: auto 1fr / minmax(0, 1fr); padding: 8px; gap: 8px; }
      h1 { padding: 10px 14px; font-size: 22px; }
      ol { display: flex; flex: none; overflow-x: auto; }
      li { flex: none; border: 0; }
      li button { gap: 12px; min-height: 52px; padding: 0 14px; font-size: 17px; }
      .vazia { padding: 0 14px 12px; }
      form { align-content: start; gap: 9px; }
      .codigo { height: 30px; }
      .etiqueta { padding: 12px 16px; }
      .etiqueta .cep { font-size: 36px; }
      input { height: 74px; font-size: 46px; }
      .resposta { min-height: 80px; }
      .resposta strong { font-size: 66px; }
      .resposta[class*='corredor-'] { font-size: 24px; }
      .enviar { min-height: 72px; font-size: 24px; }
    }
  `,
})
export class TelaConferencia {
  private readonly centro = inject(Centro);
  private readonly campo = viewChild<ElementRef<HTMLInputElement>>('campo');

  protected readonly motivos = MOTIVOS;
  protected readonly quilos = quilos;
  protected readonly haQuantoTempo = haQuantoTempo;
  protected readonly ocupado = signal(false);
  protected readonly agora = computed(() => this.centro.quadro()!.agora);
  protected readonly pacotes = computed(() => this.centro.quadro()!.conferencia.pacotes);

  private readonly escolhido = signal<string | null>(null);
  protected readonly atual = computed(() => this.pacotes().find((p) => p.etiqueta === this.escolhido()) ?? this.pacotes()[0]);
  private readonly etiquetaAtual = computed(() => this.atual()?.etiqueta);

  /** O CEP já lido vem preenchido, e o campo só recomeça quando muda o pacote. */
  protected readonly cep = linkedSignal({
    source: this.etiquetaAtual,
    computation: () => {
      const pacote = untracked(this.atual);
      return pacote?.motivo === 'RampaIndisponivel' || pacote?.motivo === 'DestinoSemRampa' ? (pacote.cepLido ?? '') : '';
    },
  });

  protected readonly resposta = computed(() => {
    const digitos = soNumeros(this.cep()).length;
    if (digitos < 8) return { classe: '', texto: digitos ? `Faltam ${8 - digitos} números` : 'A rampa aparece aqui', rampa: 0, pode: false };
    const planta = this.centro.planta()!;
    const codigo = destinoDoCep(this.cep(), planta.faixas);
    if (!codigo) return { classe: 'nao', texto: 'Nenhuma rota atende este CEP', rampa: 0, pode: false };
    const nome = planta.destinos.find((d) => d.codigo === codigo)!.nome;
    const rampas = this.centro.quadro()!.rampas.filter((r) => r.destino.codigo === codigo);
    if (!rampas.length) return { classe: 'nao', texto: `${nome} está sem rampa. Abra uma em Destinos.`, rampa: 0, pode: false };
    return { classe: 'corredor-' + corredorDa(rampas[0].numero), texto: nome, rampa: rampas[0].numero, pode: true };
  });

  constructor() {
    const rampa = this.centro.planta()!.rampaConferencia;
    // Assume ao abrir e de novo a cada reconexão.
    effect(() => {
      this.centro.voltas();
      void this.centro.executar({ tipo: 'AssumirRampa', rampa }, true);
    });
    inject(DestroyRef).onDestroy(() => void this.centro.executar({ tipo: 'LiberarRampa', rampa }, true));
    effect(() => {
      this.etiquetaAtual();
      this.campo()?.nativeElement.focus();
    });
  }

  protected escolher(etiqueta: string): void {
    this.escolhido.set(etiqueta);
  }

  /** O leitor de mão digita como um teclado: se vier uma etiqueta, seleciona o pacote dela. */
  protected digitar(texto: string): void {
    const etiqueta = /^BR\d{8}$/i.exec(texto.trim())?.[0].toUpperCase();
    if (etiqueta && this.pacotes().some((p) => p.etiqueta === etiqueta)) {
      this.escolhido.set(etiqueta);
      this.cep.set('');
    } else {
      this.cep.set(/^B/i.test(texto.trim()) ? texto.trim().slice(0, 10) : formatarCep(texto));
    }
    this.campo()!.nativeElement.value = this.cep();
  }

  protected enviar(): void {
    if (this.resposta().pode) void this.fazer('ResolverConferencia', this.cep());
  }

  protected separar(): void {
    void this.fazer('SepararDevolucao');
  }

  private async fazer(tipo: 'ResolverConferencia' | 'SepararDevolucao', cep?: string): Promise<void> {
    this.ocupado.set(true);
    await this.centro.executar({ tipo, etiqueta: this.etiquetaAtual(), cep });
    this.ocupado.set(false);
  }
}
