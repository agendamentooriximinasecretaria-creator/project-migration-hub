import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { UserPlus, Users } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Label,
  ListaSkeleton,
  Modal,
  Select,
  Switch,
} from '@/cad/components/ui';
import { PageHeader } from '@/cad/components/PageHeader';
import { RoleBadge } from '@/cad/components/StatusBadges';
import { useAuth } from '@/cad/features/auth/AuthProvider';
import { useCreateUser, useOrganizationLicenseSummary, useUpdateUser, useUpdateUserRole, useUsers } from '@/cad/features/hooks';
import { ROLES } from '@/cad/lib/constants';
import { userFormSchema, type UserFormInput } from '@/cad/lib/schemas';
import { formatarDataHora } from '@/cad/lib/utils';

function formVazio(): UserFormInput {
  return { full_name: '', email: '', role: 'entrevistador', password: '', phone: '' };
}

export function UsersPage() {
  const { perfil, isAdmin } = useAuth();
  const papeisMunicipais = ROLES.filter((role) => role.value !== 'super_admin');
  const { data: usuarios, isLoading, isError, error } = useUsers();
  const licencas = useOrganizationLicenseSummary(isAdmin);
  const limiteAtingido = Boolean(
    licencas.data && licencas.data.active_users >= licencas.data.max_users,
  );
  const atualizar = useUpdateUser();
  const atualizarPapel = useUpdateUserRole();
  const criar = useCreateUser();
  const [novoAberto, setNovoAberto] = useState(false);

  const {
    register,
    handleSubmit,
    control,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<UserFormInput>({
    resolver: zodResolver(userFormSchema),
    defaultValues: formVazio(),
  });

  async function salvarNovo(input: UserFormInput) {
    await criar.mutateAsync({
      full_name: input.full_name,
      email: input.email,
      role: input.role,
      password: input.password,
      phone: input.phone || undefined,
    });
    reset(formVazio());
    setNovoAberto(false);
  }

  return (
    <>
      <PageHeader
        titulo="Gestão de usuários"
        descricao="Seis perfis municipais com permissões verificadas no servidor (RLS). Usuários e papéis são administrados pelo Administrador da organização."
        acoes={
          isAdmin ? (
            <Button onClick={() => setNovoAberto(true)} disabled={limiteAtingido}>
              <UserPlus className="h-4 w-4" /> Novo usuário
            </Button>
          ) : null
        }
      />

      {isAdmin && licencas.data ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/30 p-3">
          <div>
            <p className="text-sm font-semibold">
              Plano {licencas.data.plan_name}: {licencas.data.active_users} de {licencas.data.max_users} licenças em uso
            </p>
            <p className="text-xs text-muted-foreground">
              O limite considera todos os usuários ativos desta prefeitura, inclusive o administrador.
            </p>
          </div>
          {limiteAtingido ? (
            <Badge className="bg-rose-50 text-rose-700 ring-rose-200">
              Limite do plano atingido ({licencas.data.active_users}/{licencas.data.max_users})
            </Badge>
          ) : (
            <Badge className="bg-emerald-50 text-emerald-700 ring-emerald-200">
              {licencas.data.max_users - licencas.data.active_users} licenças disponíveis
            </Badge>
          )}
          {limiteAtingido ? (
            <p className="w-full text-xs text-rose-700">
              Solicite expansão ao suporte CADvisita para cadastrar novos operadores.
            </p>
          ) : null}
        </div>
      ) : null}
      {isAdmin && licencas.isError ? (
        <p role="alert" className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          Não foi possível consultar o limite de licenças. O servidor continuará validando o teto contratado antes de criar cada usuário.
        </p>
      ) : null}

      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {papeisMunicipais.map((r) => (
          <Card key={r.value} className="p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold">{r.label}</p>
              <RoleBadge role={r.value} />
            </div>
            <p className="mt-1 text-xs text-muted-foreground">{r.description}</p>
          </Card>
        ))}
      </div>

      <Card className="overflow-hidden">
        {isError ? (
          <p className="p-6 text-sm text-rose-700">{(error as Error).message}</p>
        ) : isLoading ? (
          <ListaSkeleton linhas={5} />
        ) : (usuarios ?? []).length === 0 ? (
          <EmptyState icone={<Users className="h-5 w-5" />} titulo="Nenhum usuário" />
        ) : (
          <div className="scroll-thin overflow-x-auto">
            <table className="w-full min-w-[820px]">
              <thead className="border-b border-border bg-muted/50">
                <tr>
                  <th className="table-head">Usuário</th>
                  <th className="table-head">E-mail</th>
                  <th className="table-head">Perfil</th>
                  <th className="table-head">Ativo</th>
                  <th className="table-head">Criado em</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {(usuarios ?? []).map((u) => {
                  const souEu = u.id === perfil?.id;
                  return (
                    <tr key={u.id}>
                      <td className="table-cell">
                        <p className="font-semibold">{u.full_name}{souEu ? ' (você)' : ''}</p>
                        {!u.active ? <Badge className="mt-1">Inativo</Badge> : null}
                      </td>
                      <td className="table-cell text-xs">{u.email}</td>
                      <td className="table-cell">
                        {isAdmin && !souEu ? (
                          <Select
                            aria-label={`Perfil de ${u.full_name}`}
                            value={u.role}
                            onValueChange={(v) => atualizarPapel.mutate({ userId: u.id, role: v as typeof u.role })}
                            options={papeisMunicipais.map((r) => ({ value: r.value, label: r.label }))}
                            className="w-48"
                          />
                        ) : (
                          <RoleBadge role={u.role} />
                        )}
                      </td>
                      <td className="table-cell">
                        {isAdmin && !souEu ? (
                          <Switch
                            aria-label={`Ativar/desativar ${u.full_name}`}
                            checked={u.active}
                            onCheckedChange={(v) => atualizar.mutate({ id: u.id, dados: { active: v } })}
                          />
                        ) : (
                          <Badge className={u.active ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : ''}>{u.active ? 'Ativo' : 'Inativo'}</Badge>
                        )}
                      </td>
                      <td className="table-cell text-xs text-muted-foreground">{formatarDataHora(u.created_at)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal open={novoAberto} onOpenChange={setNovoAberto} title="Novo usuário" description="Cria uma conta no Supabase do sistema e atribui o perfil autorizado ao município desta sessão.">
        <form onSubmit={handleSubmit(salvarNovo)} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="u-nome">Nome completo *</Label>
            <Input id="u-nome" {...register('full_name')} />
            {errors.full_name ? <p className="text-xs text-rose-600">{errors.full_name.message}</p> : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="u-email">E-mail *</Label>
            <Input id="u-email" type="email" {...register('email')} />
            {errors.email ? <p className="text-xs text-rose-600">{errors.email.message}</p> : null}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Perfil</Label>
              <Controller
                control={control}
                name="role"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange} options={papeisMunicipais.map((r) => ({ value: r.value, label: r.label }))} />
                )}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="u-senha">Senha inicial *</Label>
              <Input id="u-senha" type="password" {...register('password')} minLength={12} maxLength={128} autoComplete="new-password" placeholder="mínimo 12 caracteres" />
              {errors.password ? <p className="text-xs text-rose-600">{errors.password.message}</p> : null}
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="u-fone">Telefone</Label>
            <Input id="u-fone" {...register('phone')} />
          </div>
          <p className="text-xs text-muted-foreground">
            Somente administradores podem criar contas e atribuir permissões.
          </p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setNovoAberto(false)}>Cancelar</Button>
            <Button type="submit" carregando={isSubmitting || criar.isPending}>Criar usuário</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
