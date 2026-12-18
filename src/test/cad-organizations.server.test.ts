import { beforeEach, describe, expect, it, vi } from 'vitest';

const { serviceAdmin } = vi.hoisted(() => ({
  serviceAdmin: { from: vi.fn() },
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

  it('cria a linha inicial do município pela credencial de servidor e mantém a validação Super Admin', async () => {
    const caller = makeCaller(true);
    let lookupCount = 0;
    const insertedOrganization = {
      id: ORGANIZATION_ID,
      name: 'Município de Teste',
      slug: 'municipio-de-teste',
      status: 'active',
    };

    const insertQuery: any = {};
    insertQuery.insert = vi.fn(() => insertQuery);
    insertQuery.select = vi.fn(() => insertQuery);
    insertQuery.single = vi.fn(async () => ({ data: insertedOrganization, error: null }));
    caller.from.mockReturnValue(insertQuery);

    serviceAdmin.from.mockImplementation(() => {
      const query: any = {};
      query.select = vi.fn(() => query);
      query.eq = vi.fn(() => query);
      query.delete = vi.fn(() => query);
      query.maybeSingle = vi.fn(async () => {
        lookupCount += 1;
        return lookupCount === 1
          ? { data: null, error: null }
          : { data: null, error: new Error('template missing') };
      });
      query.then = (resolve: (value: { error: null }) => unknown) =>
        Promise.resolve({ error: null }).then(resolve);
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
    ).rejects.toThrow('Não foi possível concluir o cadastro');

    expect(caller.rpc).toHaveBeenCalledWith('fn_is_super_admin');
    expect(caller.from).toHaveBeenCalledWith('organizations');
    expect(insertQuery.insert).toHaveBeenCalledWith({
      name: 'Município de Teste',
      slug: 'municipio-de-teste',
      acronym: null,
      city: null,
      state: 'PA',
      status: 'active',
    });
    expect(serviceAdmin.from).toHaveBeenCalledWith('organizations');
    expect(lookupCount).toBe(2);
  });
});
