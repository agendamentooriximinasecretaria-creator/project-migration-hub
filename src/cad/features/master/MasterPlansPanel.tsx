import { useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Power, PowerOff, Sparkles } from 'lucide-react';
import type { BillingCycle, OrganizationPlan, OrganizationType } from '@/cad/lib/types';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input, Label, Modal, Select, Textarea } from '@/cad/components/ui';
import {
  createCadOrganizationPlan,
  listCadOrganizationPlans,
  updateCadOrganizationPlan,
  seedDefaultCadOrganizationPlans,
} from '@/lib/cad-organizations.functions';

type PlanForm = {
  id?: string;
  organization_type: OrganizationType;
  name: string;
  monthly_fee: number;
  billing_cycle: BillingCycle;
  due_day: number;
  max_users: number;
  description: string;
  is_active: boolean;
};

const FORM_INICIAL: PlanForm = {
  organization_type: 'public',
  name: '',
  monthly_fee: 0,
  billing_cycle: 'monthly',
  due_day: 10,
  max_users: 10,
  description: '',
  is_active: true,
};

const TIPOS_ORGANIZACAO = [
  { value: 'public', label: 'Órgão público / Prefeitura' },
  { value: 'private', label: 'Empresa / Organização privada' },
];

const CICLOS_COBRANCA = [
  { value: 'monthly', label: 'Mensal' },
  { value: 'annual', label: 'Anual' },
  { value: 'exempt', label: 'Isento / parceria' },
];

function moeda(value: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
}

function cicloLabel(cycle: BillingCycle) {
  if (cycle === 'annual') return 'por ano';
  if (cycle === 'exempt') return 'isento';
  return 'por mês';
}

function formFromPlan(plan: OrganizationPlan): PlanForm {
  return {
    id: plan.id,
    organization_type: plan.organization_type,
    name: plan.name,
    monthly_fee: Number(plan.monthly_fee),
    billing_cycle: plan.billing_cycle,
    due_day: plan.due_day,
    max_users: plan.max_users,
    description: plan.description ?? '',
    is_active: plan.is_active,
  };
}

function payloadFromForm(form: PlanForm) {
  return {
    organization_type: form.organization_type,
    name: form.name,
    monthly_fee: form.billing_cycle === 'exempt' ? 0 : form.monthly_fee,
    billing_cycle: form.billing_cycle,
    due_day: form.due_day,
    max_users: form.max_users,
    description: form.description.trim() || null,
    is_active: form.is_active,
  };
}

