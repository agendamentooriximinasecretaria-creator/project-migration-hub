import { beforeEach, describe, expect, it, vi } from 'vitest';

type QueryCall = { table: string; method: string; args: unknown[] };
type FakeResponse = { data: unknown[] | null; error: null; count: number | null };

const mocks = vi.hoisted(() => ({
  client: null as unknown,
}));

vi.mock('@/cad/lib/supabase', () => ({
  modoDemo: false,
  exigirSupabase: () => mocks.client,
}));

vi.mock('@/cad/demo/localDb', () => ({
  demoListVisits: vi.fn(async () => []),
}));

import { listVisits } from '@/cad/features/api';

function criarClienteFake(linhas: unknown[] = [], total = 25, papel: 'admin' | 'entrevistador' = 'admin') {
  const chamadas: QueryCall[] = [];
  const client = {
    rpc: vi.fn(async () => ({ data: 'org-1', error: null })),
    auth: { getUser: vi.fn(async () => ({ data: { user: { id: 'user-1' } }, error: null })) },
    from: vi.fn((table: string) => {
      let head = false;
      let inicio = 0;
      let fim = 999;
      const query = {
        select: vi.fn((...args: unknown[]) => {
          chamadas.push({ table, method: 'select', args });
          const options = args[1] as { head?: boolean } | undefined;
          head = options?.head === true;
          return query;
        }),
        eq: vi.fn((...args: unknown[]) => { chamadas.push({ table, method: 'eq', args }); return query; }),
        is: vi.fn((...args: unknown[]) => { chamadas.push({ table, method: 'is', args }); return query; }),
        or: vi.fn((...args: unknown[]) => { chamadas.push({ table, method: 'or', args }); return query; }),
        ilike: vi.fn((...args: unknown[]) => { chamadas.push({ table, method: 'ilike', args }); return query; }),
        in: vi.fn((...args: unknown[]) => { chamadas.push({ table, method: 'in', args }); return query; }),
        gte: vi.fn((...args: unknown[]) => { chamadas.push({ table, method: 'gte', args }); return query; }),
        lte: vi.fn((...args: unknown[]) => { chamadas.push({ table, method: 'lte', args }); return query; }),
        order: vi.fn((...args: unknown[]) => { chamadas.push({ table, method: 'order', args }); return query; }),
        range: vi.fn((...args: unknown[]) => {
          chamadas.push({ table, method: 'range', args });
          inicio = Number(args[0] ?? 0);
          fim = Number(args[1] ?? 999);
          return query;
        }),
        limit: vi.fn((...args: unknown[]) => { chamadas.push({ table, method: 'limit', args }); return query; }),
        maybeSingle: vi.fn(async () => ({
          data: table === 'profiles' ? { user_roles: [{ role: papel }] } : table === 'team_members' ? { id: 'interviewer-1' } : null,
          error: null,
        })),
        then: (
          resolve: (value: FakeResponse) => unknown,
          reject?: (reason: unknown) => unknown,
        ) => Promise.resolve({
          data: head ? null : table === 'visits' ? linhas.slice(inicio, fim + 1) : [],
          error: null,
          count: total,
        }).then(resolve, reject),
      };
      return query;
    }),
  };
  mocks.client = client;
  return { client, chamadas };
}

function visitasFake(quantidade: number) {
  return Array.from({ length: quantidade }, (_, index) => ({
    id: `visit-${index + 1}`,
    organization_id: 'org-1',
    case_id: `case-${index + 1}`,
    appointment_id: null,
    interviewer_id: 'interviewer-1',
    scheduled_date: '2026-12-20',
    scheduled_time: '09:00:00',
    actual_date: null,
    status: 'pendente',
    notes: null,
    created_by: 'user-1',
    created_at: '2026-12-01T10:00:00.000Z',
    updated_at: '2026-12-01T10:00:00.000Z',
    case_item: null,
    member: null,
    result_item: null,
  }));
}

describe('paginação de visitas no servidor', () => {
  beforeEach(() => {
    mocks.client = null;
  });

  it('força a listagem de visitas do entrevistador ao próprio vínculo', async () => {
    const { chamadas } = criarClienteFake(visitasFake(10), 10, 'entrevistador');

    const resultado = await listVisits({ interviewer_id: 'outro-entrevistador' });

    expect(Array.isArray(resultado)).toBe(true);
    expect(chamadas).toContainEqual({
      table: 'visits',
      method: 'eq',
      args: ['interviewer_id', 'interviewer-1'],
    });
    expect(chamadas).not.toContainEqual({
      table: 'visits',
      method: 'eq',
      args: ['interviewer_id', 'outro-entrevistador'],
    });
  });

  it('aplica range na primeira página e retorna o total exato', async () => {
    const { chamadas } = criarClienteFake(visitasFake(10), 25);

    const resultado = await listVisits({ page: 1, pageSize: 10 });

    expect(Array.isArray(resultado)).toBe(false);
    if (Array.isArray(resultado)) throw new Error('A consulta paginada deveria retornar metadados.');
    expect(resultado.items).toHaveLength(10);
    expect(resultado.total).toBe(25);
    expect(resultado.page).toBe(1);
    expect(resultado.pageSize).toBe(10);
    expect(chamadas).toContainEqual({ table: 'visits', method: 'range', args: [0, 9] });
    expect(chamadas).toContainEqual({
      table: 'visits',
      method: 'select',
      args: [expect.stringContaining('case_item:'), { count: 'exact', head: false }],
    });
    expect(chamadas).toContainEqual({ table: 'visits', method: 'eq', args: ['organization_id', 'org-1'] });
  });

  it('mantém o array completo e percorre todas as páginas na exportação', async () => {
    const linhas = visitasFake(1101);
    const { chamadas } = criarClienteFake(linhas, linhas.length);

    const resultado = await listVisits({});

    expect(Array.isArray(resultado)).toBe(true);
    if (!Array.isArray(resultado)) throw new Error('A chamada sem página deve manter o retorno legado.');
    expect(resultado).toHaveLength(1101);
    expect(chamadas.filter((chamada) => chamada.method === 'range').map((chamada) => chamada.args)).toEqual([
      [0, 499],
      [500, 999],
      [1000, 1499],
    ]);
  });

  it('combina status, entrevistador, período e organização antes de paginar', async () => {
    const { chamadas } = criarClienteFake(visitasFake(10), 10);

    const resultado = await listVisits({
      status: 'pendente',
      interviewer_id: 'interviewer-1',
      date_from: '2026-12-01',
      date_to: '2026-12-31',
      page: 1,
      pageSize: 10,
    });

    expect(Array.isArray(resultado)).toBe(false);
    expect(chamadas).toContainEqual({ table: 'visits', method: 'eq', args: ['status', 'pendente'] });
    expect(chamadas).toContainEqual({ table: 'visits', method: 'eq', args: ['interviewer_id', 'interviewer-1'] });
    expect(chamadas).toContainEqual({ table: 'visits', method: 'gte', args: ['scheduled_date', '2026-12-01'] });
    expect(chamadas).toContainEqual({ table: 'visits', method: 'lte', args: ['scheduled_date', '2026-12-31'] });
    expect(chamadas).toContainEqual({ table: 'visits', method: 'eq', args: ['organization_id', 'org-1'] });
    expect(chamadas).toContainEqual({ table: 'visits', method: 'range', args: [0, 9] });
  });
});
