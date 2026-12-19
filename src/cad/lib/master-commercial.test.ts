import { describe, expect, it } from 'vitest';
import { calcularPropostaComercialIgd } from './master-commercial';

describe('simulador comercial de proposta IGD-PBF', () => {
  it('calcula faixa interna de 10% a 15% e valor central de 12,5%', () => {
    const result = calcularPropostaComercialIgd('small-i', 8000);
    expect(result.valorMinimoMensal).toBe(800);
    expect(result.valorRecomendadoMensal).toBe(1000);
    expect(result.valorMaximoMensal).toBe(1200);
    expect(result.limiteRecomendadoOperadores).toBe(10);
  });

  it('ajusta o limite de operadores conforme o porte escolhido', () => {
    expect(calcularPropostaComercialIgd('small-ii', 15000).limiteRecomendadoOperadores).toBe(25);
    expect(calcularPropostaComercialIgd('medium', 25000).limiteRecomendadoOperadores).toBe(40);
    expect(calcularPropostaComercialIgd('large', 45000).limiteRecomendadoOperadores).toBe(60);
  });

  it('protege a simulação contra estimativas negativas ou não numéricas', () => {
    expect(calcularPropostaComercialIgd('large', -100).repasseMensalInformado).toBe(0);
    expect(calcularPropostaComercialIgd('medium', Number.NaN).valorRecomendadoMensal).toBe(0);
  });
});
