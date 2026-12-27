import { Caixa, Planta, Rampa } from './modelos';
import { chegandoNa, destinoDoCep, emQuantoTempo, formatarCep, haQuantoTempo, situacaoDa, tomDa, unicaDoDestino } from './regras';

const rampa = (parte: Partial<Rampa> = {}): Rampa => ({
  numero: 1, destino: { codigo: 'SPC', nome: 'São Paulo Capital' }, estado: 'Livre', quantidade: 5, capacidade: 24, pesoGramas: 0,
  desde: '', assumida: false, ajuda: false, errados: [], porHora: 0, encheEmSegundos: null,
  desviador: { estado: 'Bom', milissegundos: 120, pacotesAteOLimite: null }, ...parte,
});

describe('regras do painel', () => {
  it('formata o CEP enquanto a pessoa digita', () => {
    expect(formatarCep('013')).toBe('013');
    expect(formatarCep('01310100')).toBe('01310-100');
    expect(formatarCep('01310-1009')).toBe('01310-100');
  });

  it('só acha destino com o CEP completo e dentro de uma faixa', () => {
    const faixas = [{ inicio: 1_000_000, fim: 5_999_999, destino: 'SPC' }];
    expect(destinoDoCep('05999-999', faixas)).toBe('SPC');
    expect(destinoDoCep('06000-000', faixas)).toBeNull();
    expect(destinoDoCep('0599', faixas)).toBeNull();
  });

  it('pacote errado e ajuda chamam atenção mesmo com espaço na gaiola', () => {
    expect(tomDa(rampa())).toBe('bom');
    expect(tomDa(rampa({ quantidade: 20 }))).toBe('atencao');
    expect(tomDa(rampa({ ajuda: true }))).toBe('urgente');
    const errado = rampa({ errados: [{ etiqueta: 'A', cepLido: null, destino: null, pesoGramas: 1, desde: '' }] });
    expect(tomDa(errado)).toBe('urgente');
    expect(situacaoDa(errado)).toBe('Pacote errado');
  });

  it('mostra a previsão, mas o problema vem antes', () => {
    expect(situacaoDa(rampa({ encheEmSegundos: 190 }))).toBe('Enche: 3 min');
    expect(situacaoDa(rampa({ encheEmSegundos: 40 }))).toBe('Quase cheia');
    expect(situacaoDa(rampa({ encheEmSegundos: 190, estado: 'Travada' }))).toBe('Travada');
    expect([59, 60, 89, 3500, 3600].map(emQuantoTempo)).toEqual(['menos de 1 min', '1 min', '1 min', '58 min', 'mais de 1 h']);
  });

  it('desviador lento pede atenção e no limite é urgente', () => {
    const com = (estado: 'Lento' | 'NoLimite') => rampa({ desviador: { estado, milissegundos: 160, pacotesAteOLimite: 8 } });
    expect(tomDa(com('Lento'))).toBe('atencao');
    expect(tomDa(com('NoLimite'))).toBe('urgente');
    expect(situacaoDa(com('NoLimite'))).toBe('Desviador parado');
  });

  it('sabe quando a rampa é a única do destino', () => {
    const rio = { codigo: 'RJE', nome: 'Rio e Espírito Santo' };
    const rampas = [rampa({ numero: 1 }), rampa({ numero: 2, destino: rio }), rampa({ numero: 11 })];
    expect(rampas.map((r) => unicaDoDestino(r, rampas))).toEqual([false, true, false]);
  });

  it('calcula a chegada dando a volta na esteira', () => {
    const planta = { velocidade: 1.5, tracado: { comprimento: 60, rampas: [6] } } as Planta;
    const caixa = (posicao: number, alvo: number) => ({ posicao, rampa: alvo }) as Caixa;
    expect(chegandoNa(1, [caixa(57, 1), caixa(3, 1), caixa(4, 2)], planta)).toEqual([2, 6]);
  });

  it('mostra o tempo na maior unidade que cabe', () => {
    expect(haQuantoTempo('2026-01-01T10:00:00Z', '2026-01-01T10:00:42Z')).toBe('42 s');
    expect(haQuantoTempo('2026-01-01T10:00:00Z', '2026-01-01T10:05:10Z')).toBe('5 min');
    expect(haQuantoTempo('2026-01-01T10:00:00Z', '2026-01-01T11:20:00Z')).toBe('1 h 20 min');
  });
});
