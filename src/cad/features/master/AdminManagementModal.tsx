import { useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Pencil, Plus, UserRound, UserRoundCheck, UserRoundX } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Input, Label } from '@/cad/components/ui';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  createCadOrganizationAdmin,
  listCadOrganizationAdmins,
  updateCadOrganizationAdmin,
} from '@/lib/cad-organizations.functions';

type OrganizationSummary = {
  id: string;
  name: string;
  status: 'active' | 'suspended';
};

type AdminManagementModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  organization: OrganizationSummary | null;
};

type NewAdminForm = {
  admin_full_name: string;
  admin_email: string;
  admin_password: string;
};

type AdminUpdate = {
  admin_id: string;
  full_name?: string;
  email?: string;
  phone?: string;
  active?: boolean;
  new_password?: string;
};

type AdminEditForm = {
  full_name: string;
  email: string;
  phone: string;
};

const NOVO_ADMIN_INICIAL: NewAdminForm = {
  admin_full_name: '',
  admin_email: '',
  admin_password: '',
};

function formatarData(value: string | null | undefined) {
  if (!value) return 'Data não informada';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Data não informada';
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(date);
}

export function AdminManagementModal({
  open,
  onOpenChange,
  organization,
}: AdminManagementModalProps) {
  const queryClient = useQueryClient();
  const listarAdministradores = useServerFn(listCadOrganizationAdmins);
  const atualizarAdministrador = useServerFn(updateCadOrganizationAdmin);
  const criarAdministrador = useServerFn(createCadOrganizationAdmin);
  const [novoCadastroAberto, setNovoCadastroAberto] = useState(false);
  const [novoAdmin, setNovoAdmin] = useState<NewAdminForm>(NOVO_ADMIN_INICIAL);
  const [senhas, setSenhas] = useState<Record<string, string>>({});
  const [adminEmEdicao, setAdminEmEdicao] = useState<string | null>(null);
  const [dadosEdicao, setDadosEdicao] = useState<AdminEditForm>({ full_name: '', email: '', phone: '' });

  const queryKey = ['master', 'organization-admins', organization?.id] as const;
  const administrators = useQuery({
    queryKey,
    enabled: open && Boolean(organization?.id),
    queryFn: () => {
      if (!organization) return Promise.resolve([]);
      return listarAdministradores({ data: { organization_id: organization.id } });
    },
  });

  const recarregarLista = () => queryClient.invalidateQueries({ queryKey });

  const updateMutation = useMutation({
    mutationFn: (input: AdminUpdate) => {
      if (!organization) throw new Error('Selecione uma organização.');
      return atualizarAdministrador({
        data: {
          organization_id: organization.id,
          admin_id: input.admin_id,
          ...(input.full_name !== undefined ? { full_name: input.full_name } : {}),
          ...(input.email !== undefined ? { email: input.email } : {}),
          ...(input.phone !== undefined ? { phone: input.phone } : {}),
          ...(input.active !== undefined ? { active: input.active } : {}),
          ...(input.new_password !== undefined ? { new_password: input.new_password } : {}),
        },
      });
    },
    onSuccess: async (_result, input) => {
      if (input.full_name !== undefined || input.email !== undefined || input.phone !== undefined) {
        toast.success('Dados do administrador atualizados com sucesso.');
        setAdminEmEdicao(null);
        setDadosEdicao({ full_name: '', email: '', phone: '' });
      } else if (input.new_password !== undefined) {
        setSenhas((current) => ({ ...current, [input.admin_id]: '' }));
        toast.success('Senha do administrador redefinida.');
      } else {
        toast.success(input.active ? 'Acesso do administrador reativado.' : 'Acesso do administrador desativado.');
      }
      await recarregarLista();
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : 'Não foi possível atualizar o administrador.'),
  });

  const createMutation = useMutation({
    mutationFn: () => {
      if (!organization) throw new Error('Selecione uma organização.');
      return criarAdministrador({
        data: {
          organization_id: organization.id,
          admin_full_name: novoAdmin.admin_full_name.trim(),
          admin_email: novoAdmin.admin_email.trim().toLowerCase(),
          admin_password: novoAdmin.admin_password,
        },
      });
    },
    onSuccess: async () => {
      setNovoAdmin(NOVO_ADMIN_INICIAL);
      setNovoCadastroAberto(false);
      toast.success('Novo administrador cadastrado na organização.');
      await recarregarLista();
      await queryClient.invalidateQueries({ queryKey: ['master', 'organizations'] });
      await queryClient.invalidateQueries({ queryKey: ['master', 'metrics'] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : 'Não foi possível cadastrar o administrador.'),
  });

  const fechar = (nextOpen: boolean) => {
    onOpenChange(nextOpen);
    if (!nextOpen && !createMutation.isPending && !updateMutation.isPending) {
      setNovoCadastroAberto(false);
      setNovoAdmin(NOVO_ADMIN_INICIAL);
      setSenhas({});
      setAdminEmEdicao(null);
      setDadosEdicao({ full_name: '', email: '', phone: '' });
    }
  };

  const iniciarEdicao = (admin: {
    id: string;
    full_name: string | null;
    email: string;
    phone: string | null;
  }) => {
    setAdminEmEdicao(admin.id);
    setDadosEdicao({
      full_name: admin.full_name ?? '',
      email: admin.email,
      phone: admin.phone ?? '',
    });
  };

  const cancelarEdicao = () => {
    setAdminEmEdicao(null);
    setDadosEdicao({ full_name: '', email: '', phone: '' });
  };

  return (
    <Dialog open={open} onOpenChange={fechar}>
      <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserRound className="h-5 w-5" />
            Administradores — {organization?.name ?? 'Organização'}
          </DialogTitle>
          <DialogDescription>
            Visualize quem tem acesso de administrador municipal, adicione novos gestores ou redefina senhas e acessos.
          </DialogDescription>
        </DialogHeader>

        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold">Administradores cadastrados</h3>
              <p className="text-xs text-muted-foreground">
                {administrators.data?.length ?? 0} administrador(es) encontrado(s).
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              onClick={() => setNovoCadastroAberto((value) => !value)}
              disabled={organization?.status !== 'active'}
            >
              <Plus className="mr-1 h-4 w-4" />
              {novoCadastroAberto ? 'Fechar cadastro' : 'Cadastrar novo administrador'}
            </Button>
          </div>

          {organization?.status !== 'active' ? (
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
              Esta organização está suspensa. A consulta e a regularização dos administradores continuam disponíveis, mas novos acessos não podem ser cadastrados até a reativação.
            </p>
          ) : null}

          {novoCadastroAberto ? (
            <form
              className="grid gap-3 rounded-xl border border-primary/20 bg-muted/30 p-4 sm:grid-cols-2"
              onSubmit={(event) => {
                event.preventDefault();
                createMutation.mutate();
              }}
            >
              <div className="sm:col-span-2">
                <h4 className="text-sm font-semibold">Novo administrador municipal</h4>
                <p className="text-xs text-muted-foreground">A conta será criada com o papel administrador e vinculada somente a esta organização.</p>
              </div>
              <div className="space-y-1">
                <Label htmlFor="new-org-admin-name">Nome completo</Label>
                <Input
                  id="new-org-admin-name"
                  value={novoAdmin.admin_full_name}
                  onChange={(event) => setNovoAdmin((current) => ({ ...current, admin_full_name: event.target.value }))}
                  required
                  minLength={3}
                  maxLength={160}
                  autoComplete="name"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="new-org-admin-email">E-mail</Label>
                <Input
                  id="new-org-admin-email"
                  type="email"
                  value={novoAdmin.admin_email}
                  onChange={(event) => setNovoAdmin((current) => ({ ...current, admin_email: event.target.value }))}
                  required
                  autoComplete="email"
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="new-org-admin-password">Senha temporária</Label>
                <Input
                  id="new-org-admin-password"
                  type="password"
                  value={novoAdmin.admin_password}
                  onChange={(event) => setNovoAdmin((current) => ({ ...current, admin_password: event.target.value }))}
                  required
                  minLength={12}
                  maxLength={128}
                  autoComplete="new-password"
                />
                <p className="text-xs text-muted-foreground">Mínimo de 12 caracteres. A senha não é exibida novamente nem armazenada no cadastro da organização.</p>
              </div>
              <div className="flex justify-end gap-2 sm:col-span-2">
                <Button type="button" size="sm" variant="outline" onClick={() => { setNovoCadastroAberto(false); setNovoAdmin(NOVO_ADMIN_INICIAL); }}>
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={createMutation.isPending || novoAdmin.admin_full_name.trim().length < 3 || !novoAdmin.admin_email.includes('@') || novoAdmin.admin_password.length < 12}
                >
                  {createMutation.isPending ? 'Cadastrando…' : 'Cadastrar administrador'}
                </Button>
              </div>
            </form>
          ) : null}

          {administrators.isLoading ? (
            <p className="rounded-lg border border-border p-6 text-center text-sm text-muted-foreground">Carregando administradores…</p>
          ) : null}

          {administrators.isError ? (
            <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive" role="alert">
              {administrators.error instanceof Error ? administrators.error.message : 'Não foi possível carregar os administradores.'}
              <Button type="button" size="sm" variant="outline" className="ml-2" onClick={() => void administrators.refetch()}>
                Tentar novamente
              </Button>
            </div>
          ) : null}

          {!administrators.isLoading && !administrators.isError && administrators.data?.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
              Nenhum administrador municipal foi encontrado nesta organização.
            </p>
          ) : null}

          <div className="space-y-3">
            {(administrators.data ?? []).map((admin) => (
              <article key={admin.id} className="rounded-xl border border-border p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    {adminEmEdicao === admin.id ? (
                      <form
                        className="grid gap-3 sm:grid-cols-2"
                        onSubmit={(event) => {
                          event.preventDefault();
                          updateMutation.mutate({
                            admin_id: admin.id,
                            full_name: dadosEdicao.full_name.trim(),
                            email: dadosEdicao.email.trim().toLowerCase(),
                            phone: dadosEdicao.phone.trim(),
                          });
                        }}
                      >
                        <div className="space-y-1 sm:col-span-2">
                          <Label htmlFor={`admin-edit-name-${admin.id}`}>Nome completo</Label>
                          <Input
                            id={`admin-edit-name-${admin.id}`}
                            value={dadosEdicao.full_name}
                            onChange={(event) => setDadosEdicao((current) => ({ ...current, full_name: event.target.value }))}
                            required
                            minLength={3}
                            maxLength={160}
                            autoComplete="name"
                            disabled={updateMutation.isPending}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor={`admin-edit-email-${admin.id}`}>E-mail</Label>
                          <Input
                            id={`admin-edit-email-${admin.id}`}
                            type="email"
                            value={dadosEdicao.email}
                            onChange={(event) => setDadosEdicao((current) => ({ ...current, email: event.target.value }))}
                            required
                            autoComplete="email"
                            disabled={updateMutation.isPending}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor={`admin-edit-phone-${admin.id}`}>Telefone</Label>
                          <Input
                            id={`admin-edit-phone-${admin.id}`}
                            value={dadosEdicao.phone}
                            onChange={(event) => setDadosEdicao((current) => ({ ...current, phone: event.target.value }))}
                            maxLength={30}
                            autoComplete="tel"
                            disabled={updateMutation.isPending}
                          />
                        </div>
                        <div className="flex justify-end gap-2 sm:col-span-2">
                          <Button type="button" size="sm" variant="outline" onClick={cancelarEdicao} disabled={updateMutation.isPending}>
                            Cancelar
                          </Button>
                          <Button
                            type="submit"
                            size="sm"
                            disabled={
                              updateMutation.isPending
                              || dadosEdicao.full_name.trim().length < 3
                              || !dadosEdicao.email.trim().includes('@')
                            }
                          >
                            {updateMutation.isPending ? 'Salvando…' : 'Salvar alterações'}
                          </Button>
                        </div>
                      </form>
                    ) : (
                      <>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold">{admin.full_name || 'Nome não informado'}</p>
                          <Badge className={admin.active
                            ? 'bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-200'
                            : 'bg-muted text-muted-foreground ring-border'}>
                            {admin.active ? 'Ativo' : 'Inativo'}
                          </Badge>
                        </div>
                        <p className="mt-1 break-all text-sm text-muted-foreground">{admin.email}</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {admin.phone ? `Telefone: ${admin.phone} · ` : ''}Entrada: {formatarData(admin.created_at)}
                        </p>
                      </>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={updateMutation.isPending}
                      onClick={() => updateMutation.mutate({ admin_id: admin.id, active: !admin.active })}
                    >
                      {admin.active
                        ? <><UserRoundX className="mr-1 h-4 w-4" /> Desativar</>
                        : <><UserRoundCheck className="mr-1 h-4 w-4" /> Reativar</>}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={updateMutation.isPending || adminEmEdicao === admin.id}
                      onClick={() => iniciarEdicao(admin)}
                    >
                      <Pencil className="mr-1 h-3.5 w-3.5" />
                      Editar dados
                    </Button>
                  </div>
                </div>

                <details className="mt-3 border-t border-border pt-3">
                  <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-medium">
                    <KeyRound className="h-4 w-4" />
                    Redefinir senha
                  </summary>
                  <form
                    className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end"
                    onSubmit={(event) => {
                      event.preventDefault();
                      updateMutation.mutate({ admin_id: admin.id, new_password: senhas[admin.id] ?? '' });
                    }}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <Label htmlFor={`admin-password-${admin.id}`}>Nova senha</Label>
                      <Input
                        id={`admin-password-${admin.id}`}
                        type="password"
                        value={senhas[admin.id] ?? ''}
                        onChange={(event) => setSenhas((current) => ({ ...current, [admin.id]: event.target.value }))}
                        minLength={12}
                        maxLength={128}
                        required
                        autoComplete="new-password"
                      />
                      <p className="text-xs text-muted-foreground">Informe pelo menos 12 caracteres. A senha não será exibida após salvar.</p>
                    </div>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={updateMutation.isPending || (senhas[admin.id] ?? '').trim().length < 12}
                    >
                      {updateMutation.isPending ? 'Salvando…' : 'Salvar nova senha'}
                    </Button>
                  </form>
                </details>
              </article>
            ))}
          </div>
        </section>
      </DialogContent>
    </Dialog>
  );
}
