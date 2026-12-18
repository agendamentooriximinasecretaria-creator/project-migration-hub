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

function makeUpdateQuery(data: Record<string, unknown>) {
  const query: any = {};
  query.update = vi.fn(() => query);
  query.eq = vi.fn(() => query);
  query.select = vi.fn(() => query);
  query.single = vi.fn(async () => ({ data, error: null }));
  return query;
}

function makeCaller(allowed: boolean) {
  return {
    rpc: vi.fn(async (name: string) => ({
      data: name === 'fn_is_super_admin' && allowed,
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

  it('altera o status usando a credencial de servidor após validar o Super Admin', async () => {
    const caller = makeCaller(true);
    const query = makeUpdateQuery({ id: ORGANIZATION_ID, status: 'suspended' });
    caller.from.mockReturnValue(query);

    const result = await updateAuthorizedCadOrganizationStatus(
      ORGANIZATION_ID,
      'suspended',
      caller as never,
    );

    expect(result.status).toBe('suspended');
    expect(caller.rpc).toHaveBeenCalledWith('fn_is_super_admin');
    expect(caller.from).toHaveBeenCalledWith('organizations');
    expect(serviceAdmin.from).not.toHaveBeenCalled();
    expect(query.update).toHaveBeenCalledWith({ status: 'suspended' });
  });

  it('edita os dados institucionais usando a credencial de servidor', async () => {
    const caller = makeCaller(true);
    const query = makeUpdateQuery({ id: ORGANIZATION_ID, name: 'Prefeitura de Teste' });
    caller.from.mockReturnValue(query);

    const result = await updateAuthorizedCadOrganization(
      {
        id: ORGANIZATION_ID,
        name: 'Prefeitura de Teste',
        acronym: null,
        city: 'Oriximiná',
        state: 'PA',
      },
      caller as never,
    );

    expect(result.name).toBe('Prefeitura de Teste');
    expect(caller.from).toHaveBeenCalledWith('organizations');
    expect(serviceAdmin.from).not.toHaveBeenCalled();
    expect(query.update).toHaveBeenCalledWith({
      name: 'Prefeitura de Teste',
      acronym: null,
      city: 'Oriximiná',
      state: 'PA',
    });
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
