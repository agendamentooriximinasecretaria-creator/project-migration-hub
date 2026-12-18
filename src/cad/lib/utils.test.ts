import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { calcularTempoEspera } from './utils';

describe('calcularTempoEspera', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-18T12:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('exibe horas para esperas inferiores a 24 horas', () => {
    expect(calcularTempoEspera('2026-12-18T06:00:00.000Z')).toEqual({
      texto: 'Aguardando há 6 horas', nivel: 'recente', diasDecorridos: 0,
    });
  });

  it('classifica esperas de um a seis dias como atenção', () => {
    expect(calcularTempoEspera('2026-12-13T12:00:00.000Z')).toEqual({
      texto: 'Aguardando há 5 dias', nivel: 'atencao', diasDecorridos: 5,
    });
  });

  it('classifica esperas a partir de sete dias como críticas', () => {
    expect(calcularTempoEspera('2026-12-11T12:00:00.000Z')).toEqual({
      texto: 'Aguardando há 7 dias', nivel: 'critico', diasDecorridos: 7,
    });
  });

  it('converte períodos superiores a 30 dias em meses e dias', () => {
    expect(calcularTempoEspera('2026-11-06T12:00:00.000Z')).toEqual({
      texto: 'Aguardando há 1 mês e 12 dias', nivel: 'critico', diasDecorridos: 42,
    });
  });

  it('exibe somente meses quando não há dias restantes', () => {
    expect(calcularTempoEspera('2026-10-19T12:00:00.000Z')).toEqual({
      texto: 'Aguardando há 2 meses', nivel: 'critico', diasDecorridos: 60,
    });
  });

  it('usa o texto de atraso para compromissos vencidos', () => {
    expect(calcularTempoEspera('2026-11-30T12:00:00.000Z', 'atraso')).toEqual({
      texto: 'Atrasado há 18 dias', nivel: 'critico', diasDecorridos: 18,
    });
  });

  it('não gera duração negativa para datas futuras', () => {
    expect(calcularTempoEspera('2026-12-19T12:00:00.000Z')).toEqual({
      texto: 'Data ainda não alcançada', nivel: 'recente', diasDecorridos: 0,
    });
  });

  it('trata datas inválidas sem lançar exceção', () => {
    expect(calcularTempoEspera('data-invalida')).toEqual({
      texto: 'Tempo indisponível', nivel: 'recente', diasDecorridos: 0,
    });
  });
});