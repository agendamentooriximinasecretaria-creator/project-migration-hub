import { describe, expect, it } from 'vitest';
import { calculateInterviewerProductivity } from './team-productivity';

describe('cálculo de metas e produtividade de entrevistadores', () => {
  const visits = [
    { interviewer_id: 'a', status: 'realizado', result_item: { result: 'CADASTRO_FEITO_NA_VISITA' } },
    { interviewer_id: 'a', status: 'realizado', result_item: { result: 'ATUALIZACAO_FEITA_NA_VISITA' } },
    { interviewer_id: 'a', status: 'realizado', result_item: { result: 'CASA_FECHADA' } },
    { interviewer_id: 'a', status: 'agendado', result_item: null },
    { interviewer_id: 'b', status: 'realizado', result_item: { result: 'CASA_FECHADA' } },
  ];
  it('calcula total, sucessos, dificuldades e percentual da meta', () => {
    expect(calculateInterviewerProductivity(visits, 'a', 4)).toEqual({
      total: 3, success: 2, difficulties: 1, goal: 4, progressPercent: 75, effectivenessPercent: 67,
    });
  });
  it('ignora visitas de outros entrevistadores e não concluídas', () => expect(calculateInterviewerProductivity(visits, 'b', 2).total).toBe(1));
  it('trata meta zero sem divisão por zero', () => expect(calculateInterviewerProductivity(visits, 'a', 0).progressPercent).toBe(0));
  it('normaliza metas inválidas para zero', () => expect(calculateInterviewerProductivity(visits, 'a', -5).goal).toBe(0));
});
