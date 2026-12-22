import { beforeEach, describe, expect, it, vi } from 'vitest';

const { state, serviceAdmin } = vi.hoisted(() => ({
  state: {
    profiles: [] as Array<{
      id: string;
      organization_id: string;
      full_name: string;
      email: string;
      phone: string | null;
      active: boolean;
      created_at: string;
    }>,
    roles: [] as Array<{ id: string; user_id: string; role: string }>,
    updates: [] as Array<{ id: string; values: Record<string, unknown> }>,
    queries: [] as Array<{ table: string; filters: Record<string, unknown> }>,
  },
  serviceAdmin: {
    from: vi.fn(),
    auth: {
      admin: {
        listUsers: vi.fn(),
        updateUserById: vi.fn(),
      },
    },
  },
}));

vi.mock('@/lib/cad-users-database', () => ({
  cadUsersClient: (client: unknown) => client,
}));

vi.mock('@/integrations/supabase/client.server', () => ({
  supabaseAdmin: serviceAdmin,
}));

import {
  listAuthorizedCadOrganizationAdmins,
  updateAuthorizedCadOrganizationAdmin,
} from '@/lib/cad-organizations.server';
import {
  cadOrganizationAdminUpdateSchema,
  cadOrganizationAdminsListSchema,
} from '@/lib/cad-organization-schema';

const ORGANIZATION_ID = '00000000-0000-4000-8000-000000000001';
const OTHER_ORGANIZATION_ID = '00000000-0000-4000-8000-000000000002';
const ADMIN_ID = '10000000-0000-4000-8000-000000000001';
const OTHER_ADMIN_ID = '10000000-0000-4000-8000-000000000002';
const STAFF_ID = '10000000-0000-4000-8000-000000000003';

function makeCaller(allowed: boolean) {
  return {
    rpc: vi.fn(async (name: string) => (
      name === 'fn_is_super_admin'
        ? { data: allowed, error: null }
        : { data: null, error: null }
    )),
  };
}

function makeAdminQuery(table: string) {
  const filters: Record<string, unknown> = {};
  let updateValues: Record<string, unknown> | null = null;
  state.queries.push({ table, filters });

  const query: Record<string, unknown> = {};
  query['select'] = vi.fn(() => query);
  query['eq'] = vi.fn((column: string, value: unknown) => {
    filters[column] = value;
    return query;
  });
  query['in'] = vi.fn((column: string, value: unknown[]) => {
    filters[column] = value;
    return query;
  });
  query['order'] = vi.fn(() => query);
  query['update'] = vi.fn((values: Record<string, unknown>) => {
    updateValues = values;
    return query;
  });
  query['maybeSingle'] = vi.fn(async () => {
    if (table === 'profiles' && updateValues) {
      const profile = state.profiles.find((row) =>
        row.id === filters['id'] && row.organization_id === filters['organization_id'],
      );
      if (!profile) return { data: null, error: null };
      Object.assign(profile, updateValues);
      state.updates.push({ id: profile.id, values: updateValues });
      return { data: { id: profile.id }, error: null };
    }

    if (table === 'profiles') {
      const profile = state.profiles.find((row) =>
        row.id === filters['id'] && row.organization_id === filters['organization_id'],
      );
      return { data: profile ?? null, error: null };
    }

    if (table === 'user_roles') {
      const role = state.roles.find((row) =>
        row.user_id === filters['user_id'] && row.role === filters['role'],
      );
      return { data: role ? { id: role.id } : null, error: null };
    }

    return { data: null, error: null };
  });
  query['then'] = (resolve: (value: unknown) => unknown, reject: (reason?: unknown) => unknown) => {
    let data: unknown[] = [];
    if (table === 'user_roles') {
      data = state.roles
        .filter((row) => filters['role'] === undefined || row.role === filters['role'])
        .map((row) => ({ user_id: row.user_id }));
    } else if (table === 'profiles') {
      const ids = Array.isArray(filters['id']) ? filters['id'] : [];
      data = state.profiles.filter((row) =>
        row.organization_id === filters['organization_id'] && ids.includes(row.id),
      );
    }
    return Promise.resolve({ data, error: null }).then(resolve, reject);
  };

  return query;
}