export function MasterPlansPanel() {
  const queryClient = useQueryClient();
  const listar = useServerFn(listCadOrganizationPlans);
  const criar = useServerFn(createCadOrganizationPlan);
  const atualizar = useServerFn(updateCadOrganizationPlan);
  const inserirModelos = useServerFn(seedDefaultCadOrganizationPlans);
  const [form, setForm] = useState<PlanForm>(FORM_INICIAL);
  const [seedConfirmOpen, setSeedConfirmOpen] = useState(false);
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState('');

  const plans = useQuery({
    queryKey: ['master', 'organization-plans'],
    queryFn: () => listar(),
  });

  const createMutation = useMutation({
    mutationFn: (values: PlanForm) => criar({ data: payloadFromForm(values) }),
    onSuccess: async (result) => {
      setNotice(`Plano "${result.name}" criado.`);
      setForm(FORM_INICIAL);
      setOpen(false);
      await queryClient.invalidateQueries({ queryKey: ['master', 'organization-plans'] });
    },
  });

  const seedMutation = useMutation({
    mutationFn: () => inserirModelos(),
    onSuccess: async (result) => {
      setNotice(
        result.createdCount > 0
          ? `${result.createdCount} modelo(s) inserido(s); ${result.skippedCount} já existia(m).`
          : 'Todos os modelos padrão já estavam cadastrados. Nenhum plano foi alterado.',
      );
      setSeedConfirmOpen(false);
      await queryClient.invalidateQueries({ queryKey: ['master', 'organization-plans'] });
    },
  });

  const updateMutation = useMutation({
    mutationFn: (values: PlanForm & { id: string }) => atualizar({ data: { ...payloadFromForm(values), id: values.id } }),
    onSuccess: async (result) => {
      setNotice(`Plano "${result.name}" atualizado.`);
      setForm(FORM_INICIAL);
      setOpen(false);
      await queryClient.invalidateQueries({ queryKey: ['master', 'organization-plans'] });
    },
  });

  const publicPlans = (plans.data ?? []).filter((plan) => plan.organization_type === 'public');
  const privatePlans = (plans.data ?? []).filter((plan) => plan.organization_type === 'private');
  const saving = createMutation.isPending || updateMutation.isPending;

  function abrirNovo() {
    createMutation.reset();
    updateMutation.reset();
    setNotice('');
    setForm(FORM_INICIAL);
    setOpen(true);
  }

  function abrirEdicao(plan: OrganizationPlan) {
    createMutation.reset();
    updateMutation.reset();
    setNotice('');
    setForm(formFromPlan(plan));
    setOpen(true);
  }

  function alterarAtivacao(plan: OrganizationPlan) {
    updateMutation.mutate({ ...formFromPlan(plan), id: plan.id, is_active: !plan.is_active });
  }

  function renderPlans(items: OrganizationPlan[], type: OrganizationType) {
    return (
      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-semibold">{type === 'public' ? 'Planos para órgãos públicos' : 'Planos para empresas privadas'}</p>
          <Badge>{items.length} {items.length === 1 ? 'plano' : 'planos'}</Badge>
        </div>
        {items.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
            Nenhum plano cadastrado para este segmento.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
            {items.map((plan) => (
              <div key={plan.id} className="rounded-lg border border-border p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium">{plan.name}</p>
                    <p className="mt-1 text-lg font-semibold">{moeda(Number(plan.monthly_fee))}<span className="ml-1 text-xs font-normal text-muted-foreground">{cicloLabel(plan.billing_cycle as BillingCycle)}</span></p>
                  </div>
                  <Badge className={plan.is_active ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-muted text-muted-foreground'}>
                    {plan.is_active ? 'Ativo' : 'Inativo'}
                  </Badge>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  {plan.max_users.toLocaleString('pt-BR')} licenças · vencimento dia {plan.due_day}
                </p>
                {plan.description ? <p className="mt-2 text-xs text-muted-foreground">{plan.description}</p> : null}
                <div className="mt-3 flex justify-end gap-2">
                  <Button type="button" size="sm" variant="outline" onClick={() => abrirEdicao(plan)}>
                    <Pencil className="mr-1 h-3.5 w-3.5" /> Editar
                  </Button>
                  <Button type="button" size="sm" variant="outline" disabled={updateMutation.isPending} onClick={() => alterarAtivacao(plan)}>
                    {plan.is_active ? <PowerOff className="mr-1 h-3.5 w-3.5" /> : <Power className="mr-1 h-3.5 w-3.5" />}
                    {plan.is_active ? 'Desativar' : 'Ativar'}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    );
  }

  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>Central de Planos</CardTitle>
              <p className="mt-1 text-sm text-muted-foreground">
                Cadastre modelos globais de preços e licenças para clientes públicos e privados.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={seedMutation.isPending || plans.isLoading}
                onClick={() => { seedMutation.reset(); setSeedConfirmOpen(true); }}
              >
                <Sparkles className="mr-1 h-4 w-4" /> Inserir Modelos Padrão do Catálogo
              </Button>
              <Button type="button" onClick={abrirNovo}>
                <Plus className="mr-1 h-4 w-4" /> Novo plano
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          {notice ? <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p> : null}
          {plans.isLoading ? <p className="text-sm text-muted-foreground">Carregando catálogo de planos…</p> : null}
          {plans.isError ? (
            <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
              {plans.error instanceof Error ? plans.error.message : 'Não foi possível carregar o catálogo de planos.'}
            </p>
          ) : null}
          {seedMutation.isError ? (
            <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
              {seedMutation.error instanceof Error ? seedMutation.error.message : 'Não foi possível inserir os modelos padrão.'}
            </p>
          ) : null}
          {!plans.isLoading && !plans.isError && plans.data?.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-brand-300 bg-brand-50/70 p-6 dark:border-brand-800 dark:bg-brand-950/30">
              <div className="flex items-start gap-3">
                <Sparkles className="mt-1 h-6 w-6 shrink-0 text-brand-700 dark:text-brand-300" />
                <div className="min-w-0">
                  <p className="font-semibold text-foreground">Seu catálogo ainda está vazio.</p>
                  <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
                    Carregue os quatro modelos públicos e o plano corporativo privado de uma só vez. Os planos que já existirem serão preservados.
                  </p>
                  <Button type="button" className="mt-4" onClick={() => setSeedConfirmOpen(true)}>
                    <Sparkles className="mr-1 h-4 w-4" /> Inserir modelos padrão agora
                  </Button>
                </div>
              </div>
            </div>
          ) : null}
          {!plans.isLoading && !plans.isError && (plans.data?.length ?? 0) > 0 ? (
            <>
              {renderPlans(publicPlans, 'public')}
              {renderPlans(privatePlans, 'private')}
            </>
          ) : null}
          <p className="border-t border-border pt-3 text-xs text-muted-foreground">
            Importante: alterar o preço ou limite de um plano no catálogo não modifica contratos já firmados. Para renegociar um cliente, edite a organização e aplique as novas condições.
          </p>
        </CardContent>
      </Card>

      <Modal
        open={seedConfirmOpen}
        onOpenChange={(next) => { if (!seedMutation.isPending) setSeedConfirmOpen(next); }}
        title="Inserir modelos padrão do catálogo?"
        description="Serão adicionados apenas os modelos ausentes. Planos com o mesmo segmento e nome já cadastrados não terão preços, limites ou contratos alterados."
      >
        <div className="space-y-4">
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            <li>4 modelos para prefeituras e órgãos públicos, incluindo isenção institucional.</li>
            <li>1 modelo para empresas privadas.</li>
            <li>Operação idempotente: pode ser executada novamente sem duplicar modelos.</li>
          </ul>
          {seedMutation.isError ? (
            <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
              {seedMutation.error instanceof Error ? seedMutation.error.message : 'Não foi possível inserir os modelos.'}
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={seedMutation.isPending} onClick={() => setSeedConfirmOpen(false)}>Cancelar</Button>
            <Button type="button" disabled={seedMutation.isPending} onClick={() => seedMutation.mutate()}>
              {seedMutation.isPending ? 'Inserindo…' : 'Confirmar inclusão'}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={open}
        onOpenChange={(next) => { if (!next && !saving) setOpen(false); }}
        title={form.id ? 'Editar plano' : 'Novo plano'}
        description="Os valores definidos aqui serão sugeridos quando o plano for associado a uma nova organização."
      >
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (form.id) updateMutation.mutate({ ...form, id: form.id });
            else createMutation.mutate(form);
          }}
        >
          <div className="space-y-1">
            <Label>Tipo de organização</Label>
            <Select
              value={form.organization_type}
              onValueChange={(value) => setForm((old) => ({ ...old, organization_type: value === 'private' ? 'private' : 'public' }))}
              options={TIPOS_ORGANIZACAO}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="master-plan-name">Nome do plano</Label>
            <Input id="master-plan-name" value={form.name} onChange={(event) => setForm((old) => ({ ...old, name: event.target.value }))} required minLength={2} maxLength={60} placeholder="Ex.: Essencial, Profissional, Enterprise" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="master-plan-fee">{form.billing_cycle === 'annual' ? 'Valor anual (R$)' : 'Valor mensal (R$)'}</Label>
              <Input id="master-plan-fee" type="number" inputMode="decimal" min={0} step="0.01" max={99999999.99} value={form.monthly_fee} disabled={form.billing_cycle === 'exempt'} onChange={(event) => setForm((old) => ({ ...old, monthly_fee: Number(event.target.value) || 0 }))} />
            </div>
            <div className="space-y-1">
              <Label>Ciclo de cobrança</Label>
              <Select value={form.billing_cycle} onValueChange={(value) => setForm((old) => ({ ...old, billing_cycle: value === 'annual' || value === 'exempt' ? value : 'monthly', monthly_fee: value === 'exempt' ? 0 : old.monthly_fee }))} options={CICLOS_COBRANCA} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="master-plan-due">Dia de vencimento</Label>
              <Input id="master-plan-due" type="number" min={1} max={31} step={1} value={form.due_day} onChange={(event) => setForm((old) => ({ ...old, due_day: Number(event.target.value) || 1 }))} required />
            </div>
            <div className="space-y-1">
              <Label htmlFor="master-plan-users">Limite de usuários</Label>
              <Input id="master-plan-users" type="number" min={1} max={1000000} step={1} value={form.max_users} onChange={(event) => setForm((old) => ({ ...old, max_users: Number(event.target.value) || 1 }))} required />
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="master-plan-description">Descrição / recursos incluídos</Label>
            <Textarea id="master-plan-description" value={form.description} onChange={(event) => setForm((old) => ({ ...old, description: event.target.value }))} rows={3} maxLength={1200} placeholder="Descreva os serviços, recursos ou condições especiais deste plano." />
          </div>
          {createMutation.isError || updateMutation.isError ? (
            <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
              {createMutation.error instanceof Error ? createMutation.error.message : updateMutation.error instanceof Error ? updateMutation.error.message : 'Não foi possível salvar o plano.'}
            </p>
          ) : null}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" disabled={saving} onClick={() => setOpen(false)}>Cancelar</Button>
            <Button type="submit" disabled={saving || form.name.trim().length < 2}>
              {saving ? 'Salvando…' : form.id ? 'Salvar plano' : 'Criar plano'}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
