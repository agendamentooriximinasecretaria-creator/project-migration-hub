import { beforeEach, describe, expect, it, vi } from 'vitest';

const { serviceAdmin, state } = vi.hoisted(() => ({
  state: { reservation: null as any, users: new Map<string, any>(), organization: null as any },
  serviceAdmin: {
    from: vi.fn(),
    auth: { admin: { listUsers: vi.fn(), createUser: vi.fn(), deleteUser: vi.fn(), getUserById: vi.fn() } },
  },
}));

vi.mock('@/lib/cad-users-database', () => ({
  cadUsersClient: (client: unknown) => client,
}));
vi.mock('@/integrations/supabase/client.server', () => ({
  supabaseAdmin: serviceAdmin,
}));

import {
  createAuthorizedCadOrganization,
  updateAuthorizedCadOrganization,
  updateAuthorizedCadOrganizationStatus,
} from '@/lib/cad-organizations.server';

const ORGANIZATION_ID = '00000000-0000-4000-8000-000000000001';

function makeCaller(allowed: boolean) {
  return {
    auth: { getUser: vi.fn(async () => ({ data: { user: { id: 'super-admin-user' } }, error: null })) },
    rpc: vi.fn(async (name: string, args?: any) => {
      if (name === 'fn_is_super_admin') return { data: allowed, error: null };
      if (name === 'fn_master_update_organization' || name === 'fn_master_update_organization_status') return { data: ORGANIZATION_ID, error: null };
      if (name === 'fn_create_organization_bundle') {
        state.reservation = { ...state.reservation, state: 'completed', organization_id: ORGANIZATION_ID };
        state.organization = { id: ORGANIZATION_ID, name: args?.p_org_payload?.name ?? 'Prefeitura de Teste', slug: args?.p_org_payload?.slug ?? 'prefeitura-de-teste', status: 'active' };
        return { data: ORGANIZATION_ID, error: null };
      }
      if (name === 'fn_cancel_master_organization_request') {
        if (state.reservation?.state === 'completed') return { data: { status: 'completed', organization_id: state.reservation.organization_id }, error: null };
        if (state.reservation) state.reservation.state = 'cancelled';
        return { data: { status: 'cancelled' }, error: null };
      }
      return { data: null, error: null };
    }),
    from: vi.fn(),
  };
}

function configureMasterReservation() {
  state.reservation = null;
  state.users = new Map<string, any>();
  state.organization = null;
  serviceAdmin.from.mockImplementation((table: string) => {
    const query: any = { filters: {} };
    query.select = vi.fn(() => query);
    query.eq = vi.fn((key: string, value: unknown) => { query.filters[key] = value; return query; });
    query.maybeSingle = vi.fn(async () => {
      if (table === 'master_organization_requests') {
        const row = state.reservation;
        if (!row || row.actor_id !== query.filters.actor_id || row.idempotency_key !== query.filters.idempotency_key) return { data: null, error: null };
        return { data: row, error: null };
      }
      return { data: null, error: null };
    });
    query.insert = vi.fn((payload: any) => { state.reservation = { ...payload, organization_id: null }; return query; });
    query.update = vi.fn((payload: any) => { state.reservation = { ...state.reservation, ...payload }; return query; });
    query.single = vi.fn(async () => {
      if (table === 'master_organization_requests') return { data: state.reservation, error: null };
      if (table === 'organizations') return { data: state.organization, error: null };
      return { data: null, error: new Error('Unexpected table lookup') };
    });
    return query;
  });
  serviceAdmin.auth.admin.getUserById.mockImplementation(async (id: string) => {
    const user = state.users.get(id);
    return user ? { data: { user }, error: null } :
      { data: { user: null }, error: Object.assign(new Error('User not found'), { status: 404 }) };
  });
  serviceAdmin.auth.admin.createUser.mockImplementation(async (input: any) => {
    const user = { id: input.id, email: input.email };
    state.users.set(input.id, user);
    return { data: { user }, error: null };
  });
  serviceAdmin.auth.admin.deleteUser.mockImplementation(async (id: string) => {
    state.users.delete(id);
    return { data: {}, error: null };
  });
}

const organizationInput = (overrides: Record<string, unknown> = {}) => ({
  name: 'Prefeitura de Teste', slug: 'prefeitura-de-teste', state: 'PA', organization_type: 'public' as const,
  plan_id: null, plan_name: 'Padrão', monthly_fee: 0, billing_cycle: 'monthly' as const, due_day: 10,
  max_users: 10, contract_notes: null, prefeitura_cnpj: '12345678000190', seed_default_neighborhoods: true,
  idempotency_key: '11111111-1111-4111-8111-111111111111',
  admin_full_name: 'Administrador de Teste', admin_email: 'admin@example.test', admin_password: 'SenhaForte123456',
  ...overrides,
});