function configureAdminRuntime() {
  state.profiles = [
    {
      id: ADMIN_ID,
      organization_id: ORGANIZATION_ID,
      full_name: 'Administradora Municipal',
      email: 'admin@municipio.test',
      phone: '(93) 99999-0001',
      active: true,
      created_at: '2026-12-01T10:00:00.000Z',
    },
    {
      id: OTHER_ADMIN_ID,
      organization_id: OTHER_ORGANIZATION_ID,
      full_name: 'Administrador de Outro Município',
      email: 'outro@municipio.test',
      phone: null,
      active: true,
      created_at: '2026-11-01T10:00:00.000Z',
    },
    {
      id: STAFF_ID,
      organization_id: ORGANIZATION_ID,
      full_name: 'Operador Municipal',
      email: 'operador@municipio.test',
      phone: null,
      active: true,
      created_at: '2026-10-01T10:00:00.000Z',
    },
  ];
  state.roles = [
    { id: 'role-admin-1', user_id: ADMIN_ID, role: 'admin' },
    { id: 'role-admin-2', user_id: OTHER_ADMIN_ID, role: 'admin' },
    { id: 'role-staff', user_id: STAFF_ID, role: 'agent' },
  ];
  state.updates = [];
  state.queries = [];
  serviceAdmin.from.mockImplementation((table: string) => makeAdminQuery(table));
  serviceAdmin.auth.admin.listUsers.mockResolvedValue({ data: { users: [] }, error: null });
  serviceAdmin.auth.admin.updateUserById.mockResolvedValue({ data: { user: { id: ADMIN_ID } }, error: null });
}

