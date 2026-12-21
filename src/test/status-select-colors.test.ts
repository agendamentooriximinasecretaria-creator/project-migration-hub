import { describe, expect, it } from 'vitest';
import {
  APPOINTMENT_STATUS_TONE,
  VISIT_STATUS_CHART_COLOR,
  getSituationSelectPresentation,
  getVisitStatusSelectPresentation,
  SITUATIONS,
  VISIT_STATUSES,
} from '@/cad/lib/constants';
import type { AppointmentStatus, VisitStatus } from '@/cad/lib/types';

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

  it.each([
    ['agendado', 'bg-sky-50'],
    ['realizado', 'bg-emerald-50'],
    ['reagendado', 'bg-violet-50'],
    ['cancelado', 'bg-slate-100'],
  ])('mantém a cor do status do agendamento %s', (status, tone) => {
    expect(APPOINTMENT_STATUS_TONE[status as AppointmentStatus]).toContain(tone);
  });

  it.each([
    ['agendado', '#0ea5e9'],
    ['pendente', '#f59e0b'],
    ['realizado', '#10b981'],
    ['reagendado', '#8b5cf6'],
    ['nao_realizado', '#f43f5e'],
    ['cancelado', '#64748b'],
  ])('associa uma cor fixa ao status %s nos relatórios', (status, color) => {
    expect(VISIT_STATUS_CHART_COLOR[status as VisitStatus]).toBe(color);
  });

  it('mantém neutras opções desconhecidas e aceita as listas oficiais', () => {
    expect(getVisitStatusSelectPresentation('status_personalizado')).toEqual({});
    expect(getSituationSelectPresentation('situacao_personalizada')).toEqual({});
    expect(VISIT_STATUSES).toHaveLength(6);
    expect(SITUATIONS).toHaveLength(4);
  });
});