describe('escritas administrativas de organizações', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'server-only-test-secret');
    state.reservation = null;
    state.users = new Map();
    state.organization = null;
    serviceAdmin.auth.admin.listUsers.mockResolvedValue({ data: { users: [] }, error: null });
    serviceAdmin.auth.admin.deleteUser.mockResolvedValue({ data: {}, error: null });
    serviceAdmin.auth.admin.getUserById.mockReset();
    serviceAdmin.auth.admin.createUser.mockReset();
    serviceAdmin.from.mockReset();
  });

  it('bloqueia a escrita antes de acessar a credencial administrativa quando não é Super Admin', async () => {
    const caller = makeCaller(false);

    await expect(
      updateAuthorizedCadOrganizationStatus(ORGANIZATION_ID, 'suspended', caller as never),
    ).rejects.toThrow('somente o Super Administrador');

    expect(caller.rpc).toHaveBeenCalledWith('fn_is_super_admin');
    expect(serviceAdmin.from).not.toHaveBeenCalled();
  });

  it('altera o status por RPC protegida após validar o Super Admin', async () => {
    const caller = makeCaller(true);
    const query: any = {};
    query.select = vi.fn(() => query);
    query.eq = vi.fn(() => query);
    query.single = vi.fn(async () => ({ data: { id: ORGANIZATION_ID, status: 'suspended' }, error: null }));
    serviceAdmin.from.mockReturnValue(query);

    const result = await updateAuthorizedCadOrganizationStatus(
      ORGANIZATION_ID,
      'suspended',
      caller as never,
    );

    expect(result.status).toBe('suspended');
    expect(caller.rpc).toHaveBeenCalledWith('fn_is_super_admin');
    expect(caller.rpc).toHaveBeenCalledWith('fn_master_update_organization_status', {
      p_id: ORGANIZATION_ID,
      p_status: 'suspended',
    });
    expect(serviceAdmin.from).toHaveBeenCalledWith('organizations');
  });

  it('atualiza dados institucionais e comerciais por RPC exclusiva do Master', async () => {
    const caller = makeCaller(true);
    const query: any = {};
    query.select = vi.fn(() => query);
    query.eq = vi.fn(() => query);
    query.single = vi.fn(async () => ({
      data: {
        id: ORGANIZATION_ID,
        name: 'Prefeitura de Teste',
        plan_name: 'Padrão 20',
        monthly_fee: 850,
        billing_cycle: 'monthly',
        due_day: 10,
        max_users: 20,
        contract_notes: null,
      },
      error: null,
    }));
    serviceAdmin.from.mockReturnValue(query);

    const result = await updateAuthorizedCadOrganization(
      {
        id: ORGANIZATION_ID,
        name: 'Prefeitura de Teste',
        acronym: null,
        city: 'Oriximiná',
        state: 'PA',
        organization_type: 'public',
        plan_id: null,
        plan_name: 'Padrão 20',
        monthly_fee: 850,
        billing_cycle: 'monthly',
        due_day: 10,
        max_users: 20,
        contract_notes: null,
      },
      caller as never,
    );

    expect(result.name).toBe('Prefeitura de Teste');
    expect(caller.rpc).toHaveBeenCalledWith('fn_master_update_organization', expect.objectContaining({
      p_id: ORGANIZATION_ID,
      p_organization_type: 'public',
      p_plan_id: null,
      p_plan_name: 'Padrão 20',
      p_monthly_fee: 850,
      p_max_users: 20,
    }));
    expect(serviceAdmin.from).toHaveBeenCalledWith('organizations');
  });

  it('cria a prefeitura pelo bundle transacional e reutiliza a mesma chave no retry', async () => {
    const caller = makeCaller(true);
    configureMasterReservation();
    const first = await createAuthorizedCadOrganization(organizationInput(), caller as never);
    expect(first.organization.id).toBe(ORGANIZATION_ID);
    expect(first.admin.role).toBe('admin');
    expect(serviceAdmin.auth.admin.createUser).toHaveBeenCalledOnce();
    const bundleCall = caller.rpc.mock.calls.find((call: any[]) => call[0] === 'fn_create_organization_bundle');
    expect(bundleCall?.[1]).toMatchObject({
      p_org_payload: { prefeitura_cnpj: '12345678000190', name: 'Prefeitura de Teste' },
      p_admin_payload: { full_name: 'Administrador de Teste', email: 'admin@example.test' },
      p_idempotency_key: '11111111-1111-4111-8111-111111111111',
    });
    expect(JSON.stringify(state.reservation)).not.toContain('SenhaForte123456');
    const second = await createAuthorizedCadOrganization(organizationInput(), caller as never);
    expect(second.organization.id).toBe(ORGANIZATION_ID);
    expect(serviceAdmin.auth.admin.createUser).toHaveBeenCalledOnce();
    expect(caller.rpc.mock.calls.filter((call: any[]) => call[0] === 'fn_create_organization_bundle')).toHaveLength(1);
  });

  it('recusa reutilizar a mesma chave com dados diferentes', async () => {
    const caller = makeCaller(true);
    configureMasterReservation();
    await createAuthorizedCadOrganization(organizationInput(), caller as never);
    await expect(createAuthorizedCadOrganization(
      organizationInput({ name: 'Outra Prefeitura', slug: 'outra-prefeitura' }),
      caller as never,
    )).rejects.toThrow('dados diferentes');
    expect(serviceAdmin.auth.admin.createUser).toHaveBeenCalledOnce();
  });

  it('cancela a reserva e remove o Auth user quando o bundle SQL falha', async () => {
    const caller = makeCaller(true);
    configureMasterReservation();
    caller.rpc.mockImplementation(async (name: string): Promise<any> => {
      if (name === 'fn_is_super_admin') return { data: true, error: null };
      if (name === 'fn_create_organization_bundle') return { data: null, error: new Error('slug duplicado') };
      if (name === 'fn_cancel_master_organization_request') {
        if (state.reservation) state.reservation.state = 'cancelled';
        return { data: { status: 'cancelled' }, error: null };
      }
      return { data: null, error: null };
    });
    await expect(createAuthorizedCadOrganization(organizationInput(), caller as never)).rejects.toThrow();
    expect(state.reservation.state).toBe('cancelled');
    expect(state.users.size).toBe(0);
    expect(serviceAdmin.auth.admin.deleteUser).toHaveBeenCalledOnce();
  });

  it('bloqueia a criação antes do Auth Admin quando não é Super Admin', async () => {
    const caller = makeCaller(false);
    await expect(createAuthorizedCadOrganization(organizationInput(), caller as never)).rejects.toThrow('somente o Super Administrador');
    expect(serviceAdmin.auth.admin.listUsers).not.toHaveBeenCalled();
    expect(serviceAdmin.from).not.toHaveBeenCalled();
  });

});


