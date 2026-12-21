import { describe, expect, it } from 'vitest';
import {
  getSituationSelectPresentation,
  getVisitStatusSelectPresentation,
  SITUATIONS,
  VISIT_STATUSES,
} from '@/cad/lib/constants';

describe('cores das opções de situação e status', () => {
  it.each([
    ['agendado', 'bg-sky-50', 'bg-sky-500'],
    ['pendente', 'bg-amber-50', 'bg-amber-500'],
    ['realizado', 'bg-emerald-50', 'bg-emerald-500'],
    ['reagendado', 'bg-violet-50', 'bg-violet-500'],
    ['nao_realizado', 'bg-rose-50', 'bg-rose-500'],
    ['cancelado', 'bg-slate-100', 'bg-slate-500'],
  ])('aplica cor coerente ao status %s', (value, background, indicator) => {
    const presentation = getVisitStatusSelectPresentation(value);
    expect(presentation.tone).toContain(background);
    expect(presentation.indicatorClassName).toContain(indicator);
  });

  it.each([
    ['urgente', 'bg-rose-50', 'bg-rose-500'],
    ['prioridade', 'bg-orange-50', 'bg-orange-500'],
    ['normal', 'bg-slate-100', 'bg-slate-500'],
    ['reagendado', 'bg-sky-50', 'bg-sky-500'],
  ])('aplica cor coerente à situação %s', (value, background, indicator) => {
    const presentation = getSituationSelectPresentation(value);
    expect(presentation.tone).toContain(background);
    expect(presentation.indicatorClassName).toContain(indicator);
  });

  it('mantém neutras opções desconhecidas e aceita as listas oficiais', () => {
    expect(getVisitStatusSelectPresentation('status_personalizado')).toEqual({});
    expect(getSituationSelectPresentation('situacao_personalizada')).toEqual({});
    expect(VISIT_STATUSES).toHaveLength(6);
    expect(SITUATIONS).toHaveLength(4);
  });
});
