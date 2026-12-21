import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import {
  calculateGoalProgress,
  calculateTacPercent,
  distributeCadUnicoValidity,
  simulateCadUnicoUpdates,
} from '@/cad/features/goals/goals-utils';
import { calculateInterviewerProductivity } from '@/cad/lib/team-productivity';
import { ModuleAccessGate } from '@/cad/components/ModuleAccessGate';

const mocks = vi.hoisted(() => ({ moduleEnabled: false }));

vi.mock('@/cad/features/auth/AuthProvider', () => ({
  useAuth: () => ({
    perfil: { organization: { module_igd_pbf: mocks.moduleEnabled } },
  }),
}));

describe('Central IGD-PBF e metas', () => {
  beforeEach(() => {
    mocks.moduleEnabled = false;
  });

  it('distribui corretamente cadastros atualizados, em revisão, vencidos e sem data', () => {
    const now = new Date('2026-12-21T12:00:00.000Z');
    const result = distributeCadUnicoValidity([
      '2025-12-20',
      '2025-06-21',
      '2024-12-21',
      null,
      'data-invalida',
    ], now);

    expect(result).toEqual({ total: 5, updated: 1, review: 1, expired: 1, unknown: 2 });
  });

  it('calcula progresso global e individual com a meta mensal', () => {
    expect(calculateGoalProgress(25, 50)).toBe(50);
    const productivity = calculateInterviewerProductivity([
      { interviewer_id: 'team-1', status: 'realizado', result_item: { result: 'CADASTRO_FEITO_NA_VISITA' } },
      { interviewer_id: 'team-1', status: 'realizado', result_item: { result: 'CASA_FECHADA' } },
      { interviewer_id: 'team-1', status: 'agendado', result_item: null },
    ], 'team-1', 4);

    expect(productivity.progressPercent).toBe(50);
    expect(productivity.success).toBe(1);
    expect(productivity.difficulties).toBe(1);
  });

  it('não divide por zero quando o total de famílias é zero ou nulo', () => {
    expect(calculateTacPercent(10, 0)).toBeNull();
    expect(calculateTacPercent(10, null)).toBeNull();
    expect(simulateCadUnicoUpdates(4, 3, 0, 2).projectedTac).toBeNull();
  });

  it('bloqueia a tela institucional quando module_igd_pbf está desabilitado', () => {
    mocks.moduleEnabled = false;
    render(
      <ModuleAccessGate module="module_igd_pbf" label="Painel IGD-PBF">
        <div>Conteúdo reservado</div>
      </ModuleAccessGate>,
    );

    expect(screen.getByText('Módulo não contratado')).toBeInTheDocument();
    expect(screen.queryByText('Conteúdo reservado')).not.toBeInTheDocument();
  });
});