describe('catálogo padrão de planos do Master', () => {
  const defaultNames = [
    'Básico Municipal (Pequeno Porte)',
    'Intermediário Municipal (Médio Porte)',
    'Avançado Municipal (Grande Porte)',
    'Institucional / Cortesia / Piloto',
    'Padrão Corporativo',
  ];

  function configurarCatalogo(existingNames: string[] = []) {
    const inserted: Record<string, unknown>[] = [];
    const query: any = {};
    query.select = vi.fn(() => query);
    query.in = vi.fn(async () => ({
      data: existingNames.map((name, index) => ({
        organization_type: index === 4 ? 'private' : 'public',
        name,
      })),
      error: null,
    }));
    query.insert = vi.fn((payload: Record<string, unknown>) => {
      inserted.push(payload);
      const insertQuery: any = {};
      insertQuery.select = vi.fn(() => insertQuery);
      insertQuery.single = vi.fn(async () => ({
        data: { organization_type: payload['organization_type'], name: payload['name'] },
        error: null,
      }));
      return insertQuery;
    });
    serviceAdmin.from.mockReturnValue(query);
    return { inserted };
  }

  it('bloqueia a carga antes de consultar o catálogo quando não é Super Admin', async () => {
    const caller = makeCaller(false);
    const { seedDefaultCadOrganizationPlans } = await import('@/lib/cad-organization-plans.server');
    await expect(seedDefaultCadOrganizationPlans(caller as never)).rejects.toThrow('somente o Super Administrador');
    expect(caller.rpc).toHaveBeenCalledWith('fn_is_super_admin');
    expect(serviceAdmin.from).not.toHaveBeenCalled();
  });

  it('insere os cinco modelos públicos e privados', async () => {
    const caller = makeCaller(true);
    const { inserted } = configurarCatalogo();
    const { seedDefaultCadOrganizationPlans } = await import('@/lib/cad-organization-plans.server');
    const result = await seedDefaultCadOrganizationPlans(caller as never);

    expect(result.createdCount).toBe(5);
    expect(result.skippedCount).toBe(0);
    expect(inserted).toHaveLength(5);
    expect(inserted[0]).toMatchObject({
      name: defaultNames[0],
      organization_type: 'public',
      monthly_fee: 1490,
      billing_cycle: 'monthly',
      max_users: 10,
    });
    expect(inserted[3]).toMatchObject({
      name: defaultNames[3],
      organization_type: 'public',
      monthly_fee: 0,
      billing_cycle: 'exempt',
      due_day: 1,
      max_users: 15,
    });
    expect(inserted[4]).toMatchObject({
      name: 'Padrão Corporativo',
      organization_type: 'private',
      monthly_fee: 1990,
      max_users: 15,
    });
  });

  it('não duplica nem altera modelos que já existem', async () => {
    const caller = makeCaller(true);
    const { inserted } = configurarCatalogo(defaultNames);
    const { seedDefaultCadOrganizationPlans } = await import('@/lib/cad-organization-plans.server');
    const result = await seedDefaultCadOrganizationPlans(caller as never);

    expect(result.createdCount).toBe(0);
    expect(result.skippedCount).toBe(5);
    expect(inserted).toHaveLength(0);
  });
});
