import { useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, PauseCircle, PlayCircle, Plus, ShieldCheck } from 'lucide-react';
import { PageHeader } from '@/cad/components/PageHeader';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input, Label, ListaSkeleton, Modal } from '@/cad/components/ui';
import { listCadOrganizations, createCadOrganization, updateCadOrganizationStatus } from '@/lib/cad-organizations.functions';

type OrganizationForm = {
  name: string;
  acronym: string;
  city: string;
  state: string;
  admin_full_name: string;
  admin_email: string;
  admin_password: string;
};

const FORM_INICIAL: OrganizationForm = {
  name: '', acronym: '', city: '', state: '',
  admin_full_name: '', admin_email: '', admin_password: '',
};

function gerarSlug(value: string) {
  return value.normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function MasterPage() {
  const queryClient = useQueryClient();
  const listar = useServerFn(listCadOrganizations);
  const criar = useServerFn(createCadOrganization);
  const atualizarSituacao = useServerFn(updateCadOrganizationStatus);
  const [form, setForm] = useState<OrganizationForm>(FORM_INICIAL);
  const [notice, setNotice] = useState('');
  const [confirmacao, setConfirmacao] = useState<{ id: string; name: string; nextStatus: 'active' | 'suspended' } | null>(null);

  const organizations = useQuery({
    queryKey: ['master', 'organizations'],
    queryFn: () => listar(),
  });

  const createMutation = useMutation({
    mutationFn: (values: OrganizationForm) => criar({
      data: { ...values, slug: gerarSlug(values.name) },
    }),
    onSuccess: async (result) => {
      setNotice(`Organização "${result.organization.name}" criada e primeiro administrador liberado.`);
      setForm(FORM_INICIAL);
      await queryClient.invalidateQueries({ queryKey: ['master', 'organizations'] });
    },
  });

  const statusMutation = useMutation({
    mutationFn: (input: { id: string; status: 'active' | 'suspended' }) => atualizarSituacao({ data: input }),
    onSuccess: async (result) => {
      setNotice(`Situação de "${result.name}" atualizada.`);
      await queryClient.invalidateQueries({ queryKey: ['master', 'organizations'] });
    },
  });

  const itens = organizations.data ?? [];
  const ativas = itens.filter((item) => item.status === 'active').length;
  const suspensas = itens.filter((item) => item.status === 'suspended').length;
  const slugAtual = gerarSlug(form.name);

  function atualizar<K extends keyof OrganizationForm>(campo: K, valor: OrganizationForm[K]) {
    setForm((atual) => ({ ...atual, [campo]: valor }));
  }

  return (
    <>
      <PageHeader
        titulo="Painel Master"
        descricao="Administração global do CADvisita.app: organizações e primeiro administrador municipal."
      />

      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card><CardContent className="flex items-center gap-3 p-4"><Building2 className="h-5 w-5 text-muted-foreground" /><div><p className="text-xs text-muted-foreground">Organizações</p><p className="text-2xl font-semibold">{itens.length}</p></div></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Ativas</p><p className="text-2xl font-semibold">{ativas}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Suspensas</p><p className="text-2xl font-semibold">{suspensas}</p></CardContent></Card>
      </div>

      <Modal
        open={confirmacao !== null}
        onOpenChange={(open) => { if (!open) setConfirmacao(null); }}
        title={confirmacao?.nextStatus === 'suspended' ? 'Suspender organização?' : 'Reativar organização?'}
        description={confirmacao?.nextStatus === 'suspended'
          ? 'Os usuários dessa organização perderão acesso às telas operacionais enquanto ela estiver suspensa. Os dados não serão excluídos.'
          : 'Os usuários dessa organização voltarão a acessar o sistema conforme seus perfis e permissões.'}
      >
        <div className="flex items-center justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => setConfirmacao(null)}>Cancelar</Button>
          <Button
            type="button"
            disabled={!confirmacao || statusMutation.isPending}
            onClick={() => {
              if (!confirmacao) return;
              statusMutation.mutate(
                { id: confirmacao.id, status: confirmacao.nextStatus },
                { onSettled: () => setConfirmacao(null) },
              );
            }}
          >
            {statusMutation.isPending ? 'Atualizando…' : confirmacao?.nextStatus === 'suspended' ? 'Confirmar suspensão' : 'Confirmar reativação'}
          </Button>
        </div>
      </Modal>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.2fr_0.8fr]">
        <Card>
          <CardHeader>
            <CardTitle>Organizações cadastradas</CardTitle>
            <p className="text-sm text-muted-foreground">Cada organização mantém seus usuários e registros isolados.</p>
          </CardHeader>
          <CardContent>
            {organizations.isLoading ? <ListaSkeleton linhas={5} /> : null}
            {organizations.isError ? (
              <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
                {organizations.error instanceof Error ? organizations.error.message : 'Não foi possível carregar as organizações.'}
              </p>
            ) : null}
            {!organizations.isLoading && !organizations.isError && itens.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">Nenhuma organização cadastrada.</p>
            ) : null}
            {itens.length > 0 ? (
              <div className="divide-y divide-border">
                {itens.map((item) => (
                  <div key={item.id} className="flex flex-wrap items-center gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{item.name}</p>
                      <p className="text-xs text-muted-foreground">{item.acronym || 'Sem sigla'} · {item.city || 'Município não informado'}{item.state ? ` / ${item.state}` : ''} · {item.slug}</p>
                      <p className="text-xs text-muted-foreground">Criada em {new Date(item.created_at).toLocaleDateString('pt-BR')}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge className={item.status === 'active' ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-amber-50 text-amber-800 ring-amber-200'}>
                        {item.status === 'active' ? 'Ativa' : 'Suspensa'}
                      </Badge>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={statusMutation.isPending}
                        onClick={() => setConfirmacao({
                          id: item.id,
                          name: item.name,
                          nextStatus: item.status === 'active' ? 'suspended' : 'active',
                        })}
                        aria-label={item.status === 'active' ? `Suspender ${item.name}` : `Reativar ${item.name}`}
                      >
                        {item.status === 'active' ? <PauseCircle className="mr-1 h-4 w-4" /> : <PlayCircle className="mr-1 h-4 w-4" />}
                        {item.status === 'active' ? 'Suspender' : 'Reativar'}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Plus className="h-4 w-4" /> Nova organização</CardTitle>
            <p className="text-sm text-muted-foreground">Cria a organização e o primeiro usuário com papel de administrador municipal.</p>
          </CardHeader>
          <CardContent>
            <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); setNotice(''); createMutation.mutate(form); }}>
              <div className="space-y-1">
                <Label htmlFor="org-name">Nome institucional</Label>
                <Input id="org-name" value={form.name} onChange={(e) => atualizar('name', e.target.value)} required minLength={3} maxLength={160} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="org-slug">Identificador</Label>
                <Input id="org-slug" value={slugAtual} readOnly />
                <p className="text-xs text-muted-foreground">Gerado automaticamente a partir do nome; deve ser único.</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1"><Label htmlFor="org-acronym">Sigla</Label><Input id="org-acronym" value={form.acronym} onChange={(e) => atualizar('acronym', e.target.value)} maxLength={24} /></div>
                <div className="space-y-1"><Label htmlFor="org-state">UF</Label><Input id="org-state" value={form.state} onChange={(e) => atualizar('state', e.target.value.toUpperCase())} maxLength={2} minLength={2} required /></div>
              </div>
              <div className="space-y-1"><Label htmlFor="org-city">Município</Label><Input id="org-city" value={form.city} onChange={(e) => atualizar('city', e.target.value)} maxLength={120} /></div>
              <div className="border-t border-border pt-3">
                <p className="mb-2 flex items-center gap-2 text-sm font-semibold"><ShieldCheck className="h-4 w-4" /> Primeiro administrador</p>
                <div className="space-y-1"><Label htmlFor="admin-name">Nome completo</Label><Input id="admin-name" value={form.admin_full_name} onChange={(e) => atualizar('admin_full_name', e.target.value)} required minLength={3} maxLength={160} /></div>
                <div className="mt-3 space-y-1"><Label htmlFor="admin-email">E-mail de acesso</Label><Input id="admin-email" type="email" value={form.admin_email} onChange={(e) => atualizar('admin_email', e.target.value)} required /></div>
                <div className="mt-3 space-y-1"><Label htmlFor="admin-password">Senha inicial</Label><Input id="admin-password" type="password" value={form.admin_password} onChange={(e) => atualizar('admin_password', e.target.value)} required minLength={12} autoComplete="new-password" /><p className="text-xs text-muted-foreground">Mínimo de 12 caracteres. A senha não é armazenada no cadastro da organização.</p></div>
              </div>
              {notice ? <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p> : null}
              {createMutation.isError ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{createMutation.error instanceof Error ? createMutation.error.message : 'Falha ao criar organização.'}</p> : null}
              {statusMutation.isError ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{statusMutation.error instanceof Error ? statusMutation.error.message : 'Falha ao atualizar a organização.'}</p> : null}
              <Button type="submit" className="w-full" disabled={createMutation.isPending || !slugAtual}>
                {createMutation.isPending ? 'Criando organização…' : 'Criar organização e administrador'}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
