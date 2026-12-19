import { beforeEach, describe, expect, it, vi } from 'vitest';

const { serviceAdmin } = vi.hoisted(() => ({
  serviceAdmin: { from: vi.fn(), auth: { admin: { listUsers: vi.fn(), createUser: vi.fn(), deleteUser: vi.fn() } } },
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
    rpc: vi.fn(async (name: string) => ({
      data: name === 'fn_is_super_admin'
        ? allowed
        : name === 'fn_master_update_organization' || name === 'fn_master_update_organization_status'
          ? ORGANIZATION_ID
          : null,
      error: null,
    })),
    from: vi.fn(),
  };
}

describe('escritas administrativas de organizações', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    serviceAdmin.auth.admin.listUsers.mockResolvedValue({ data: { users: [] }, error: null });
    serviceAdmin.auth.admin.deleteUser.mockResolvedValue({ data: {}, error: null });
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

  it('valida a credencial administrativa e a base-modelo antes de criar registros', async () => {
    const caller = makeCaller(true);
    let lookupCount = 0;

    serviceAdmin.from.mockImplementation(() => {
      const query: any = {};
      query.select = vi.fn(() => query);
      query.eq = vi.fn(() => query);
      query.maybeSingle = vi.fn(async () => {
        lookupCount += 1;
        return lookupCount === 1
          ? { data: null, error: null }
          : { data: null, error: new Error('template missing') };
      });
      return query;
    });

    await expect(
      createAuthorizedCadOrganization(
        {
          name: 'Município de Teste',
          slug: 'municipio-de-teste',
          state: 'PA',
          organization_type: 'public',
          plan_id: null,
          plan_name: 'Padrão',
          monthly_fee: 0,
          billing_cycle: 'monthly',
          due_day: 10,
          max_users: 10,
          contract_notes: null,
          admin_full_name: 'Administrador de Teste',
          admin_email: 'admin@example.test',
          admin_password: 'SenhaForte123',
        },
        caller as never,
      ),
    ).rejects.toThrow('organização-modelo ativa não foi encontrada');

    expect(serviceAdmin.auth.admin.listUsers).toHaveBeenCalledWith({ page: 1, perPage: 1 });
    expect(lookupCount).toBe(2);
    expect(caller.from).not.toHaveBeenCalled();
    expect(serviceAdmin.auth.admin.createUser).not.toHaveBeenCalled();
  });

  it('informa quando a chave administrativa está ausente antes de iniciar o cadastro', async () => {
    const caller = makeCaller(true);
    serviceAdmin.auth.admin.listUsers.mockRejectedValue(
      new Error('Missing Supabase environment variable(s): SUPABASE_SERVICE_ROLE_KEY'),
    );

    await expect(
      createAuthorizedCadOrganization(
        {
          name: 'Município de Teste',
          slug: 'municipio-de-teste',
          state: 'PA',
          organization_type: 'public',
          plan_id: null,
          plan_name: 'Padrão',
          monthly_fee: 0,
          billing_cycle: 'monthly',
          due_day: 10,
          max_users: 10,
          contract_notes: null,
          admin_full_name: 'Administrador de Teste',
          admin_email: 'admin@example.test',
          admin_password: 'SenhaForte123',
        },
        caller as never,
      ),
    ).rejects.toThrow('SUPABASE_SERVICE_ROLE_KEY');

    expect(serviceAdmin.from).not.toHaveBeenCalled();
    expect(caller.from).not.toHaveBeenCalled();
  });

});