describe('gestão de administradores municipais pelo Master', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    configureAdminRuntime();
  });

  it('nega a listagem e qualquer atualização para quem não é Super Admin', async () => {
    const caller = makeCaller(false);

    await expect(
      listAuthorizedCadOrganizationAdmins(ORGANIZATION_ID, caller as never),
    ).rejects.toThrow('somente o Super Administrador');

    await expect(
      updateAuthorizedCadOrganizationAdmin({
        organization_id: ORGANIZATION_ID,
        admin_id: ADMIN_ID,
        full_name: 'Nome de administrador alterado',
        email: 'novo@municipio.test',
        phone: '(93) 98888-0000',
      }, caller as never),
    ).rejects.toThrow('somente o Super Administrador');

    expect(caller.rpc).toHaveBeenCalledWith('fn_is_super_admin');
    expect(serviceAdmin.auth.admin.listUsers).not.toHaveBeenCalled();
    expect(serviceAdmin.from).not.toHaveBeenCalled();
  });

  it('lista somente perfis com papel admin e vinculados à organização solicitada', async () => {
    const caller = makeCaller(true);

    const result = await listAuthorizedCadOrganizationAdmins(ORGANIZATION_ID, caller as never);

    expect(result.map((admin) => admin.id)).toEqual([ADMIN_ID]);
    expect(state.queries.find((query) => query.table === 'user_roles')?.filters).toEqual({ role: 'admin' });
    expect(state.queries.find((query) => query.table === 'profiles')?.filters).toEqual({
      organization_id: ORGANIZATION_ID,
      id: [ADMIN_ID, OTHER_ADMIN_ID],
    });
    expect(result[0]).toMatchObject({
      full_name: 'Administradora Municipal',
      email: 'admin@municipio.test',
      phone: '(93) 99999-0001',
      active: true,
    });
  });

  it('altera o status somente do administrador que pertence à organização indicada', async () => {
    const caller = makeCaller(true);

    const result = await updateAuthorizedCadOrganizationAdmin({
      organization_id: ORGANIZATION_ID,
      admin_id: ADMIN_ID,
      active: false,
    }, caller as never);

    expect(result).toEqual({ success: true, id: ADMIN_ID });
    expect(state.profiles.find((profile) => profile.id === ADMIN_ID)?.active).toBe(false);
    expect(state.profiles.find((profile) => profile.id === OTHER_ADMIN_ID)?.active).toBe(true);
    expect(state.updates).toEqual([{ id: ADMIN_ID, values: { active: false } }]);
    expect(serviceAdmin.auth.admin.updateUserById).not.toHaveBeenCalled();
  });

  it('exige que o usuário tenha papel admin antes de permitir alterações', async () => {
    const caller = makeCaller(true);

    await expect(
      updateAuthorizedCadOrganizationAdmin({
        organization_id: ORGANIZATION_ID,
        admin_id: STAFF_ID,
        active: false,
      }, caller as never),
    ).rejects.toThrow('não possui o papel de administrador municipal');

    expect(state.updates).toHaveLength(0);
  });

  it('atualiza nome completo e telefone somente no perfil do administrador da prefeitura', async () => {
    const caller = makeCaller(true);

    const result = await updateAuthorizedCadOrganizationAdmin({
      organization_id: ORGANIZATION_ID,
      admin_id: ADMIN_ID,
      full_name: '  Nova Administradora Municipal  ',
      phone: '  (93) 98888-1234  ',
    }, caller as never);

    expect(result).toEqual({ success: true, id: ADMIN_ID });
    expect(state.profiles.find((profile) => profile.id === ADMIN_ID)).toMatchObject({
      full_name: 'Nova Administradora Municipal',
      phone: '(93) 98888-1234',
    });
    expect(state.profiles.find((profile) => profile.id === OTHER_ADMIN_ID)?.full_name)
      .toBe('Administrador de Outro Município');
    expect(state.updates).toEqual([{
      id: ADMIN_ID,
      values: { full_name: 'Nova Administradora Municipal', phone: '(93) 98888-1234' },
    }]);
    expect(serviceAdmin.auth.admin.updateUserById).not.toHaveBeenCalled();
  });

  it('atualiza o e-mail no perfil e sincroniza o Supabase Auth com e-mail confirmado', async () => {
    const caller = makeCaller(true);

    const result = await updateAuthorizedCadOrganizationAdmin({
      organization_id: ORGANIZATION_ID,
      admin_id: ADMIN_ID,
      email: ' NOVO.ADMIN@MUNICIPIO.TEST ',
    }, caller as never);

    expect(result).toEqual({ success: true, id: ADMIN_ID });
    expect(state.profiles.find((profile) => profile.id === ADMIN_ID)?.email).toBe('novo.admin@municipio.test');
    expect(state.updates).toEqual([{
      id: ADMIN_ID,
      values: { email: 'novo.admin@municipio.test' },
    }]);
    expect(serviceAdmin.auth.admin.updateUserById).toHaveBeenCalledWith(ADMIN_ID, {
      email: 'novo.admin@municipio.test',
      email_confirm: true,
    });
  });

  it('rejeita nome curto e e-mail inválido no schema de atualização cadastral', () => {
    const base = { organization_id: ORGANIZATION_ID, admin_id: ADMIN_ID };

    expect(cadOrganizationAdminUpdateSchema.safeParse({ ...base, full_name: 'AB' }).success).toBe(false);
    expect(cadOrganizationAdminUpdateSchema.safeParse({ ...base, email: 'email-invalido' }).success).toBe(false);
    expect(cadOrganizationAdminUpdateSchema.safeParse({ ...base, full_name: 'Nome Válido', email: 'valido@municipio.test' }).success).toBe(true);
    expect(cadOrganizationAdminUpdateSchema.safeParse(base).success).toBe(false);
  });

  it('valida senha temporária com pelo menos 12 caracteres e redefine via Auth Admin', async () => {
    const base = { organization_id: ORGANIZATION_ID, admin_id: ADMIN_ID };

    expect(cadOrganizationAdminsListSchema.safeParse({ organization_id: ORGANIZATION_ID }).success).toBe(true);
    expect(cadOrganizationAdminUpdateSchema.safeParse({ ...base, new_password: '12345678901' }).success).toBe(false);
    expect(cadOrganizationAdminUpdateSchema.safeParse({ ...base, new_password: '123456789012' }).success).toBe(true);

    const caller = makeCaller(true);
    const result = await updateAuthorizedCadOrganizationAdmin({
      ...base,
      new_password: '  NovaSenhaSegura123  ',
    }, caller as never);

    expect(result).toEqual({ success: true, id: ADMIN_ID });
    expect(serviceAdmin.auth.admin.updateUserById).toHaveBeenCalledWith(ADMIN_ID, {
      password: 'NovaSenhaSegura123',
    });
  });
});
