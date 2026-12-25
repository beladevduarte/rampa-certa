import {
  AmbientLight, BoxGeometry, BufferGeometry, CanvasTexture, Color, DirectionalLight, EdgesGeometry, ExtrudeGeometry, Group,
  HemisphereLight, InstancedMesh, LineBasicMaterial, LineSegments, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial,
  Object3D, OrthographicCamera, PCFShadowMap, Path, PlaneGeometry, Raycaster, Scene, Shape, ShadowMaterial, Sprite,
  SpriteMaterial, SRGBColorSpace, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { Planta, Quadro } from '../centro/modelos';
import { Corredor, Tom, corredorDa, tomDa } from '../centro/regras';
import { diferenca, pontoEm, raioDa } from './percurso';

export const COR_DO_CORREDOR: Record<Corredor, string> = {
  azul: '#1d5fd1', roxo: '#7a3fc4', petroleo: '#0b7c86', rosa: '#bf2f78', grafite: '#46545d',
};
const COR_DO_TOM: Record<Tom, string> = { bom: '#1b8a4b', atencao: '#f2a900', urgente: '#d42c20' };

const LARGURA = 1.1;
const ALTURA = 0.9;
const VAGAS = 24;
const TEMPO_DE_DESCIDA = 0.7;

interface CaixaNaTela { malha: Mesh; metros: number; alvo: number; rampa: number | null }
interface Descida { malha: Mesh; de: Vector3; ate: Vector3; tempo: number }
interface RampaNaTela { placa: Sprite; pilha: InstancedMesh; tom: Tom | null; cheias: number; fora: number }

/** Desenho do galpão. Não conhece o Angular: recebe quadros e desenha. */
export class Cena {
  private readonly cena = new Scene();
  private readonly camera = new OrthographicCamera();
  private readonly desenho: WebGLRenderer;
  private readonly caixas = new Map<string, CaixaNaTela>();
  private readonly rampas = new Map<number, RampaNaTela>();
  private readonly tampas = new Map<number, MeshLambertMaterial>();
  private readonly placas = new Map<string, SpriteMaterial>();
  private readonly descidas: Descida[] = [];
  private readonly espera: Mesh[] = [];
  private readonly papelao = new MeshLambertMaterial({ color: '#c99a62' });
  private readonly formaDaCaixa = new BoxGeometry(1, 1, 1);
  private readonly chaoClaro = new MeshLambertMaterial();
  private readonly metal = new MeshLambertMaterial();
  private readonly borracha = new MeshLambertMaterial();
  private readonly arame = new LineBasicMaterial();
  private readonly feixe = new MeshBasicMaterial({ color: '#ff3b30', transparent: true, opacity: 0.35, side: 2 });
  private readonly luz = new HemisphereLight('#ffffff', '#8b98a0', 1.6);
  private readonly sol = new DirectionalLight('#ffffff', 2);
  private readonly taliscas: InstancedMesh;
  private readonly observador: ResizeObserver;
  private andado = 0;
  private ligada = true;
  private ultimoDesvio = -1;
  private anterior = 0;
  private quadros = 0;
  private lentos = 0;
  private simplificada = 0;
  private quadroPedido = 0;

  constructor(private readonly tela: HTMLCanvasElement, private readonly planta: Planta, aoTocar: (rampa: number) => void) {
    this.desenho = new WebGLRenderer({ canvas: tela, antialias: true, alpha: true });
    this.desenho.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.desenho.shadowMap.enabled = true;
    this.desenho.shadowMap.type = PCFShadowMap;

    this.iluminar();
    this.taliscas = this.montarEsteira();
    this.montarEntrada();
    this.montarLeitor();
    planta.tracado.rampas.forEach((metros, i) => this.montarRampa(i + 1, metros));

    this.observador = new ResizeObserver(() => this.enquadrar());
    this.observador.observe(tela.parentElement!);
    this.enquadrar();

    tela.addEventListener('click', (e) => {
      const rampa = this.rampaEm(e);
      if (rampa) aoTocar(rampa);
    });
    tela.addEventListener('pointermove', (e) => (tela.style.cursor = this.rampaEm(e) ? 'pointer' : ''));
    this.quadroPedido = requestAnimationFrame(this.animar);
  }

  tema(escuro: boolean): void {
    this.chaoClaro.color.set(escuro ? '#5b6a73' : '#f4f6f6');
    this.metal.color.set(escuro ? '#7d8d96' : '#b9c4c9');
    this.borracha.color.set(escuro ? '#36464f' : '#2c363c');
    this.arame.color.set(escuro ? '#a9b8c0' : '#5c6b73');
    this.luz.intensity = escuro ? 1.1 : 1.6;
  }

  atualizar(quadro: Quadro): void {
    this.ligada = quadro.ligada;

    for (const desvio of quadro.desvios) {
      if (desvio.sequencia <= this.ultimoDesvio) continue;
      this.ultimoDesvio = desvio.sequencia;
      this.descer(desvio.etiqueta, desvio.rampa);
    }

    const vivas = new Set<string>();
    for (const caixa of quadro.caixas) {
      vivas.add(caixa.etiqueta);
      let naTela = this.caixas.get(caixa.etiqueta);
      if (!naTela) {
        naTela = { malha: this.novaCaixa(caixa.pesoGramas), metros: caixa.posicao, alvo: caixa.posicao, rampa: null };
        this.caixas.set(caixa.etiqueta, naTela);
      }
      naTela.alvo = caixa.posicao;
      const rampa = caixa.rampa ?? 0;
      if (naTela.rampa !== rampa) {
        naTela.rampa = rampa;
        this.pintar(naTela.malha, rampa);
      }
    }
    for (const [etiqueta, caixa] of this.caixas) {
      if (vivas.has(etiqueta)) continue;
      this.cena.remove(caixa.malha);
      this.caixas.delete(etiqueta);
    }

    this.espera.forEach((malha, i) => (malha.visible = i < quadro.ritmo.fila));

    for (const rampa of quadro.rampas)
      this.mostrarRampa(rampa.numero, tomDa(rampa), rampa.quantidade / rampa.capacidade, rampa.estado === 'TrocandoGaiola');
    const fila = quadro.conferencia.pacotes.length;
    this.mostrarRampa(this.planta.rampaConferencia, fila >= 15 || quadro.conferencia.ajuda ? 'urgente' : fila >= 5 ? 'atencao' : 'bom',
      fila / quadro.conferencia.capacidade, false);
  }

  destruir(): void {
    cancelAnimationFrame(this.quadroPedido);
    this.observador.disconnect();
    this.cena.traverse((o) => (o as Mesh).geometry?.dispose());
    for (const m of [...this.tampas.values(), ...this.placas.values()]) {
      m.map?.dispose();
      m.dispose();
    }
    this.desenho.dispose();
  }

  private readonly animar = (agora: number) => {
    this.quadroPedido = requestAnimationFrame(this.animar);
    const dt = Math.min((agora - (this.anterior || agora)) / 1000, 0.5);
    this.anterior = agora;
    const { comprimento } = this.planta.tracado;
    const passo = this.ligada ? this.planta.velocidade * dt : 0;

    // Entre um quadro e outro a caixa segue sozinha; o desvio para a posição real é corrigido aos poucos.
    for (const caixa of this.caixas.values()) {
      caixa.alvo += passo;
      caixa.metros += passo;
      const erro = diferenca(caixa.metros, caixa.alvo, comprimento);
      caixa.metros += Math.abs(erro) > 3 ? erro : erro * Math.min(1, dt * 5);
      this.posicionar(caixa.malha, caixa.metros);
    }

    for (let i = this.descidas.length - 1; i >= 0; i--) {
      const descida = this.descidas[i];
      descida.tempo += dt;
      const t = Math.min(descida.tempo / TEMPO_DE_DESCIDA, 1);
      descida.malha.position.lerpVectors(descida.de, descida.ate, t * t * 0.4 + t * 0.6);
      if (t < 1) continue;
      this.cena.remove(descida.malha);
      this.descidas.splice(i, 1);
    }

    if (passo) {
      this.andado += passo;
      this.moverTaliscas();
    }
    this.desenhar();
  };

  /**
   * Em aparelho sem placa de vídeo, troca sombra e nitidez por movimento. Mede o custo do desenho,
   * e não o intervalo entre quadros, porque o navegador espaça os quadros de uma janela encoberta.
   */
  private desenhar(): void {
    const medir = this.simplificada < 3 && ++this.quadros % 10 === 0;
    const inicio = performance.now();
    this.desenho.render(this.cena, this.camera);
    if (!medir) return;

    // Ler um ponto obriga o vídeo a terminar o desenho antes de seguir.
    const gl = this.desenho.getContext();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    this.lentos = performance.now() - inicio > 25 ? this.lentos + 1 : 0;
    if (this.lentos < 3) return;
    this.lentos = 0;
    this.simplificada++;
    if (this.simplificada === 1) {
      this.sol.castShadow = false;
      this.desenho.setPixelRatio(1);
    } else {
      this.desenho.setPixelRatio(this.simplificada === 2 ? 0.75 : 0.5);
    }
    this.enquadrar();
  }

  private iluminar(): void {
    const { sol } = this;
    sol.position.set(-10, 24, 14);
    sol.castShadow = true;
    sol.shadow.mapSize.set(2048, 2048);
    Object.assign(sol.shadow.camera, { left: -24, right: 24, top: 16, bottom: -16, near: 1, far: 60 });
    this.cena.add(sol, this.luz, new AmbientLight('#ffffff', 0.4));

    const chao = new Mesh(new PlaneGeometry(80, 50), new ShadowMaterial({ opacity: 0.16 }));
    chao.rotation.x = -Math.PI / 2;
    chao.receiveShadow = true;
    this.cena.add(chao);
  }

  private montarEsteira(): InstancedMesh {
    const { tracado } = this.planta;
    const oval = (folga: number, Tipo: typeof Path) => {
      const raio = raioDa(tracado) + folga;
      const meio = tracado.reta / 2;
      const p = new Tipo();
      p.moveTo(-meio, -raio);
      p.lineTo(meio, -raio);
      p.absarc(meio, 0, raio, -Math.PI / 2, Math.PI / 2, false);
      p.lineTo(-meio, raio);
      p.absarc(-meio, 0, raio, Math.PI / 2, (3 * Math.PI) / 2, false);
      return p;
    };
    const anel = (largura: number, altura: number, base: number, material: MeshLambertMaterial) => {
      const forma = oval(largura / 2, Shape) as Shape;
      forma.holes.push(oval(-largura / 2, Path));
      const malha = new Mesh(new ExtrudeGeometry(forma, { depth: altura, bevelEnabled: false, curveSegments: 32 }), material);
      malha.rotation.x = -Math.PI / 2;
      malha.position.y = base;
      malha.castShadow = malha.receiveShadow = true;
      this.cena.add(malha);
    };
    anel(LARGURA + 0.24, 0.42, ALTURA - 0.46, this.metal);
    anel(LARGURA, 0.06, ALTURA - 0.06, this.borracha);

    const pes = new InstancedMesh(new BoxGeometry(0.14, ALTURA - 0.46, 0.14), this.metal, 32);
    const m = new Matrix4();
    for (let i = 0; i < 32; i++) {
      const p = pontoEm((i * tracado.comprimento) / 32, tracado);
      pes.setMatrixAt(i, m.makeTranslation(p.x, (ALTURA - 0.46) / 2, p.z));
    }
    this.cena.add(pes);

    const quantas = Math.round(tracado.comprimento / 0.75);
    const taliscas = new InstancedMesh(new BoxGeometry(0.05, 0.02, LARGURA - 0.1), new MeshBasicMaterial({ color: '#5d6d76' }), quantas);
    taliscas.frustumCulled = false;
    this.cena.add(taliscas);
    queueMicrotask(() => this.moverTaliscas());
    return taliscas;
  }

  private readonly auxiliar = new Object3D();

  private moverTaliscas(): void {
    const { tracado } = this.planta;
    for (let i = 0; i < this.taliscas.count; i++) {
      const p = pontoEm(this.andado + (i * tracado.comprimento) / this.taliscas.count, tracado);
      this.auxiliar.position.set(p.x, ALTURA + 0.01, p.z);
      this.auxiliar.rotation.y = -p.direcao;
      this.auxiliar.updateMatrix();
      this.taliscas.setMatrixAt(i, this.auxiliar.matrix);
    }
    this.taliscas.instanceMatrix.needsUpdate = true;
  }

  private montarEntrada(): void {
    const ponta = pontoEm(this.planta.tracado.entrada, this.planta.tracado).x - LARGURA / 2;
    const comprimento = 5;
    const corpo = this.bloco(comprimento, 0.42, LARGURA + 0.24, this.metal, ponta - comprimento / 2 - 0.1, ALTURA - 0.25, 0);
    const lona = this.bloco(comprimento, 0.06, LARGURA, this.borracha, ponta - comprimento / 2 - 0.1, ALTURA - 0.03, 0);
    this.cena.add(corpo, lona);
    for (let i = 0; i < 4; i++) {
      const caixa = this.novaCaixa(900 + ((i * 2700) % 5000));
      this.pintar(caixa, 0);
      caixa.position.set(ponta - 0.7 - i * 1.15, ALTURA + caixa.scale.y / 2, 0);
      this.espera.push(caixa);
    }
  }

  private montarLeitor(): void {
    const p = pontoEm(this.planta.tracado.leitor, this.planta.tracado);
    const vao = LARGURA + 0.5;
    const portal = new MeshLambertMaterial({ color: '#4a5f6b' });
    for (const lado of [-1, 1]) this.cena.add(this.bloco(0.35, 2.5, 0.16, portal, p.x, 1.25, p.z + (lado * vao) / 2));
    this.cena.add(this.bloco(0.5, 0.28, vao + 0.16, portal, p.x, 2.5, p.z));
    const luz = new Mesh(new PlaneGeometry(vao - 0.2, 1.45), this.feixe);
    luz.rotation.y = Math.PI / 2;
    luz.position.set(p.x, ALTURA + 0.73, p.z);
    this.cena.add(luz);
  }

  private montarRampa(numero: number, metros: number): void {
    const p = pontoEm(metros, this.planta.tracado);
    const lado = Math.sign(p.z);
    const cor = new MeshLambertMaterial({ color: COR_DO_CORREDOR[corredorDa(numero)] });
    const grupo = new Group();
    grupo.position.set(p.x, 0, p.z + lado * (LARGURA / 2 + 0.12));
    grupo.userData['rampa'] = numero;

    const inclinada = new Group();
    inclinada.position.set(0, 0.68, lado * 0.95);
    inclinada.rotation.x = lado * 0.22;
    inclinada.add(this.bloco(1.35, 0.08, 2, cor, 0, 0, 0));
    for (const x of [-0.7, 0.7]) inclinada.add(this.bloco(0.07, 0.3, 2, cor, x, 0.1, 0));
    grupo.add(inclinada);

    const z = lado * 2.95;
    const conferencia = numero === this.planta.rampaConferencia;
    if (conferencia) {
      grupo.add(this.bloco(2.3, 0.1, 1.7, this.chaoClaro, 0, 0.5, z));
      for (const [px, pz] of [[-1, -0.7], [1, -0.7], [-1, 0.7], [1, 0.7]]) grupo.add(this.bloco(0.1, 0.5, 0.1, this.metal, px, 0.25, z + pz));
    } else {
      grupo.add(this.bloco(1.9, 0.1, 1.7, this.metal, 0, 0.12, z));
      const grade = new LineSegments(this.grade(1.9, 1.75, 1.7), this.arame);
      grade.position.set(0, 0.17, z);
      grupo.add(grade);
    }

    const pilha = new InstancedMesh(new BoxGeometry(0.54, 0.36, 0.74), this.papelao, VAGAS);
    const m = new Matrix4();
    const base = conferencia ? 0.74 : 0.36;
    for (let i = 0; i < VAGAS; i++) {
      const camada = Math.floor(i / 6);
      m.makeTranslation(((i % 3) - 1) * 0.59, base + camada * 0.38, z + (Math.floor(i / 3) % 2 ? 0.39 : -0.39));
      pilha.setMatrixAt(i, m);
      pilha.setColorAt(i, new Color().setHSL(0, 0, 0.86 + ((i * 7) % 5) * 0.035));
    }
    pilha.count = 0;
    pilha.castShadow = true;
    pilha.frustumCulled = false;
    grupo.add(pilha);

    const placa = new Sprite();
    placa.scale.set(1.75, 1.75, 1);
    placa.position.set(0, 3, z);
    grupo.add(placa);

    // Alvo de toque maior do que o desenho.
    const toque = new Mesh(new BoxGeometry(2.6, 3.8, 4.2), new MeshBasicMaterial({ visible: false }));
    toque.position.set(0, 1.9, lado * 2);
    grupo.add(toque);

    this.cena.add(grupo);
    this.rampas.set(numero, { placa, pilha, tom: null, cheias: -1, fora: 0 });
  }

  private mostrarRampa(numero: number, tom: Tom, ocupacao: number, semGaiola: boolean): void {
    const rampa = this.rampas.get(numero)!;
    const cheias = semGaiola ? 0 : Math.min(VAGAS, Math.ceil(ocupacao * VAGAS));
    if (rampa.cheias !== cheias) rampa.pilha.count = rampa.cheias = cheias;
    if (rampa.tom === tom) return;
    rampa.tom = tom;
    rampa.placa.material = this.materialDaPlaca(numero, tom);
  }

  private grade(largura: number, altura: number, fundo: number): BufferGeometry {
    return new EdgesGeometry(new BoxGeometry(largura, altura, fundo, 1, 1, 1).translate(0, altura / 2, 0));
  }

  private bloco(l: number, a: number, f: number, material: MeshLambertMaterial, x: number, y: number, z: number): Mesh {
    const malha = new Mesh(new BoxGeometry(l, a, f), material);
    malha.position.set(x, y, z);
    malha.castShadow = malha.receiveShadow = true;
    return malha;
  }

  private novaCaixa(pesoGramas: number): Mesh {
    const lado = 0.55 + Math.min(pesoGramas / 9000, 1) * 0.3;
    const malha = new Mesh<BufferGeometry, MeshLambertMaterial[]>(this.formaDaCaixa, Array(6).fill(this.papelao));
    malha.scale.set(lado, lado * 0.7, lado);
    malha.castShadow = true;
    this.cena.add(malha);
    return malha;
  }

  private posicionar(malha: Mesh, metros: number): void {
    const p = pontoEm(metros, this.planta.tracado);
    malha.position.set(p.x, ALTURA + malha.scale.y / 2, p.z);
    // Na reta de volta a caixa não gira de ponta-cabeça, para o número continuar legível.
    malha.rotation.y = p.direcao > Math.PI * 0.98 && p.direcao < Math.PI * 1.02 ? 0 : -p.direcao;
  }

  private pintar(malha: Mesh, rampa: number): void {
    const lados = Array<MeshLambertMaterial>(6).fill(this.papelao);
    lados[2] = this.tampa(rampa);
    malha.material = lados;
  }

  private descer(etiqueta: string, rampa: number): void {
    const caixa = this.caixas.get(etiqueta);
    if (!caixa) return;
    this.caixas.delete(etiqueta);
    const p = pontoEm(this.planta.tracado.rampas[rampa - 1], this.planta.tracado);
    const lado = Math.sign(p.z);
    caixa.malha.rotation.set(0, 0, 0);
    this.descidas.push({
      malha: caixa.malha,
      de: new Vector3(p.x, caixa.malha.position.y, p.z),
      ate: new Vector3(p.x, 0.75, p.z + lado * (LARGURA / 2 + 2.3)),
      tempo: 0,
    });
  }

  private tampa(rampa: number): MeshLambertMaterial {
    let material = this.tampas.get(rampa);
    if (!material) {
      const cor = rampa ? COR_DO_CORREDOR[corredorDa(rampa)] : '#ffffff';
      material = new MeshLambertMaterial({ map: this.letreiro(rampa ? String(rampa) : '?', cor, rampa ? '#ffffff' : '#46545d', null) });
      this.tampas.set(rampa, material);
    }
    return material;
  }

  private materialDaPlaca(numero: number, tom: Tom): SpriteMaterial {
    const chave = `${numero}-${tom}`;
    let material = this.placas.get(chave);
    if (!material) {
      material = new SpriteMaterial({ map: this.letreiro(String(numero), COR_DO_CORREDOR[corredorDa(numero)], '#ffffff', tom) });
      this.placas.set(chave, material);
    }
    return material;
  }

  private letreiro(texto: string, fundo: string, letra: string, tom: Tom | null): CanvasTexture {
    const lado = 192;
    const quadro = document.createElement('canvas');
    quadro.width = quadro.height = lado;
    const c = quadro.getContext('2d')!;
    if (tom) {
      c.fillStyle = COR_DO_TOM[tom];
      c.beginPath();
      c.roundRect(4, 4, lado - 8, lado - 8, 34);
      c.fill();
      c.fillStyle = tom === 'urgente' ? COR_DO_TOM.urgente : fundo;
      c.beginPath();
      c.roundRect(20, 20, lado - 40, lado - 40, 22);
      c.fill();
    } else {
      c.fillStyle = fundo;
      c.fillRect(0, 0, lado, lado);
    }
    c.fillStyle = letra;
    c.font = `700 ${texto.length > 1 ? 118 : 138}px "Barlow Condensed", sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(texto, lado / 2, lado / 2 + 8);
    const textura = new CanvasTexture(quadro);
    textura.colorSpace = SRGBColorSpace;
    textura.anisotropy = 4;
    return textura;
  }

  private rampaEm(evento: MouseEvent): number | null {
    const area = this.tela.getBoundingClientRect();
    const ponto = new Vector2(((evento.clientX - area.left) / area.width) * 2 - 1, 1 - ((evento.clientY - area.top) / area.height) * 2);
    const raio = new Raycaster();
    raio.setFromCamera(ponto, this.camera);
    for (const { object } of raio.intersectObjects(this.cena.children, true))
      for (let o: Object3D | null = object; o; o = o.parent) if (o.userData['rampa']) return o.userData['rampa'];
    return null;
  }

  /** Escolhe entre a vista deitada e a em pé a que mostra o galpão maior na área disponível. */
  private enquadrar(): void {
    const { clientWidth: largura, clientHeight: altura } = this.tela.parentElement!;
    if (!largura || !altura) return;
    this.desenho.setSize(largura, altura, false);

    const cantos: Vector3[] = [];
    for (const x of [-19.2, 14.8]) for (const z of [-6.2, 6.6]) for (const y of [0, 3.2]) cantos.push(new Vector3(x, y, z));

    let melhor: { escala: number; posicao: Vector3; meio: Vector2 } | null = null;
    for (const [giro, elevacao] of [[0.14, 0.86], [1.3, 0.9]]) {
      const posicao = new Vector3(Math.sin(giro) * Math.cos(elevacao), Math.sin(elevacao), Math.cos(giro) * Math.cos(elevacao)).multiplyScalar(50);
      this.camera.position.copy(posicao);
      this.camera.lookAt(0, 0, 0);
      this.camera.updateMatrixWorld();
      const vistos = cantos.map((canto) => canto.clone().applyMatrix4(this.camera.matrixWorldInverse));
      const xs = vistos.map((v) => v.x);
      const ys = vistos.map((v) => v.y);
      const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      const escala = Math.min(largura / (x1 - x0), altura / (y1 - y0));
      if (!melhor || escala > melhor.escala) melhor = { escala, posicao, meio: new Vector2((x0 + x1) / 2, (y0 + y1) / 2) };
    }

    const { escala, posicao, meio } = melhor!;
    this.camera.position.copy(posicao);
    this.camera.lookAt(0, 0, 0);
    Object.assign(this.camera, {
      left: meio.x - largura / escala / 2, right: meio.x + largura / escala / 2,
      bottom: meio.y - altura / escala / 2, top: meio.y + altura / escala / 2, near: 1, far: 120,
    });
    this.camera.updateProjectionMatrix();
  }
}
