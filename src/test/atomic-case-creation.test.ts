import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CaseFormValues } from '@/cad/lib/types';

const { rpcMock, fromMock, outbox } = vi.hoisted(() => ({
  rpcMock: vi.fn(),
  fromMock: vi.fn(),
  outbox: { rows: [] as any[] },
}));

vi.mock('@/cad/lib/supabase', () => ({
  exigirSupabase: () => ({ rpc: rpcMock, from: fromMock }),
  modoDemo: false,
}));
vi.mock('@/cad/demo/localDb', () => ({
  demoCreateCase: vi.fn(),
  demoCreateAppointment: vi.fn(),
}));
vi.mock('@/cad/lib/cad-offline-queue-storage', () => ({
  saveCadOfflineQueueOperation: vi.fn(async (_scope: any, id: string, payload: any) => {
    outbox.rows = [...outbox.rows.filter((row) => row.id !== id), { id, payload: structuredClone(payload) }];
  }),
  loadCadOfflineQueueOperations: vi.fn(async () => outbox.rows.map((row) => structuredClone(row.payload))),
  deleteCadOfflineQueueOperations: vi.fn(async (_scope: any, ids: string[]) => {
    outbox.rows = outbox.rows.filter((row) => !ids.includes(row.id));
  }),
  clearCadOfflineQueueScope: vi.fn(async () => { outbox.rows = []; }),
}));

import * as api from '@/cad/features/api';
import { casoPendente, definirContextoOffline, executarOffline, lerFila, sincronizarFila } from '@/cad/features/offline';
import { idempotencyKeyFromOperationId } from '@/cad/lib/idempotency';

const CASE_ID = '8c4f04c0-6bb3-47c4-9c19-68a28a2b0041';
const APPOINTMENT_ID = '41c3c7f4-63f5-4ef0-9717-cb53d52a0042';
const CITIZEN_ID = 'ac41a37f-5030-407e-9166-8191116d0034';
const ORG_ID = '320ca0f9-4c88-49b7-9a69-450f58a0d702';
const CASE: CaseFormValues = {
  citizen_id: CITIZEN_ID, case_type: 'inclusao', reference_year_id: '0fdc4950-4480-4d4e-bac8-5e809ae80010',
  full_name: 'Cidadão de teste', cpf: '', nis: '', birth_date: '', mobile: '', phone: '',
  street_type: '', street: '', number: '', complement: '', neighborhood: '',
  appointment_date: '2026-12-22', appointment_time: '08:00', situation: '',
  visit_status: 'agendado', observation: '', result: '', result_detail: '', assigned_to: '', reception_id: '',
};
const CASE_RECORD = {
  id: CASE_ID, organization_id: ORG_ID, protocol: 'INC-2026-000001', citizen_id: CITIZEN_ID,
  case_type: 'inclusao', reference_year_id: CASE.reference_year_id, appointment_date: CASE.appointment_date,
  appointment_time: CASE.appointment_time, situation: null, visit_status: 'agendado', observation: null,
  result: null, result_detail: null, assigned_to: null, reception_id: null, origin: 'app', legacy_id: null,
  created_at: '2026-12-21T10:00:00Z', updated_at: '2026-12-21T10:00:00Z',
  deleted_at: null, deleted_by: null, deleted_reason: null,
};

