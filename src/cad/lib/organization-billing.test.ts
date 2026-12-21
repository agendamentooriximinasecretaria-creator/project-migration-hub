import { describe, expect, it } from 'vitest';
import {
  calcularMetricasComerciaisMaster,
  correspondeAoFiltroComercial,
  isOrganizationExempt,
  statusVencimentoOrganizacao,
  type MasterBillingOrganization,
} from './organization-billing';

const dataBase: MasterBillingOrganization[] = [
  { id: 'mensal', status: 'active', billing_cycle: 'monthly', monthly_fee: 1490, due_day: 28, max_users: 10 },
  { id: 'anual', status: 'active', billing_cycle: 'annual', monthly_fee: 12000, due_day: 10, max_users: 25 },
  { id: 'isento', status: 'active', billing_cycle: 'exempt', monthly_fee: 0, due_day: 1, max_users: 15 },
  { id: 'zero', status: 'active', billing_cycle: 'monthly', monthly_fee: 0, due_day: 10, max_users: 5 },
  { id: 'suspenso', status: 'suspended', billing_cycle: 'monthly', monthly_fee: 800, due_day: 10, max_users: 10 },
];

describe('régua de cobrança e isenção institucional', () => {
  it('retorna o selo de isenção e a explicação de acesso livre sem vencimento', () => {
    const status = statusVencimentoOrganizacao(10, 'exempt', 0, new Date('2026-12-19T12:00:00'));
    expect(status.kind).toBe('exempt');
    expect(status.rotulo).toBe('Isento / Parceria');
    expect(status.classe).toContain('dark:bg-emerald-950/60');
    expect(status.explicacao).toContain('nunca é bloqueado por vencimento');
  });

  it('trata qualquer valor igual ou inferior a zero como isento mesmo com ciclo mensal', () => {
    expect(isOrganizationExempt('monthly', 0)).toBe(true);
    expect(statusVencimentoOrganizacao(10, 'monthly', 0).kind).toBe('exempt');
  });

  it('calcula dias restantes respeitando o último dia do mês', () => {
    expect(statusVencimentoOrganizacao(31, 'monthly', 100, new Date('2026-12-19T12:00:00')).daysUntilDue).toBe(12);
    expect(statusVencimentoOrganizacao(31, 'monthly', 100, new Date('2027-02-27T12:00:00')).rotulo).toBe('Vence em 1 dia(s)');
  });

  it('avisa sete dias antes e não afirma que um pagamento não foi recebido', () => {
    const soon = statusVencimentoOrganizacao(21, 'monthly', 100, new Date('2026-12-19T12:00:00'));
    expect(soon.rotulo).toBe('Vence em 2 dia(s)');
    const overdue = statusVencimentoOrganizacao(10, 'monthly', 100, new Date('2026-12-19T12:00:00'));
    expect(overdue.rotulo).toBe('Vencida há 9 dia(s)');
    expect(overdue.explicacao).toContain('não confirma');
  });

  it('não inventa mês de vencimento para contratos anuais', () => {
    expect(statusVencimentoOrganizacao(10, 'annual', 1200, new Date('2026-12-19T12:00:00')).kind).toBe('annual');
  });

  it('mantém contratos isentos livres de atraso mesmo muito depois do vencimento', () => {
    const futureDate = new Date('2030-12-21T12:00:00');
    const exemptStatus = statusVencimentoOrganizacao(1, 'exempt', 0, futureDate);
    expect(exemptStatus.kind).toBe('exempt');
    expect(correspondeAoFiltroComercial(dataBase[2]!, 'overdue', futureDate)).toBe(false);
  });

  it('nunca inclui contratos isentos no filtro de atraso financeiro', () => {
    const free = dataBase[2];
    expect(free).toBeDefined();
    expect(correspondeAoFiltroComercial(free!, 'overdue', new Date('2026-12-19T12:00:00'))).toBe(false);
  });

  it('separa filtros de pagantes em dia, atraso e suspensão manual', () => {
    const monthly = dataBase[0];
    const suspended = dataBase[4];
    expect(monthly).toBeDefined();
    expect(suspended).toBeDefined();
    expect(correspondeAoFiltroComercial(monthly!, 'paying-current', new Date('2026-12-19T12:00:00'))).toBe(true);
    expect(correspondeAoFiltroComercial(suspended!, 'suspended', new Date('2026-12-19T12:00:00'))).toBe(true);
    expect(correspondeAoFiltroComercial(suspended!, 'overdue', new Date('2026-12-19T12:00:00'))).toBe(false);
  });

  it('calcula MRR, ARR, pagantes, isentos e capacidade sem somar anuidades no MRR', () => {
    const activeUsers = new Map([
      ['mensal', 8],
      ['anual', 20],
      ['isento', 7],
      ['zero', 1],
      ['suspenso', 10],
    ]);
    const metrics = calcularMetricasComerciaisMaster(dataBase, activeUsers);
    expect(metrics.mrr).toBe(1490);
    expect(metrics.arr).toBe(29880);
    expect(metrics.payingOrganizations).toBe(3);
    expect(metrics.exemptOrganizations).toBe(2);
    expect(metrics.activeOperators).toBe(36);
    expect(metrics.contractedOperators).toBe(55);
  });
});
