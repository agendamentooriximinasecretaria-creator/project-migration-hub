import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { calcularTempoEspera, gerarMensagemWhatsAppAgendamento } from './utils';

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

  it('mantém esperas anteriores a sete dias no nível recente', () => {
    expect(calcularTempoEspera('2026-12-13T12:00:00.000Z')).toEqual({
      texto: 'Aguardando há 5 dias', nivel: 'recente', diasDecorridos: 5,
    });
  });

  it('classifica esperas a partir de sete dias como atenção', () => {
    expect(calcularTempoEspera('2026-12-11T12:00:00.000Z')).toEqual({
      texto: 'Aguardando há 7 dias', nivel: 'atencao', diasDecorridos: 7,
    });
  });

  it('classifica esperas a partir de quinze dias como críticas', () => {
    expect(calcularTempoEspera('2026-12-03T12:00:00.000Z')).toEqual({
      texto: 'Aguardando há 15 dias', nivel: 'critico', diasDecorridos: 15,
    });
  });

  it('respeita limites de atenção e criticidade configurados pela unidade', () => {
    expect(calcularTempoEspera('2026-12-15T12:00:00.000Z', 'espera', 3, 10).nivel).toBe('atencao');
    expect(calcularTempoEspera('2026-12-08T12:00:00.000Z', 'espera', 3, 10).nivel).toBe('critico');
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

describe('gerarMensagemWhatsAppAgendamento', () => {
  it('substitui as quatro variáveis do modelo configurado', () => {
    expect(gerarMensagemWhatsAppAgendamento({
      nome: 'Maria da Silva',
      protocolo: 'CAD-2026-0001',
      data: '2026-12-18',
      horario: '09:00',
      orgao: 'SEMAS',
      modelo: 'Olá {cidadao}; protocolo {protocolo}; visita {data}; órgão {orgao}.',
    })).toBe('Olá Maria da Silva; protocolo CAD-2026-0001; visita 18/12/2026 às 09:00; órgão SEMAS.');
  });

  it('usa o modelo padrão quando o texto personalizado está vazio', () => {
    expect(gerarMensagemWhatsAppAgendamento({
      nome: 'Maria da Silva',
      data: '2026-12-18',
      orgao: 'SEMAS',
      modelo: '   ',
    })).toContain('Olá, Maria da Silva! Falamos da equipe do SEMAS.');
  });
});