function queryBuilder(table: string) {
  const response = table === 'service_cases' ? { data: CASE_RECORD, error: null } : table === 'appointments' ? { data: { id: APPOINTMENT_ID, organization_id: ORG_ID, case_id: CASE_ID, scheduled_date: CASE.appointment_date, scheduled_time: CASE.appointment_time, assigned_to: null, status: 'agendado', notes: null, created_by: null, created_at: '2026-12-21T10:00:00Z', updated_at: '2026-12-21T10:00:00Z' }, error: null } : { data: [], error: null };
  const builder: Record<string, unknown> = {};
  for (const method of ['select', 'update', 'insert', 'eq', 'in', 'neq', 'is', 'order']) builder[method] = vi.fn(() => builder);
  builder['single'] = vi.fn(async () => response);
  builder['maybeSingle'] = vi.fn(async () => ({
    data: table === 'citizens' ? { id: CITIZEN_ID } : null,
    error: null,
  }));
  builder['then'] = (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
    Promise.resolve(response).then(resolve, reject);
  return builder;
}
function sampleInput(): CaseFormValues { return { ...CASE }; }

beforeEach(() => {
  rpcMock.mockReset();
  fromMock.mockReset();
  outbox.rows = [];
  fromMock.mockImplementation((table: string) => queryBuilder(table));
  rpcMock.mockImplementation(async (name: string) => {
    if (name === 'fn_current_org') return { data: ORG_ID, error: null };
    if (name === 'fn_can_manage') return { data: true, error: null };
    if (name === 'fn_create_service_case_bundle') return { data: CASE_ID, error: null };
    if (name === 'fn_create_appointment_bundle') return { data: APPOINTMENT_ID, error: null };
    return { data: null, error: { message: `RPC inesperado: ${name}` } };
  });
  localStorage.clear();
  definirContextoOffline('usuario-teste', ORG_ID);
  vi.stubGlobal('navigator', { onLine: true });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  definirContextoOffline(null, null);
});

describe('criação transacional de atendimento', () => {
  it('chama o bundle transacional e retorna o caso criado', async () => {
    const created = await api.createCase(sampleInput(), CASE_ID);
    expect(created.id).toBe(CASE_ID);
    expect(rpcMock).toHaveBeenCalledWith('fn_create_service_case_bundle', expect.objectContaining({
      p_request_id: CASE_ID, p_case_type: 'inclusao', p_citizen_id: CITIZEN_ID,
      p_reference_year_id: CASE.reference_year_id, p_appointment_date: CASE.appointment_date,
      p_appointment_time: CASE.appointment_time, p_visit_status: 'agendado',
    }));
    expect(fromMock).not.toHaveBeenCalledWith('appointments');
    expect(fromMock).not.toHaveBeenCalledWith('visits');
  });

  it('envia resultado imediato para a RPC e preserva os parâmetros de entrada', async () => {
    const values = {
      ...sampleInput(),
      result: 'Atendimento realizado',
      result_detail: 'Atendimento concluído no primeiro registro.',
    };

    await api.createCase(values, CASE_ID);

    expect(rpcMock).toHaveBeenCalledWith('fn_create_service_case_bundle', expect.objectContaining({
      p_request_id: CASE_ID,
      p_visit_status: 'agendado',
      p_result: 'Atendimento realizado',
      p_result_detail: 'Atendimento concluído no primeiro registro.',
    }));
  });

  it('usa o bundle atômico para criar agendamento e visita', async () => {
    const appointment = await api.createAppointment({
      case_id: CASE_ID,
      scheduled_date: CASE.appointment_date,
      scheduled_time: CASE.appointment_time,
    }, APPOINTMENT_ID);

    expect(appointment.id).toBe(APPOINTMENT_ID);
    expect(rpcMock).toHaveBeenCalledWith('fn_create_appointment_bundle', expect.objectContaining({
      p_request_id: APPOINTMENT_ID,
      p_case_id: CASE_ID,
      p_scheduled_date: CASE.appointment_date,
      p_scheduled_time: CASE.appointment_time,
    }));
    expect(fromMock).toHaveBeenCalledWith('appointments');
    expect(fromMock).not.toHaveBeenCalledWith('visits');
  });

  it('propaga a rejeição do banco quando o cidadão pertence a outro município', async () => {
    rpcMock.mockImplementation(async (name: string) => {
      if (name === 'fn_current_org') return { data: ORG_ID, error: null };
      if (name === 'fn_create_service_case_bundle') return { data: null, error: { message: 'Cidadão não encontrado na organização ativa.' } };
      return { data: null, error: null };
    });
    await expect(api.createCase(sampleInput(), CASE_ID)).rejects.toThrow('Cidadão não encontrado na organização ativa.');
  });

  it('propaga a rejeição do banco quando a organização está suspensa', async () => {
    rpcMock.mockImplementation(async (name: string) => {
      if (name === 'fn_current_org') return { data: ORG_ID, error: null };
      if (name === 'fn_create_service_case_bundle') return { data: null, error: { message: 'Acesso de escrita não autorizado ou organização suspensa.' } };
      return { data: null, error: null };
    });
    await expect(api.createCase(sampleInput(), CASE_ID)).rejects.toThrow('organização suspensa');
  });

  it('preserva a chave na fila offline e a reutiliza ao sincronizar', async () => {
    vi.stubGlobal('navigator', { onLine: false });
    const requestId = '7b2d4a73-10f4-4674-87f6-b346ccdd0053';
    const pending = await executarOffline('createCase', { values: sampleInput(), requestId },
      () => api.createCase(sampleInput(), requestId), () => casoPendente(sampleInput(), requestId));
    expect(pending.id).toBe(`pendente-${requestId}`);
    expect(lerFila()).toHaveLength(1);
    expect(lerFila()[0]?.payload).toEqual({ values: sampleInput(), requestId });

    vi.stubGlobal('navigator', { onLine: true });
    const result = await sincronizarFila();
    expect(result).toEqual({ ok: 1, erros: 0 });
    expect(rpcMock).toHaveBeenCalledWith('fn_create_service_case_bundle', expect.objectContaining({ p_request_id: requestId }));
    expect(lerFila()).toHaveLength(0);
  });

  it('deriva uma chave UUID determinística para itens antigos da fila', () => {
    const first = idempotencyKeyFromOperationId('op-legacy-123');
    expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    expect(idempotencyKeyFromOperationId('op-legacy-123')).toBe(first);
  });
});
