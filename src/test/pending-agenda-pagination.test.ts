import { beforeEach, describe, expect, it, vi } from 'vitest';

type Chamada = { tabela: string; metodo: string; argumentos: unknown[] };

const mocks = vi.hoisted(() => ({
  client: null as unknown,
}));

vi.mock('@/cad/lib/supabase', () => ({
  modoDemo: false,
  exigirSupabase: () => mocks.client,
}));

vi.mock('@/cad/demo/localDb', () => ({
  demoListPending: vi.fn(async () => []),
  demoListAppointments: vi.fn(async () => []),
}));

import { listAppointments, listPending } from '@/cad/features/api';

function criarClienteFake(dados: { cases?: unknown[]; appointments?: unknown[] }) {
  const chamadas: Chamada[] = [];
  const client = {
    rpc: vi.fn(async () => ({ data: 'org-1', error: null })),
    from: vi.fn((tabela: string) => {
      let inicio = 0;
      let fim = 499;
      const query: Record<string, any> = {};
      const encadear = (metodo: string) => (...argumentos: unknown[]) => {
        chamadas.push({ tabela, metodo, argumentos });
        return query;
      };
      query['select'] = encadear('select');
      query['eq'] = encadear('eq');
      query['is'] = encadear('is');
      query['in'] = encadear('in');
      query['or'] = encadear('or');
      query['order'] = encadear('order');
      query['range'] = (...argumentos: unknown[]) => {
        chamadas.push({ tabela, metodo: 'range', argumentos });
        inicio = Number(argumentos[0] ?? 0);
        fim = Number(argumentos[1] ?? 499);
        return query;
      };
      query['then'] = (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) => {
        const fonte = tabela === 'service_cases'
          ? dados.cases ?? []
          : tabela === 'appointments'
            ? dados.appointments ?? []
            : [];
        const resposta = {
          data: fonte.slice(inicio, fim + 1),
          error: null,
          count: fonte.length,
        };
        return Promise.resolve(resposta).then(resolve, reject);
      };
      return query;
    }),
  };
  mocks.client = client;
  return { chamadas, client };
}

function casosFake(quantidade: number) {
  return Array.from({ length: quantidade }, (_, indice) => ({
    id: 'case-' + (indice + 1),
    citizen_id: 'citizen-' + (indice + 1),
    visit_status: 'pendente',
    appointment_date: null,
  }));
}

function agendamentosFake(quantidade: number) {
  return Array.from({ length: quantidade }, (_, indice) => ({
    id: 'appointment-' + (indice + 1),
    case_id: 'case-' + (indice + 1),
    scheduled_date: indice % 3 === 0 ? null : '2026-12-22',
    scheduled_time: null,
    status: 'agendado',
    assigned_to: null,
    case_item: {
      id: 'case-' + (indice + 1),
      citizen_id: 'citizen-' + (indice + 1),
      visit_status: 'pendente',
      protocol: 'P-' + (indice + 1),
      case_type: 'inclusao',
      citizen: { id: 'citizen-' + (indice + 1), full_name: 'Cidadão de teste', cpf: null, mobile: null, phone: null },
    },
    member: null,
  }));
}

describe('paginação de pendências e agenda', () => {
  beforeEach(() => {
    mocks.client = null;
  });

  it('carrega todos os casos abertos em páginas e mantém o escopo da organização', async () => {
    const { chamadas } = criarClienteFake({ cases: casosFake(501) });

    const resultado = await listPending();

    expect(resultado).toHaveLength(501);
    expect(chamadas.filter((c) => c.tabela === 'service_cases' && c.metodo === 'range').map((c) => c.argumentos)).toEqual([
      [0, 499],
      [500, 999],
    ]);
    expect(chamadas).toContainEqual({
      tabela: 'service_cases',
      metodo: 'eq',
      argumentos: ['organization_id', 'org-1'],
    });
    expect(chamadas).toContainEqual({
      tabela: 'service_cases',
      metodo: 'in',
      argumentos: ['visit_status', ['agendado', 'pendente', 'reagendado', 'nao_realizado']],
    });
    expect(chamadas.some((c) => c.tabela === 'service_cases' && c.metodo === 'or')).toBe(false);
  });

  it('lista mais de mil agendamentos e preserva os registros sem data', async () => {
    const { chamadas } = criarClienteFake({ appointments: agendamentosFake(1001) });

    const resultado = await listAppointments();

    expect(resultado).toHaveLength(1001);
    expect(resultado.filter((a) => !a.scheduled_date)).toHaveLength(334);
    expect(chamadas.filter((c) => c.tabela === 'appointments' && c.metodo === 'range').map((c) => c.argumentos)).toEqual([
      [0, 499],
      [500, 999],
      [1000, 1499],
    ]);
  });

  it('trata a opção de agenda sem responsável como assigned_to nulo', async () => {
    const { chamadas } = criarClienteFake({ appointments: agendamentosFake(1) });

    await listAppointments({ interviewer_id: 'abertos' });

    expect(chamadas).toContainEqual({
      tabela: 'appointments',
      metodo: 'is',
      argumentos: ['assigned_to', null],
    });
  });
});
