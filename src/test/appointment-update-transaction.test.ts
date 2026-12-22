import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { rpcMock, fromMock, getUserMock } = vi.hoisted(() => ({
  rpcMock: vi.fn(),
  fromMock: vi.fn(),
  getUserMock: vi.fn(),
}));

vi.mock('@/cad/lib/supabase', () => ({
  exigirSupabase: () => ({
    rpc: rpcMock,
    from: fromMock,
    auth: { getUser: getUserMock },
  }),
  modoDemo: false,
}));

vi.mock('@/cad/demo/localDb', () => ({
  demoUpdateAppointment: vi.fn(),
}));

import { updateAppointment } from '@/cad/features/api';

const ORG_ID = 'c5b55d77-31d2-4b64-9187-4b5a20bba303';
const USER_ID = '7a71f07c-2c89-4f2b-827c-6322c9d55993';
const TEAM_MEMBER_ID = '25b6849d-efc1-4d4a-b255-53ebcae67a40';
const APPOINTMENT_ID = 'ff6efacb-16fa-4e9c-9003-2118117ce75a';

function queryBuilder(table: string) {
  const response = table === 'profiles'
    ? { data: { user_roles: [{ role: 'entrevistador' }] }, error: null }
    : { data: { id: TEAM_MEMBER_ID }, error: null };
  const builder: Record<string, unknown> = {};
  for (const method of ['select', 'eq']) builder[method] = vi.fn(() => builder);
  builder['maybeSingle'] = vi.fn(async () => response);
  return builder;
}

beforeEach(() => {
  rpcMock.mockReset();
  fromMock.mockReset();
  getUserMock.mockReset().mockResolvedValue({ data: { user: { id: USER_ID } }, error: null });
  fromMock.mockImplementation((table: string) => queryBuilder(table));
  rpcMock.mockImplementation(async (name: string) => {
    if (name === 'fn_current_org') return { data: ORG_ID, error: null };
    if (name === 'fn_can_manage') return { data: true, error: null };
    if (name === 'fn_update_appointment_bundle') return { data: { appointment_id: APPOINTMENT_ID }, error: null };
    return { data: null, error: { message: `RPC inesperado: ${name}` } };
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('edição transacional de agendamentos', () => {
  it('envia os campos editados para uma única RPC e representa a limpeza do responsável/notas', async () => {
    await updateAppointment(APPOINTMENT_ID, {
      scheduled_date: '2026-12-29',
      scheduled_time: '14:30',
      assigned_to: null,
      status: 'reagendado',
      notes: null,
    });

    expect(rpcMock).toHaveBeenCalledWith('fn_update_appointment_bundle', {
      p_appointment_id: APPOINTMENT_ID,
      p_scheduled_date: '2026-12-29',
      p_scheduled_time: '14:30',
      p_assigned_to: null,
      p_clear_assigned_to: true,
      p_status: 'reagendado',
      p_notes: '',
    });
    expect(fromMock).not.toHaveBeenCalled();
  });

  it('preserva campos não enviados e não usa REST para atualizar tabelas separadamente', async () => {
    await updateAppointment(APPOINTMENT_ID, { scheduled_time: '09:15' });

    expect(rpcMock).toHaveBeenCalledWith('fn_update_appointment_bundle', {
      p_appointment_id: APPOINTMENT_ID,
      p_scheduled_date: null,
      p_scheduled_time: '09:15',
      p_assigned_to: null,
      p_clear_assigned_to: false,
      p_status: null,
      p_notes: null,
    });
    expect(fromMock).not.toHaveBeenCalled();
  });

  it('bloqueia entrevistador antes da RPC quando tenta redistribuir ou remover o responsável', async () => {
    rpcMock.mockImplementation(async (name: string) => {
      if (name === 'fn_current_org') return { data: ORG_ID, error: null };
      if (name === 'fn_can_manage') return { data: false, error: null };
      return { data: null, error: { message: `RPC inesperado: ${name}` } };
    });

    await expect(updateAppointment(APPOINTMENT_ID, { assigned_to: TEAM_MEMBER_ID }))
      .rejects.toThrow('Entrevistadores não podem redistribuir visitas. Solicite à gestão.');
    await expect(updateAppointment(APPOINTMENT_ID, { assigned_to: null }))
      .rejects.toThrow('Entrevistadores não podem redistribuir visitas. Solicite à gestão.');

    expect(rpcMock).not.toHaveBeenCalledWith('fn_update_appointment_bundle', expect.anything());
    expect(fromMock).toHaveBeenCalledWith('profiles');
    expect(fromMock).toHaveBeenCalledWith('team_members');
  });

  it('permite ao entrevistador editar os demais campos para passar pela validação atômica do banco', async () => {
    rpcMock.mockImplementation(async (name: string) => {
      if (name === 'fn_current_org') return { data: ORG_ID, error: null };
      if (name === 'fn_can_manage') return { data: false, error: null };
      if (name === 'fn_update_appointment_bundle') return { data: { appointment_id: APPOINTMENT_ID }, error: null };
      return { data: null, error: null };
    });

    await updateAppointment(APPOINTMENT_ID, { scheduled_date: '2026-12-30', notes: 'Visita confirmada' });

    expect(rpcMock).toHaveBeenCalledWith('fn_update_appointment_bundle', expect.objectContaining({
      p_appointment_id: APPOINTMENT_ID,
      p_scheduled_date: '2026-12-30',
      p_assigned_to: null,
      p_clear_assigned_to: false,
      p_notes: 'Visita confirmada',
    }));
  });

  it('propaga a mensagem de erro da RPC', async () => {
    rpcMock.mockImplementation(async (name: string) => {
      if (name === 'fn_current_org') return { data: ORG_ID, error: null };
      if (name === 'fn_can_manage') return { data: true, error: null };
      if (name === 'fn_update_appointment_bundle') return { data: null, error: { message: 'Agendamento não encontrado nesta organização.' } };
      return { data: null, error: null };
    });

    await expect(updateAppointment(APPOINTMENT_ID, { status: 'cancelado' }))
      .rejects.toThrow('Agendamento não encontrado nesta organização.');
  });
});
