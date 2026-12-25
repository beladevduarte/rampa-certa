import { diferenca, pontoEm } from './percurso';

const tracado = { reta: 24, curva: 6, comprimento: 60, entrada: 57, leitor: 2, rampas: [] };

describe('percurso da esteira', () => {
  it('não tem salto em nenhum ponto da volta', () => {
    for (let s = 0; s < 60; s += 0.05) {
      const a = pontoEm(s, tracado);
      const b = pontoEm(s + 0.05, tracado);
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeCloseTo(0.05, 3);
    }
  });

  it('entra pelo meio da curva da esquerda', () => {
    const p = pontoEm(tracado.entrada, tracado);
    expect(p.z).toBeCloseTo(0);
    expect(p.x).toBeCloseTo(-12 - 6 / Math.PI);
  });

  it('mede a diferença pelo lado mais curto', () => {
    expect(diferenca(59, 1, 60)).toBe(2);
    expect(diferenca(1, 59, 60)).toBe(-2);
  });
});
