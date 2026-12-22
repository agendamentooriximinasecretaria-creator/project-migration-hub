import { useEffect, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Copy, CreditCard, PauseCircle, Pencil, PlayCircle, Plus, ShieldCheck, StickyNote, UserPlus } from 'lucide-react';
import { PageHeader } from '@/cad/components/PageHeader';
import type { BillingCycle, CadMasterPixSettings, OrganizationPlan, OrganizationType } from '@/cad/lib/types';
import {
  calcularMetricasComerciaisMaster,
  correspondeAoFiltroComercial,
  isOrganizationExempt,
  statusVencimentoOrganizacao,
  type MasterCommercialFilter,
} from '@/cad/lib/organization-billing';
import { toast } from 'sonner';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input, Label, ListaSkeleton, Modal, Select, Textarea } from '@/cad/components/ui';
import { getCadMasterMetrics, listCadOrganizations, createCadOrganization, createCadOrganizationAdmin, updateCadOrganization, updateCadOrganizationStatus, updateCadOrganizationModules, updateCadOrganizationOnboarding, listCadOrganizationPlans, getCadMasterPixSettings, updateCadMasterPixSettings } from '@/lib/cad-organizations.functions';
import { MasterPlansPanel } from './MasterPlansPanel';
import { MasterCommercialSimulator } from './MasterCommercialSimulator';
import { useMasterOrganizationDraft, type OrganizationForm } from './MasterOrganizationDraftProvider';
import { novoIdempotencyKey } from '@/cad/lib/idempotency';
import { OrganizationLogoField } from '@/cad/components/OrganizationLogoField';

type OrganizationEditForm = {
  id: string; name: string; acronym: string; city: string; state: string;
  organization_type: OrganizationType; plan_id: string | null; plan_name: string; monthly_fee: number; billing_cycle: BillingCycle;
  due_day: number; max_users: number; contract_notes: string; logo_url: string;
};

type OrganizationModulesForm={organization_id:string;organization_name:string;module_igd_pbf:boolean;module_field_gps:boolean;module_cecad_import:boolean};
type OrganizationOnboardingForm={organization_id:string;organization_name:string;notes:string;onboarding:{steps:Array<{key:string;label:string;completed:boolean}>;completedCount:number;totalSteps:number;status:'implementation'|'operational';canComplete:boolean}};
type OrganizationAdminForm = { organization_id: string; organization_name: string; admin_full_name: string; admin_email: string; admin_password: string };

type ExemptionConfirmation = {
  action: 'grant' | 'restore';
  organization: OrganizationEditForm;
  plan_id: string | null;
  plan_name: string;
  monthly_fee: number;
  billing_cycle: BillingCycle;
  due_day: number;
  max_users: number;
};

type MasterPixForm=Pick<CadMasterPixSettings,'recipient_name'|'recipient_document'|'pix_key'|'bank_name'|'bank_branch'|'bank_account'|'billing_contact'>;
const PIX_FORM_INICIAL:MasterPixForm={recipient_name:'',recipient_document:'',pix_key:'',bank_name:'',bank_branch:'',bank_account:'',billing_contact:''};
const CICLOS_COBRANCA = [
  { value: 'monthly', label: 'Mensal' },
  { value: 'annual', label: 'Anual' },
  { value: 'exempt', label: 'Isento / parceria' },
];

const TIPOS_ORGANIZACAO = [
  { value: 'public', label: 'Órgão público / Prefeitura' },
  { value: 'private', label: 'Empresa / Organização privada' },
];

const FILTROS_COMERCIAIS: { value: MasterCommercialFilter; label: string }[] = [
  { value: 'all', label: 'Todas as organizações' },
  { value: 'paying-current', label: '🟢 Pagantes em dia' },
  { value: 'exempt', label: '🛡️ Isentas / Parcerias' },
  { value: 'due-soon', label: '🟡 Vencimento próximo · 7 dias' },
  { value: 'overdue', label: '🔴 Em atraso financeiro' },
  { value: 'suspended', label: '⏸️ Suspensas manualmente' },
];

function normalizarTipoOrganizacao(value: string | null | undefined): OrganizationType {
  return value === 'private' ? 'private' : 'public';
}

function opcoesPlano(tipo: OrganizationType, planos: OrganizationPlan[], planoAtual: string | null) {
  const disponiveis = planos
    .filter((plano) => plano.organization_type === tipo && (plano.is_active || plano.id === planoAtual))
    .map((plano) => ({
      value: plano.id,
      label: `${plano.name} · ${formatarMoeda(Number(plano.monthly_fee))}${descricaoCiclo(normalizarCiclo(plano.billing_cycle))} · ${plano.max_users} usuários${plano.is_active ? '' : ' · inativo (contrato atual)'}`,
    }));
  return [...disponiveis, { value: '__custom__', label: 'Personalizado / sem plano do catálogo' }];
}

function camposDoPlano(plano: OrganizationPlan) {
  return {
    plan_id: plano.id,
    plan_name: plano.name,
    monthly_fee: Number(plano.monthly_fee),
    billing_cycle: normalizarCiclo(plano.billing_cycle),
    due_day: plano.due_day,
    max_users: plano.max_users,
  };
}

function formatarMoeda(valor: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(valor);
}

function normalizarCiclo(valor: string | null | undefined): BillingCycle {
  if (valor === 'annual' || valor === 'exempt') return valor;
  return 'monthly';
}

function descricaoCiclo(ciclo: BillingCycle) {
  if (ciclo === 'annual') return ' / ano';
  if (ciclo === 'exempt') return 'Isento / parceria';
  return ' / mês';
}

function gerarSlug(value: string) {
  return value.normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function MasterPage() {
  const queryClient = useQueryClient();
  const carregarIndicadores = useServerFn(getCadMasterMetrics);
  const listar = useServerFn(listCadOrganizations);
  const listarPlanos = useServerFn(listCadOrganizationPlans);
  const carregarPix=useServerFn(getCadMasterPixSettings);
  const salvarPix=useServerFn(updateCadMasterPixSettings);
  const criar = useServerFn(createCadOrganization);
  const criarAdmin = useServerFn(createCadOrganizationAdmin);
  const atualizarSituacao = useServerFn(updateCadOrganizationStatus);
  const atualizarOrganizacao = useServerFn(updateCadOrganization);
  const atualizarModulos=useServerFn(updateCadOrganizationModules);
  const atualizarImplantacao=useServerFn(updateCadOrganizationOnboarding);
  const {
    form,
    setForm,
    passoCadastro,
    setPassoCadastro,
    hasDraft,
    resetOrganizationDraft,
  } = useMasterOrganizationDraft();
  const [notice, setNotice] = useState('');
  const [confirmacao, setConfirmacao] = useState<{ id: string; name: string; nextStatus: 'active' | 'suspended' } | null>(null);
  const [confirmacaoIsencao, setConfirmacaoIsencao] = useState<ExemptionConfirmation | null>(null);
  const [edicao, setEdicao] = useState<OrganizationEditForm | null>(null);
  const [cadastroAdmin, setCadastroAdmin] = useState<OrganizationAdminForm | null>(null);
  const [edicaoModulos,setEdicaoModulos]=useState<OrganizationModulesForm|null>(null);
  const [implantacao,setImplantacao]=useState<OrganizationOnboardingForm|null>(null);
  const [filtroTipo, setFiltroTipo] = useState<'all' | OrganizationType>('all');
  const [filtroComercial, setFiltroComercial] = useState<MasterCommercialFilter>('all');
  const [buscaOrganizacao, setBuscaOrganizacao] = useState('');
  const [pixConfigAberta,setPixConfigAberta]=useState(false);
  const [pixForm,setPixForm]=useState<MasterPixForm>(PIX_FORM_INICIAL);
  const createRequestRef = useRef<{ fingerprint: string; key: string } | null>(null);

  const planCatalog = useQuery({
    queryKey: ['master', 'organization-plans'],
    queryFn: () => listarPlanos(),
  });

  const organizations = useQuery({
    queryKey: ['master', 'organizations'],
    queryFn: () => listar(),
  });

  const metrics=useQuery({queryKey:['master','metrics'],queryFn:()=>carregarIndicadores()});
  const pixSettings=useQuery({queryKey:['master','pix-settings'],queryFn:()=>carregarPix()});
  const pixMutation=useMutation({mutationFn:(values:MasterPixForm)=>salvarPix({data:values}),onSuccess:async()=>{await queryClient.invalidateQueries({queryKey:['master','pix-settings']});setPixConfigAberta(false);toast.success('Dados de cobrança Pix atualizados.');},onError:(error)=>toast.error(error instanceof Error?error.message:'Não foi possível salvar os dados Pix.')});
  useEffect(()=>{if(!pixSettings.data)return;setPixForm({recipient_name:pixSettings.data.recipient_name??'',recipient_document:pixSettings.data.recipient_document??'',pix_key:pixSettings.data.pix_key??'',bank_name:pixSettings.data.bank_name??'',bank_branch:pixSettings.data.bank_branch??'',bank_account:pixSettings.data.bank_account??'',billing_contact:pixSettings.data.billing_contact??''});},[pixSettings.data]);

  const createMutation = useMutation({
    mutationFn: (values: OrganizationForm) => {
      // Reutiliza a chave apenas para retry do mesmo formulário; alterações geram nova tentativa.
      const payload = { ...values, logo_url: values.logo_url.trim() || null, slug: gerarSlug(values.name) };
      const fingerprint = JSON.stringify(payload);
      if (!createRequestRef.current || createRequestRef.current.fingerprint !== fingerprint) {
        createRequestRef.current = { fingerprint, key: novoIdempotencyKey() };
      }
      return criar({
        data: { ...payload, idempotency_key: createRequestRef.current.key },
      });
    },
    onSuccess: async (result) => {
      createRequestRef.current = null;
      setNotice(`Organização "${result.organization.name}" criada e primeiro administrador liberado.`);
      resetOrganizationDraft();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['master', 'organizations'] }),
        queryClient.invalidateQueries({ queryKey: ['master', 'metrics'] }),
      ]);
    },
  });

  const adminMutation = useMutation({
    mutationFn: (values: OrganizationAdminForm) => criarAdmin({
      data: {
        organization_id: values.organization_id,
        admin_full_name: values.admin_full_name,
        admin_email: values.admin_email,
        admin_password: values.admin_password,
      },
    }),
    onSuccess: async (result) => {
      setNotice(`Administrador cadastrado em "${result.organization.name}".`);
      setCadastroAdmin(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['master', 'organizations'] }),
        queryClient.invalidateQueries({ queryKey: ['master', 'metrics'] }),
      ]);
    },
  });

  const statusMutation = useMutation({
    mutationFn: (input: { id: string; status: 'active' | 'suspended' }) => atualizarSituacao({ data: input }),
    onSuccess: async (result) => {
      setNotice(`Situação de "${result.name}" atualizada.`);
      await queryClient.invalidateQueries({ queryKey: ['master', 'organizations'] });
    },
  });

  const editMutation = useMutation({
    mutationFn: (values: OrganizationEditForm) => atualizarOrganizacao({
      data: {
        ...values,
        acronym: values.acronym.trim() || null,
        city: values.city.trim() || null,
        state: values.state.trim().toUpperCase() || null,
        contract_notes: values.contract_notes.trim() || null,
        logo_url: values.logo_url.trim() || null,
      },
    }),
    onSuccess: async (result) => {
      setNotice(`Dados de "${result.name}" atualizados.`);
      setEdicao(null);
      setConfirmacaoIsencao(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['master', 'organizations'] }),
        queryClient.invalidateQueries({ queryKey: ['master', 'metrics'] }),
      ]);
    },
  });

  const modulesMutation=useMutation({mutationFn:(v:OrganizationModulesForm)=>atualizarModulos({data:{organization_id:v.organization_id,module_igd_pbf:v.module_igd_pbf,module_field_gps:v.module_field_gps,module_cecad_import:v.module_cecad_import}}),onSuccess:async()=>{setEdicaoModulos(null);setNotice('Módulos da organização atualizados.');await queryClient.invalidateQueries({queryKey:['master','organizations']});}});
  const onboardingMutation=useMutation({mutationFn:(v:{organization_id:string;notes:string;complete:boolean})=>atualizarImplantacao({data:v}),onSuccess:async(r)=>{setNotice(r.complete?'Implantação homologada e município marcado como Operacional.':'Observações da implantação salvas.');setImplantacao(null);await queryClient.invalidateQueries({queryKey:['master','organizations']});}});
  const todosRegistros = organizations.data ?? [];
  const itens = todosRegistros.filter((item) => !item.is_template);
  const publicas = itens.filter((item) => normalizarTipoOrganizacao(item.organization_type) === 'public').length;
  const privadas = itens.filter((item) => normalizarTipoOrganizacao(item.organization_type) === 'private').length;
  const termoBusca = buscaOrganizacao.trim().toLocaleLowerCase('pt-BR');
  const itensFiltrados = itens.filter((item) => {
    const tipoCorreto = filtroTipo === 'all' || normalizarTipoOrganizacao(item.organization_type) === filtroTipo;
    const filtroFinanceiroCorreto = correspondeAoFiltroComercial({
      id: item.id,
      status: item.status === 'suspended' ? 'suspended' : item.status === 'active' ? 'active' : null,
      billing_cycle: normalizarCiclo(item.billing_cycle),
      monthly_fee: Number(item.monthly_fee ?? 0),
      due_day: item.due_day ?? null,
      max_users: item.max_users ?? null,
    }, filtroComercial);
    const texto = [item.name, item.plan_name, item.city, item.acronym, item.slug]
      .filter(Boolean).join(' ').toLocaleLowerCase('pt-BR');
    return tipoCorreto && filtroFinanceiroCorreto && (!termoBusca || texto.includes(termoBusca));
  });
  const ativas = itens.filter((item) => item.status === 'active').length;
  const suspensas = itens.filter((item) => item.status === 'suspended').length;
  const slugAtual = gerarSlug(form.name);
  const indicadores = metrics.data ?? [];
  const totalizar = (campo: 'users' | 'active_users' | 'citizens' | 'service_cases' | 'visits_done') =>
    indicadores.reduce((total, item) => total + Number(item[campo] ?? 0), 0);
  const numero = (valor: number) => new Intl.NumberFormat('pt-BR').format(valor);
  const activeUsersByOrganization = new Map(
    indicadores.map((item) => [item.organization_id, Number(item.active_users ?? 0)] as const),
  );
  const metricasComerciais = calcularMetricasComerciaisMaster(
    itens.map((item) => ({
      id: item.id,
      status: item.status === 'suspended' ? 'suspended' : item.status === 'active' ? 'active' : null,
      billing_cycle: normalizarCiclo(item.billing_cycle),
      monthly_fee: Number(item.monthly_fee ?? 0),
      due_day: item.due_day ?? null,
      max_users: item.max_users ?? null,
    })),
    activeUsersByOrganization,
  );
  const resumoOrganizacao = (organizationId: string) => {
    if (metrics.isLoading) return 'Carregando indicadores…';
    if (metrics.isError) return 'Indicadores indisponíveis';
    const item = indicadores.find((metric) => metric.organization_id === organizationId);
    if (!item) return 'Sem métricas disponíveis';
    return `${numero(Number(item.users))} usuários · ${numero(Number(item.citizens))} cidadãos · ${numero(Number(item.service_cases))} casos · ${numero(Number(item.visits_done))} visitas realizadas`;
  };
  function atualizar<K extends keyof OrganizationForm>(campo: K, valor: OrganizationForm[K]) {
    setForm((atual) => ({ ...atual, [campo]: valor }));
  }

  function abrirConfirmacaoIsencao(
    item: (typeof itens)[number],
    action: ExemptionConfirmation['action'],
  ) {
    const organization: OrganizationEditForm = {
      id: item.id,
      name: item.name,
      organization_type: normalizarTipoOrganizacao(item.organization_type),
      plan_id: item.plan_id ?? null,
      plan_name: item.plan_name ?? 'Padrão Municipal',
      monthly_fee: Number(item.monthly_fee ?? 0),
      billing_cycle: normalizarCiclo(item.billing_cycle),
      due_day: Number(item.due_day ?? 10),
      max_users: Number(item.max_users ?? 20),
      contract_notes: item.contract_notes ?? '',
      acronym: item.acronym ?? '',
      city: item.city ?? '',
      state: item.state ?? '',
      logo_url: item.logo_url ?? '',
    };

    if (action === 'grant') {
      setConfirmacaoIsencao({
        action,
        organization,
        plan_id: organization.plan_id,
        plan_name: organization.plan_name,
        monthly_fee: 0,
        billing_cycle: 'exempt',
        due_day: 1,
        max_users: organization.max_users,
      });
      return;
    }

    const priorPlan = (planCatalog.data ?? []).find((plan) =>
      plan.id === organization.plan_id
      && plan.organization_type === organization.organization_type
      && (plan.is_active || plan.id === organization.plan_id)
      && plan.billing_cycle !== 'exempt'
      && Number(plan.monthly_fee) > 0,
    );
    const restored = priorPlan ? camposDoPlano(priorPlan) : {
      plan_id: null,
      plan_name: 'Personalizado',
      monthly_fee: 0,
      billing_cycle: 'monthly' as const,
      due_day: 10,
      max_users: organization.max_users,
    };
    setConfirmacaoIsencao({ action, organization, ...restored });
  }

  function confirmarAlteracaoIsencao() {
    if (!confirmacaoIsencao) return;
    if (confirmacaoIsencao.action === 'grant') {
      editMutation.mutate({
        ...confirmacaoIsencao.organization,
        plan_id: confirmacaoIsencao.plan_id,
        plan_name: confirmacaoIsencao.plan_name,
        monthly_fee: 0,
        billing_cycle: 'exempt',
        due_day: 1,
        max_users: confirmacaoIsencao.max_users,
      });
      return;
    }
    if (
      confirmacaoIsencao.monthly_fee <= 0
      || confirmacaoIsencao.billing_cycle === 'exempt'
      || confirmacaoIsencao.plan_name.trim().length < 2
    ) {
      return;
    }
    editMutation.mutate({
      ...confirmacaoIsencao.organization,
      plan_id: confirmacaoIsencao.plan_id,
      plan_name: confirmacaoIsencao.plan_name,
      monthly_fee: confirmacaoIsencao.monthly_fee,
      billing_cycle: confirmacaoIsencao.billing_cycle,
      due_day: confirmacaoIsencao.due_day,
      max_users: confirmacaoIsencao.max_users,
    });
  }

  return (
    <>
      <PageHeader
        titulo="Painel Master"
        descricao="Administração global do CADvisita.app: organizações e primeiro administrador municipal."
      />

      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Card><CardContent className="flex items-center gap-3 p-4"><Building2 className="h-5 w-5 text-muted-foreground" /><div><p className="text-xs text-muted-foreground">Organizações</p><p className="text-2xl font-semibold">{itens.length}</p></div></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Ativas</p><p className="text-2xl font-semibold">{ativas}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Suspensas</p><p className="text-2xl font-semibold">{suspensas}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Órgãos públicos</p><p className="text-2xl font-semibold">{publicas}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Empresas privadas</p><p className="text-2xl font-semibold">{privadas}</p></CardContent></Card>
      </div>

      <div className="mb-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">MRR · Receita recorrente mensal</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{metrics.isLoading || organizations.isLoading ? '—' : formatarMoeda(metricasComerciais.mrr)}</p>
            <p className="text-xs text-muted-foreground">Somente contratos mensais ativos; anuidades fora do MRR.</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">ARR · Receita anual estimada</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{metrics.isLoading || organizations.isLoading ? '—' : formatarMoeda(metricasComerciais.arr)}</p>
            <p className="text-xs text-muted-foreground">MRR × 12 + valores dos contratos anuais ativos.</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Pagantes vs. isentos</p>
            <p className="mt-1 text-xl font-semibold">{metrics.isLoading || organizations.isLoading ? '—' : `${numero(metricasComerciais.payingOrganizations)} pagantes`}</p>
            <p className="text-xs text-emerald-700 dark:text-emerald-300">{metrics.isLoading || organizations.isLoading ? '—' : `${numero(metricasComerciais.exemptOrganizations)} isentos / parcerias`}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Capacidade de operadores</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{metrics.isLoading || organizations.isLoading ? '—' : `${numero(metricasComerciais.activeOperators)} / ${numero(metricasComerciais.contractedOperators)}`}</p>
            <p className="text-xs text-muted-foreground">Ativos / contratados em organizações ativas.</p>
          </CardContent>
        </Card>
      </div>

      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Usuários cadastrados</p><p className="text-2xl font-semibold">{metrics.isLoading ? '—' : numero(totalizar('users'))}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Usuários ativos</p><p className="text-2xl font-semibold">{metrics.isLoading ? '—' : numero(totalizar('active_users'))}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Cidadãos cadastrados</p><p className="text-2xl font-semibold">{metrics.isLoading ? '—' : numero(totalizar('citizens'))}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Casos em acompanhamento</p><p className="text-2xl font-semibold">{metrics.isLoading ? '—' : numero(totalizar('service_cases'))}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Visitas realizadas</p><p className="text-2xl font-semibold">{metrics.isLoading ? '—' : numero(totalizar('visits_done'))}</p></CardContent></Card>
      </div>
      {metrics.isError ? (
        <p role="alert" className="mb-5 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
          {metrics.error instanceof Error ? metrics.error.message : 'Não foi possível carregar os indicadores globais.'}
        </p>
      ) : null}

      <Modal open={pixConfigAberta} onOpenChange={setPixConfigAberta} title="Dados globais de cobrança Pix" description="Esses dados aparecem apenas nas mensagens copiadas pelo Super Administrador."><form className="space-y-3" onSubmit={e=>{e.preventDefault();pixMutation.mutate(pixForm);}}>
       <div className="space-y-1"><Label htmlFor="pix-recipient">Nome do beneficiário</Label><Input id="pix-recipient" value={pixForm.recipient_name??''} onChange={e=>setPixForm(o=>({...o,recipient_name:e.target.value}))}/></div>
       <div className="space-y-1"><Label htmlFor="pix-document">CPF/CNPJ do beneficiário</Label><Input id="pix-document" value={pixForm.recipient_document??''} onChange={e=>setPixForm(o=>({...o,recipient_document:e.target.value}))}/></div>
       <div className="space-y-1"><Label htmlFor="pix-key">Chave Pix</Label><Input id="pix-key" value={pixForm.pix_key??''} onChange={e=>setPixForm(o=>({...o,pix_key:e.target.value}))}/></div>
       <div className="grid grid-cols-1 gap-3 sm:grid-cols-3"><div className="space-y-1"><Label htmlFor="pix-bank">Banco</Label><Input id="pix-bank" value={pixForm.bank_name??''} onChange={e=>setPixForm(o=>({...o,bank_name:e.target.value}))}/></div><div className="space-y-1"><Label htmlFor="pix-branch">Agência</Label><Input id="pix-branch" value={pixForm.bank_branch??''} onChange={e=>setPixForm(o=>({...o,bank_branch:e.target.value}))}/></div><div className="space-y-1"><Label htmlFor="pix-account">Conta</Label><Input id="pix-account" value={pixForm.bank_account??''} onChange={e=>setPixForm(o=>({...o,bank_account:e.target.value}))}/></div></div>
       <div className="space-y-1"><Label htmlFor="pix-contact">Contato para envio do comprovante</Label><Input id="pix-contact" value={pixForm.billing_contact??''} onChange={e=>setPixForm(o=>({...o,billing_contact:e.target.value}))}/></div>
       <p className="text-xs text-muted-foreground">A chave Pix e a conta devem pertencer ao recebedor autorizado da plataforma. Confirme os dados antes de salvar.</p><div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={()=>setPixConfigAberta(false)}>Cancelar</Button><Button type="submit" disabled={pixMutation.isPending}>{pixMutation.isPending?'Salvando…':'Salvar dados Pix'}</Button></div>
      </form></Modal>
      <Modal
        open={edicao !== null}
        onOpenChange={(open) => { if (!open) setEdicao(null); }}
        title="Editar organização"
        description="Atualize o tipo de organização, a identificação e as condições comerciais. O identificador único permanece estável."
      >
        {edicao ? (
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              editMutation.mutate(edicao);
            }}
          >
            <div className="space-y-1">
              <Label htmlFor="edit-org-name">Nome institucional</Label>
              <Input id="edit-org-name" value={edicao.name} onChange={(event) => setEdicao((old) => old ? { ...old, name: event.target.value } : old)} required minLength={3} maxLength={160} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="edit-org-acronym">Sigla</Label>
                <Input id="edit-org-acronym" value={edicao.acronym} onChange={(event) => setEdicao((old) => old ? { ...old, acronym: event.target.value } : old)} maxLength={24} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="edit-org-state">UF</Label>
                <Input id="edit-org-state" value={edicao.state} onChange={(event) => setEdicao((old) => old ? { ...old, state: event.target.value.toUpperCase() } : old)} maxLength={2} minLength={2} />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="edit-org-city">Município</Label>
              <Input id="edit-org-city" value={edicao.city} onChange={(event) => setEdicao((old) => old ? { ...old, city: event.target.value } : old)} maxLength={120} />
            </div>
            <div className="space-y-2 border-t border-border pt-3">
              <Label>Brasão oficial</Label>
              <OrganizationLogoField idPrefix="edit-org-logo" value={edicao.logo_url} onChange={(logo_url) => setEdicao((old) => old ? { ...old, logo_url } : old)} />
            </div>
            <div className="border-t border-border pt-3">
              <p className="mb-2 text-sm font-semibold">Classificação da organização</p>
              <div className="space-y-1">
                <Label>Tipo de organização</Label>
                <Select
                  value={edicao.organization_type}
                  onValueChange={(value) => setEdicao((old) => {
                    if (!old) return old;
                    const nextType = normalizarTipoOrganizacao(value);
                    return { ...old, organization_type: nextType, plan_id: null, plan_name: 'Personalizado' };
                  })}
                  options={TIPOS_ORGANIZACAO}
                />
                <p className="text-xs text-muted-foreground">A classificação organiza os contratos públicos e privados sem misturar seus indicadores.</p>
              </div>
            </div>
            <div className="border-t border-border pt-3">
              <p className="mb-2 text-sm font-semibold">Plano e condições comerciais</p>
              <div className="space-y-1">
                <Label>Plano do catálogo</Label>
                <Select
                  value={edicao.plan_id ?? '__custom__'}
                  onValueChange={(value) => {
                    if (value === '__custom__') {
                      setEdicao((old) => old ? { ...old, plan_id: null, plan_name: old.plan_name || 'Personalizado' } : old);
                      return;
                    }
                    const selectedPlan = (planCatalog.data ?? []).find((plan) => plan.id === value);
                    if (selectedPlan) setEdicao((old) => old ? { ...old, ...camposDoPlano(selectedPlan) } : old);
                  }}
                  options={opcoesPlano(edicao.organization_type, planCatalog.data ?? [], edicao.plan_id)}
                />
                {edicao.plan_id === null ? (
                  <Input id="edit-plan-name" value={edicao.plan_name} onChange={(event) => setEdicao((old) => old ? { ...old, plan_name: event.target.value } : old)} placeholder="Nome do plano personalizado" required minLength={2} maxLength={60} />
                ) : (
                  <p className="text-xs text-muted-foreground">Condições preenchidas pelo catálogo; você ainda pode ajustá-las para registrar uma negociação específica.</p>
                )}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="edit-monthly-fee">Valor contratado (R$)</Label>
                  <Input id="edit-monthly-fee" type="number" inputMode="decimal" min={0} max={99999999.99} step="0.01" value={edicao.monthly_fee} onChange={(event) => setEdicao((old) => old ? { ...old, monthly_fee: Number(event.target.value) || 0 } : old)} required disabled={edicao.billing_cycle === 'exempt'} />
                  <p className="text-xs text-muted-foreground">{edicao.billing_cycle === 'annual' ? 'Valor da anuidade' : edicao.billing_cycle === 'exempt' ? 'Sem cobrança' : 'Valor mensal'}</p>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="edit-billing-cycle">Ciclo de cobrança</Label>
                  <Select value={edicao.billing_cycle} onValueChange={(value) => setEdicao((old) => old ? { ...old, billing_cycle: normalizarCiclo(value), monthly_fee: value === 'exempt' ? 0 : old.monthly_fee } : old)} options={CICLOS_COBRANCA} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="edit-due-day">Dia do vencimento</Label>
                  <Input id="edit-due-day" type="number" min={1} max={31} step={1} value={edicao.due_day} onChange={(event) => setEdicao((old) => old ? { ...old, due_day: Number(event.target.value) || 1 } : old)} required />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="edit-max-users">Limite de operadores</Label>
                  <Input id="edit-max-users" type="number" min={1} step={1} value={edicao.max_users} onChange={(event) => setEdicao((old) => old ? { ...old, max_users: Number(event.target.value) || 1 } : old)} required />
                </div>
              </div>
              <div className="mt-3 space-y-1">
                <Label htmlFor="edit-contract-notes">Anotações Confidenciais do Master</Label>
                <Textarea
                  id="edit-contract-notes"
                  value={edicao.contract_notes}
                  onChange={(event) => setEdicao((old) => old ? { ...old, contract_notes: event.target.value } : old)}
                  rows={4}
                  maxLength={4000}
                  placeholder="Ex.: Acordado com Secretário João isenção até março/2027; contato financeiro: (93) 99999-9999."
                />
                <p className="text-xs text-amber-800 dark:text-amber-300">Visível somente para o Master Global. Ninguém do município tem acesso a este campo.</p>
              </div>
            </div>
            {editMutation.isError ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{editMutation.error instanceof Error ? editMutation.error.message : 'Não foi possível atualizar a organização.'}</p> : null}
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setEdicao(null)}>Cancelar</Button>
              <Button type="submit" disabled={editMutation.isPending || edicao.name.trim().length < 3}>{editMutation.isPending ? 'Salvando…' : 'Salvar alterações'}</Button>
            </div>
          </form>
        ) : null}
      </Modal>

      <Modal open={edicaoModulos!==null} onOpenChange={(open)=>{if(!open&&!modulesMutation.isPending)setEdicaoModulos(null);}} title="Módulos contratados" description={edicaoModulos?`Configure os recursos licenciados para ${edicaoModulos.organization_name}.`:''}>
        {edicaoModulos?<form className="space-y-4" onSubmit={(e)=>{e.preventDefault();modulesMutation.mutate(edicaoModulos);}}>
          {([['module_igd_pbf','Painel IGD-PBF','Metas, indicadores e monitoramento do IGD-PBF.'],['module_field_gps','Roteirização e GPS em campo','Geolocalização e roteirização das equipes.'],['module_cecad_import','Importação CECAD/CadÚnico','Importação de planilhas oficiais e cargas cadastrais.']] as const).map(([key,label,desc])=><label key={key} className="flex cursor-pointer gap-3 rounded-lg border border-border p-3"><input type="checkbox" className="mt-1 h-4 w-4 accent-primary" checked={edicaoModulos[key]} onChange={e=>setEdicaoModulos(o=>o?{...o,[key]:e.target.checked}:o)}/><span><span className="block text-sm font-semibold">{label}</span><span className="mt-0.5 block text-xs text-muted-foreground">{desc}</span></span></label>)}
          {modulesMutation.isError?<p role="alert" className="text-sm text-destructive">{modulesMutation.error instanceof Error?modulesMutation.error.message:'Não foi possível salvar os módulos.'}</p>:null}
          <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={()=>setEdicaoModulos(null)}>Cancelar</Button><Button type="submit" disabled={modulesMutation.isPending}>{modulesMutation.isPending?'Salvando…':'Salvar módulos'}</Button></div>
        </form>:null}
      </Modal>
      <Modal open={implantacao!==null} onOpenChange={(open)=>{if(!open&&!onboardingMutation.isPending)setImplantacao(null);}} title="Checklist de implantação" description={implantacao?`Acompanhamento assistido de ${implantacao.organization_name}.`:''}>
        {implantacao?<div className="space-y-4">
          <div className="flex items-center justify-between gap-2"><Badge className={implantacao.onboarding.status==='operational'?'bg-emerald-50 text-emerald-800 ring-emerald-200':'bg-amber-50 text-amber-800 ring-amber-200'}>{implantacao.onboarding.status==='operational'?'Operacional':'Em Implantação'}</Badge><span className="text-xs text-muted-foreground">{implantacao.onboarding.completedCount}/{implantacao.onboarding.totalSteps} etapas</span></div>
          <ol className="space-y-2">{implantacao.onboarding.steps.map((step,index)=><li key={step.key} className="flex items-start gap-2 rounded-lg border border-border p-2.5 text-sm"><span className={step.completed?'text-emerald-600':'text-amber-600'} aria-hidden="true">{step.completed?'✓':'○'}</span><span><strong>Etapa {index+1}.</strong> {step.label}</span></li>)}</ol>
          <div className="space-y-1"><Label htmlFor="onboarding-notes">Observações internas do Master</Label><Textarea id="onboarding-notes" value={implantacao.notes} onChange={e=>setImplantacao(o=>o?{...o,notes:e.target.value}:o)} rows={4} maxLength={4000}/><p className="text-xs text-muted-foreground">Campo privado do Master Global.</p></div>
          {onboardingMutation.isError?<p role="alert" className="text-sm text-destructive">{onboardingMutation.error instanceof Error?onboardingMutation.error.message:'Não foi possível atualizar a implantação.'}</p>:null}
          <div className="flex flex-wrap justify-end gap-2"><Button type="button" variant="outline" disabled={onboardingMutation.isPending} onClick={()=>onboardingMutation.mutate({organization_id:implantacao.organization_id,notes:implantacao.notes,complete:false})}>Salvar observações</Button><Button type="button" disabled={!implantacao.onboarding.canComplete||onboardingMutation.isPending||implantacao.onboarding.status==='operational'} onClick={()=>onboardingMutation.mutate({organization_id:implantacao.organization_id,notes:implantacao.notes,complete:true})}>{onboardingMutation.isPending?'Concluindo…':'Concluir implantação'}</Button></div>
          {!implantacao.onboarding.canComplete&&implantacao.onboarding.status!=='operational'?<p className="text-xs text-amber-700 dark:text-amber-300">Conclua as etapas 1 a 4 antes de homologar. O servidor repetirá as verificações.</p>:null}
        </div>:null}
      </Modal>
      <Modal
        open={cadastroAdmin !== null}
        onOpenChange={(open) => { if (!open) { setCadastroAdmin(null); adminMutation.reset(); } }}
        title={cadastroAdmin ? `Cadastrar administrador` : 'Cadastrar administrador'}
        description={cadastroAdmin ? `Novo usuário com papel de administrador para ${cadastroAdmin.organization_name}.` : ''}
      >
        {cadastroAdmin ? (
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              adminMutation.mutate(cadastroAdmin);
            }}
          >
            <div className="space-y-1">
              <Label htmlFor="existing-admin-name">Nome completo</Label>
              <Input id="existing-admin-name" value={cadastroAdmin.admin_full_name}
                onChange={(event) => setCadastroAdmin((old) => old ? { ...old, admin_full_name: event.target.value } : old)}
                required minLength={3} maxLength={160} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="existing-admin-email">E-mail de acesso</Label>
              <Input id="existing-admin-email" type="email" value={cadastroAdmin.admin_email}
                onChange={(event) => setCadastroAdmin((old) => old ? { ...old, admin_email: event.target.value } : old)}
                required />
            </div>
            <div className="space-y-1">
              <Label htmlFor="existing-admin-password">Senha inicial</Label>
              <Input id="existing-admin-password" type="password" value={cadastroAdmin.admin_password}
                onChange={(event) => setCadastroAdmin((old) => old ? { ...old, admin_password: event.target.value } : old)}
                required minLength={12} maxLength={128} autoComplete="new-password" />
              <p className="text-xs text-muted-foreground">Mínimo de 12 caracteres. A senha não é armazenada no cadastro da organização.</p>
            </div>
            {adminMutation.isError ? (
              <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
                {adminMutation.error instanceof Error ? adminMutation.error.message : 'Não foi possível cadastrar o administrador.'}
              </p>
            ) : null}
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => { setCadastroAdmin(null); adminMutation.reset(); }}>Cancelar</Button>
              <Button type="submit" disabled={adminMutation.isPending || cadastroAdmin.admin_full_name.trim().length < 3 || cadastroAdmin.admin_password.length < 12}>
                {adminMutation.isPending ? 'Cadastrando…' : 'Cadastrar administrador'}
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>

      <Modal
        open={confirmacao !== null}
        onOpenChange={(open) => { if (!open) setConfirmacao(null); }}
        title={confirmacao?.nextStatus === 'suspended' ? 'Suspender organização?' : 'Reativar organização?'}
        description={confirmacao?.nextStatus === 'suspended'
          ? 'Os usuários continuarão autenticados e poderão consultar os dados, mas todas as operações de cadastro, edição e exclusão ficarão bloqueadas. Os dados não serão excluídos.'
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

      <Modal
        open={confirmacaoIsencao !== null}
        onOpenChange={(open) => {
          if (!open && !editMutation.isPending) setConfirmacaoIsencao(null);
        }}
        title={confirmacaoIsencao?.action === 'grant' ? 'Conceder Isenção Institucional' : 'Retornar para Faturamento Comercial'}
        description={confirmacaoIsencao?.action === 'grant'
          ? 'O contrato ficará com valor R$ 0,00 e ciclo isento. A organização deixa de receber avisos de vencimento e permanece com o status operacional atual.'
          : 'Selecione um plano comercial ativo ou informe condições personalizadas. A cobrança só será restaurada com valor positivo.'}
      >
        {confirmacaoIsencao ? (
          <div className="space-y-3">
            <div className="rounded-lg border border-border bg-muted/50 p-3">
              <p className="font-semibold">{confirmacaoIsencao.organization.name}</p>
              <p className="text-xs text-muted-foreground">
                {confirmacaoIsencao.action === 'grant'
                  ? 'A isenção não altera o status ativo/suspenso nem o limite de operadores.'
                  : 'A reativação comercial não reativa uma organização suspensa manualmente.'}
              </p>
            </div>
            {confirmacaoIsencao.action === 'restore' ? (
              <>
                <div className="space-y-1">
                  <Label>Plano comercial</Label>
                  <Select
                    value={confirmacaoIsencao.plan_id ?? '__custom__'}
                    onValueChange={(value) => {
                      if (value === '__custom__') {
                        setConfirmacaoIsencao((old) => old ? {
                          ...old,
                          plan_id: null,
                          plan_name: old.plan_name === 'Personalizado' ? old.plan_name : 'Personalizado',
                        } : old);
                        return;
                      }
                      const selectedPlan = (planCatalog.data ?? []).find((plan) =>
                        plan.id === value
                        && plan.organization_type === confirmacaoIsencao.organization.organization_type
                        && plan.billing_cycle !== 'exempt'
                        && Number(plan.monthly_fee) > 0,
                      );
                      if (selectedPlan) {
                        const selectedFields = camposDoPlano(selectedPlan);
                        setConfirmacaoIsencao((old) => old ? { ...old, ...selectedFields } : old);
                      }
                    }}
                    options={[
                      ...(planCatalog.data ?? [])
                        .filter((plan) =>
                          plan.organization_type === confirmacaoIsencao.organization.organization_type
                          && (plan.is_active || plan.id === confirmacaoIsencao.plan_id)
                          && plan.billing_cycle !== 'exempt'
                          && Number(plan.monthly_fee) > 0,
                        )
                        .map((plan) => ({
                          value: plan.id,
                          label: `${plan.name} · ${formatarMoeda(Number(plan.monthly_fee))}${descricaoCiclo(normalizarCiclo(plan.billing_cycle))} · ${plan.max_users} operadores`,
                        })),
                      { value: '__custom__', label: 'Condições personalizadas' },
                    ]}
                  />
                </div>
                {confirmacaoIsencao.plan_id === null ? (
                  <div className="space-y-1">
                    <Label htmlFor="exemption-restore-plan-name">Nome do plano personalizado</Label>
                    <Input
                      id="exemption-restore-plan-name"
                      value={confirmacaoIsencao.plan_name}
                      onChange={(event) => setConfirmacaoIsencao((old) => old ? { ...old, plan_name: event.target.value } : old)}
                      minLength={2}
                      maxLength={60}
                      required
                    />
                  </div>
                ) : null}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="exemption-restore-fee">Valor contratado (R$)</Label>
                    <Input
                      id="exemption-restore-fee"
                      type="number"
                      min={0.01}
                      step="0.01"
                      value={confirmacaoIsencao.monthly_fee}
                      onChange={(event) => setConfirmacaoIsencao((old) => old ? { ...old, monthly_fee: Number(event.target.value) || 0 } : old)}
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Ciclo de cobrança</Label>
                    <Select
                      value={confirmacaoIsencao.billing_cycle === 'annual' ? 'annual' : 'monthly'}
                      onValueChange={(value) => setConfirmacaoIsencao((old) => old ? {
                        ...old,
                        billing_cycle: value === 'annual' ? 'annual' : 'monthly',
                      } : old)}
                      options={[{ value: 'monthly', label: 'Mensal' }, { value: 'annual', label: 'Anual' }]}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="exemption-restore-due">Dia de vencimento</Label>
                    <Input id="exemption-restore-due" type="number" min={1} max={31} value={confirmacaoIsencao.due_day} onChange={(event) => setConfirmacaoIsencao((old) => old ? { ...old, due_day: Number(event.target.value) || 1 } : old)} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="exemption-restore-users">Limite de operadores</Label>
                    <Input id="exemption-restore-users" type="number" min={1} value={confirmacaoIsencao.max_users} onChange={(event) => setConfirmacaoIsencao((old) => old ? { ...old, max_users: Number(event.target.value) || 1 } : old)} />
                  </div>
                </div>
              </>
            ) : (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
                Valor contratado: <strong>R$ 0,00</strong> · ciclo: <strong>Isento / parceria</strong> · vencimento: <strong>não aplicável</strong>.
                <p className="mt-1 text-xs">O limite de operadores e as anotações confidenciais serão preservados.</p>
              </div>
            )}
            {editMutation.isError ? (
              <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
                {editMutation.error instanceof Error ? editMutation.error.message : 'Não foi possível atualizar a isenção.'}
              </p>
            ) : null}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" disabled={editMutation.isPending} onClick={() => setConfirmacaoIsencao(null)}>Cancelar</Button>
              <Button
                type="button"
                disabled={editMutation.isPending || (confirmacaoIsencao.action === 'restore' && (
                  confirmacaoIsencao.monthly_fee <= 0
                  || confirmacaoIsencao.billing_cycle === 'exempt'
                  || confirmacaoIsencao.plan_name.trim().length < 2
                  || confirmacaoIsencao.due_day < 1
                  || confirmacaoIsencao.due_day > 31
                  || confirmacaoIsencao.max_users < 1
                ))}
                onClick={confirmarAlteracaoIsencao}
              >
                {editMutation.isPending ? 'Salvando…' : confirmacaoIsencao.action === 'grant' ? 'Confirmar isenção' : 'Confirmar retorno à cobrança'}
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <div className="mb-5"><MasterPlansPanel /></div>
      <Card className="mb-5"><CardHeader className="flex flex-row items-center justify-between gap-3"><div><CardTitle className="flex items-center gap-2"><CreditCard className="h-4 w-4"/> Dados de cobrança Pix</CardTitle><p className="text-sm text-muted-foreground">Dados globais usados apenas nas mensagens copiadas pelo Master. Não inicia cobranças nem confirma pagamentos.</p></div><Button type="button" size="sm" variant="outline" onClick={()=>setPixConfigAberta(true)}>Configurar dados</Button></CardHeader><CardContent className="flex flex-wrap gap-x-5 gap-y-2 text-sm"><span><strong>Beneficiário:</strong> {pixSettings.data?.recipient_name||'Não configurado'}</span><span><strong>Chave Pix:</strong> {pixSettings.data?.pix_key?'Configurada':'Não configurada'}</span><span><strong>Banco:</strong> {pixSettings.data?.bank_name||'Não informado'}</span><span><strong>Contato:</strong> {pixSettings.data?.billing_contact||'Não informado'}</span></CardContent></Card>
      <MasterCommercialSimulator />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.2fr_0.8fr]">
        <Card>
          <CardHeader>
            <CardTitle>Organizações cadastradas</CardTitle>
            <p className="text-sm text-muted-foreground">Gerencie clientes públicos e privados, planos, licenças e situação de cada contrato. Os dados operacionais permanecem isolados por organização.</p>
          </CardHeader>
          <CardContent>
            <div className="mb-3 grid grid-cols-1 gap-2 md:grid-cols-2">
              <Input
                value={buscaOrganizacao}
                onChange={(event) => setBuscaOrganizacao(event.target.value)}
                placeholder="Buscar por organização, cidade ou plano"
                aria-label="Buscar organizações"
              />
              <Select
                value={filtroTipo}
                onValueChange={(value) => setFiltroTipo(value === 'public' || value === 'private' ? value : 'all')}
                options={[
                  { value: 'all', label: 'Todos os tipos' },
                  ...TIPOS_ORGANIZACAO,
                ]}
              />
            </div>
            <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filtros comerciais das organizações">
              {FILTROS_COMERCIAIS.map((filter) => (
                <button
                  key={filter.value}
                  type="button"
                  aria-pressed={filtroComercial === filter.value}
                  onClick={() => setFiltroComercial(filter.value)}
                  className={filtroComercial === filter.value
                    ? 'rounded-full bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground shadow-sm'
                    : 'rounded-full border border-border bg-card px-3 py-2 text-xs font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground'}
                >
                  {filter.label}
                </button>
              ))}
            </div>
            <p className="mb-3 text-xs text-muted-foreground">Exibindo {itensFiltrados.length} de {itens.length} organizações cadastradas.</p>
             <p className="mb-3 text-[11px] text-muted-foreground">Régua estimada pelo calendário do contrato; pagamentos recebidos não são conciliados automaticamente.</p>
            {organizations.isLoading ? <ListaSkeleton linhas={5} /> : null}
            {organizations.isError ? (
              <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
                {organizations.error instanceof Error ? organizations.error.message : 'Não foi possível carregar as organizações.'}
              </p>
            ) : null}
            {!organizations.isLoading && !organizations.isError && itensFiltrados.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">Nenhuma organização corresponde aos filtros. Ajuste a busca ou cadastre um novo cliente.</p>
            ) : null}
            {itens.length > 0 ? (
              <div className="divide-y divide-border">
                {itensFiltrados.map((item) => (
                  <div key={item.id} className="flex flex-wrap items-center gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{item.name}</p>
                      <p className="text-xs text-muted-foreground">{item.acronym || 'Sem sigla'} · {item.city || 'Município não informado'}{item.state ? ` / ${item.state}` : ''} · {item.slug}</p>
                      <p className="text-xs text-muted-foreground">Criada em {new Date(item.created_at).toLocaleDateString('pt-BR')}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{resumoOrganizacao(item.id)}</p>
                      {item.onboarding?<div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                        <Badge className={item.onboarding.status==='operational'?'bg-emerald-50 text-emerald-800 ring-emerald-200':'bg-amber-50 text-amber-800 ring-amber-200'}>{item.onboarding.status==='operational'?'Operacional':'Em Implantação'}</Badge>
                        <span className="text-muted-foreground">{item.onboarding.completedCount}/{item.onboarding.totalSteps} etapas concluídas</span>
                      </div>:null}
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <Badge className={item.organization_type === 'private' ? 'bg-violet-50 text-violet-800 ring-violet-200' : 'bg-sky-50 text-sky-800 ring-sky-200'}>
                          {item.organization_type === 'private' ? 'Empresa privada' : 'Órgão público'}
                        </Badge>
                        <Badge>Plano {item.plan_name ?? 'Padrão Municipal'}</Badge>
                        <span className="text-xs text-muted-foreground">
                          {isOrganizationExempt(normalizarCiclo(item.billing_cycle), Number(item.monthly_fee ?? 0))
                            ? 'Sem faturamento'
                            : `${formatarMoeda(Number(item.monthly_fee ?? 0))}${descricaoCiclo(normalizarCiclo(item.billing_cycle))}${item.due_day ? ` · Venc. dia ${item.due_day}` : ''}`}
                        </span>
                        {(() => {
                          const exempt = isOrganizationExempt(normalizarCiclo(item.billing_cycle), Number(item.monthly_fee ?? 0));
                          const billing = statusVencimentoOrganizacao(Number(item.due_day ?? 0), normalizarCiclo(item.billing_cycle), Number(item.monthly_fee ?? 0));
                          return exempt
                            ? <Badge title={billing.explicacao} className="bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300"><ShieldCheck className="mr-1 h-3.5 w-3.5" />Isento / Parceria (Acesso Livre)</Badge>
                            : <Badge title={billing.explicacao} className={billing.classe}>{billing.rotulo}</Badge>;
                        })()}
                      </div>
                      {item.contract_notes?.trim() ? (
                        <details className="mt-2 rounded-lg border border-amber-200/70 bg-amber-50/50 p-2 text-xs dark:border-amber-900/60 dark:bg-amber-950/20">
                          <summary className="flex cursor-pointer list-none items-center gap-1.5 font-semibold text-amber-900 dark:text-amber-200">
                            <StickyNote className="h-3.5 w-3.5" /> Anotações confidenciais do Master
                          </summary>
                          <p className="mt-2 whitespace-pre-wrap leading-5 text-amber-950/90 dark:text-amber-100/90">{item.contract_notes}</p>
                          <p className="mt-1 text-[10px] text-amber-800/80 dark:text-amber-300/80">Campo privado do Master Global.</p>
                        </details>
                      ) : null}
                      {(() => {
                        const metric = indicadores.find((entry) => entry.organization_id === item.id);
                        const ativos = Number(metric?.active_users ?? 0);
                        const limite = Math.max(1, Number(item.max_users ?? 20));
                        const percentual = Math.round((ativos / limite) * 100);
                        const proximoLimite = ativos >= limite * 0.9;
                        return (
                          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                            <span className="text-muted-foreground">{numero(ativos)} / {numero(limite)} usuários ({numero(percentual)}% em uso)</span>
                            <Badge className={ativos >= limite ? 'bg-rose-50 text-rose-700 ring-rose-200' : proximoLimite ? 'bg-amber-50 text-amber-800 ring-amber-200' : 'bg-emerald-50 text-emerald-700 ring-emerald-200'}>
                              {ativos >= limite ? 'Limite atingido' : proximoLimite ? 'Próximo do limite' : 'Dentro do plano'}
                            </Badge>
                          </div>
                        );
                      })()}
                    </div>
                    <div className="flex max-w-full shrink-0 flex-wrap items-center justify-end gap-2">
                      <Button type="button" size="sm" variant="outline" disabled={item.status!=='active'||Number(item.monthly_fee??0)<=0||normalizarCiclo(item.billing_cycle)==='exempt'||!pixSettings.data?.pix_key||!pixSettings.data?.recipient_name} onClick={async()=>{
                        const p=pixSettings.data;const message=[`Assunto: cobrança CADvisita.app — ${item.name}`,'','Prezados(as),',`Segue a cobrança da ${item.billing_cycle==='annual'?'anuidade':'mensalidade'} do plano ${item.plan_name??'contratado'} do CADvisita.app.`,`Valor: ${formatarMoeda(Number(item.monthly_fee??0))}.`,`Vencimento contratual: dia ${item.due_day??'não informado'}${item.billing_cycle==='annual'?' (ciclo anual; confirmar mês no contrato)':''}.`,`Organização: ${item.name}.`,'',`Beneficiário: ${p?.recipient_name??''}`,p?.recipient_document?`CPF/CNPJ: ${p.recipient_document}`:'',`Chave Pix: ${p?.pix_key??''}`,p?.bank_name?`Banco: ${p.bank_name}`:'',p?.bank_branch?`Agência: ${p.bank_branch}`:'',p?.bank_account?`Conta: ${p.bank_account}`:'',p?.billing_contact?`Enviar comprovante para: ${p.billing_contact}`:'','','Após o pagamento, encaminhe o comprovante para conferência. Esta mensagem é apenas um aviso de cobrança; não representa confirmação de pagamento.'].filter(Boolean).join('\n');
                        try{await navigator.clipboard.writeText(message);toast.success('Texto de cobrança copiado.');}catch{toast.error('Não foi possível acessar a área de transferência.');}
                      }}><Copy className="mr-1 h-4 w-4"/> Copiar cobrança Pix</Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={editMutation.isPending}
                        onClick={() => abrirConfirmacaoIsencao(
                          item,
                          isOrganizationExempt(normalizarCiclo(item.billing_cycle), Number(item.monthly_fee ?? 0)) ? 'restore' : 'grant',
                        )}
                      >
                        <ShieldCheck className="mr-1 h-4 w-4" />
                        {isOrganizationExempt(normalizarCiclo(item.billing_cycle), Number(item.monthly_fee ?? 0))
                          ? 'Retornar para Faturamento'
                          : 'Alternar Isenção'}
                      </Button>
                      <Badge className={item.status === 'active' ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-amber-50 text-amber-800 ring-amber-200'}>
                        {item.status === 'active' ? 'Ativa' : 'Suspensa'}
                      </Badge>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={item.status !== 'active' || adminMutation.isPending}
                        onClick={() => {
                          setCadastroAdmin({
                            organization_id: item.id,
                            organization_name: item.name,
                            admin_full_name: '',
                            admin_email: '',
                            admin_password: '',
                          });
                          adminMutation.reset();
                        }}
                        aria-label={`Cadastrar administrador em ${item.name}`}
                      >
                        <UserPlus className="mr-1 h-4 w-4" /> Administrador
                      </Button>
                      <Button type="button" size="sm" variant="outline" onClick={()=>setEdicaoModulos({organization_id:item.id,organization_name:item.name,module_igd_pbf:item.module_igd_pbf===true,module_field_gps:item.module_field_gps===true,module_cecad_import:item.module_cecad_import===true})}>Módulos</Button>
                      <Button type="button" size="sm" variant="outline" onClick={()=>setImplantacao({organization_id:item.id,organization_name:item.name,notes:item.onboarding_notes??'',onboarding:item.onboarding})}>Implantação</Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setEdicao({
                          id: item.id,
                          name: item.name,
                          organization_type: normalizarTipoOrganizacao(item.organization_type),
                          plan_id: item.plan_id ?? null,
                          acronym: item.acronym ?? '',
                          city: item.city ?? '',
                          state: item.state ?? '',
                          plan_name: item.plan_name ?? 'Padrão Municipal',
                          monthly_fee: Number(item.monthly_fee ?? 0),
                          billing_cycle: normalizarCiclo(item.billing_cycle),
                          due_day: Number(item.due_day ?? 10),
                          max_users: Number(item.max_users ?? 20),
                          contract_notes: item.contract_notes ?? '',
                          logo_url: item.logo_url ?? '',
                        })}
                        aria-label={`Editar ${item.name}`}
                      >
                        <Pencil className="mr-1 h-4 w-4" /> Editar
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={statusMutation.isPending || editMutation.isPending}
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
            <p className="text-sm text-muted-foreground">Cadastre uma organização pública ou privada e seu primeiro administrador.</p>
            {hasDraft ? <p role="status" className="mt-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-800 dark:border-sky-900 dark:bg-sky-950/30 dark:text-sky-200">Rascunho preservado. Você pode navegar pelo sistema e voltar sem perder os dados preenchidos.</p> : null}
          </CardHeader>
          <CardContent>
            <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); if (passoCadastro < 3) { setPassoCadastro((step) => (step === 1 ? 2 : 3)); return; } setNotice(''); createMutation.mutate(form); }}>
              <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground"><Badge className={passoCadastro === 1 ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}>1 · Institucional</Badge><Badge className={passoCadastro === 2 ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}>2 · Plano e comercial</Badge><Badge className={passoCadastro === 3 ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}>3 · Administrador</Badge></div>
              {passoCadastro === 1 ? <div className="space-y-3">
              <div className="space-y-1">
                <Label>Tipo de organização</Label>
                <Select
                  value={form.organization_type}
                  onValueChange={(value) => {
                    const nextType = normalizarTipoOrganizacao(value);
                    setForm((old) => ({ ...old, organization_type: nextType, plan_id: null, plan_name: 'Personalizado' }));
                  }}
                  options={TIPOS_ORGANIZACAO}
                />
                <p className="text-xs text-muted-foreground">Escolha o perfil do cliente para carregar as opções de plano correspondentes.</p>
              </div>
              <div className="space-y-1">
                <Label htmlFor="org-name">{form.organization_type === 'public' ? 'Nome do órgão público / Prefeitura' : 'Razão social da empresa'}</Label>
                <Input id="org-name" value={form.name} onChange={(e) => atualizar('name', e.target.value)} required minLength={3} maxLength={160} placeholder={form.organization_type === 'public' ? 'Ex.: Prefeitura Municipal de ...' : 'Ex.: Empresa Exemplo Ltda.'} />
              </div>
              {form.organization_type === 'public' ? (
                <div className="space-y-1">
                  <Label htmlFor="org-cnpj">CNPJ da prefeitura (opcional)</Label>
                  <Input
                    id="org-cnpj"
                    value={form.prefeitura_cnpj}
                    onChange={(event) => setForm((current) => ({ ...current, prefeitura_cnpj: event.target.value.replace(/\D/g, '').slice(0, 14) }))}
                    inputMode="numeric"
                    maxLength={14}
                    placeholder="Somente números"
                  />
                </div>
              ) : null}
              <div className="space-y-1">
                <Label htmlFor="org-slug">Identificador</Label>
                <Input id="org-slug" value={slugAtual} readOnly />
                <p className="text-xs text-muted-foreground">Gerado automaticamente a partir do nome; deve ser único.</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1"><Label htmlFor="org-acronym">'Sigla ou identificação curta'</Label><Input id="org-acronym" value={form.acronym} onChange={(e) => atualizar('acronym', e.target.value)} maxLength={24} /></div>
                <div className="space-y-1"><Label htmlFor="org-state">UF</Label><Input id="org-state" value={form.state} onChange={(e) => atualizar('state', e.target.value.toUpperCase())} maxLength={2} minLength={2} required /></div>
              </div>
              <div className="space-y-1"><Label htmlFor="org-city">Município</Label><Input id="org-city" value={form.city} onChange={(e) => atualizar('city', e.target.value)} maxLength={120} /></div>
              <div className="space-y-2 border-t border-border pt-3">
                <Label>Brasão oficial</Label>
                <OrganizationLogoField idPrefix="org-logo" value={form.logo_url} onChange={(logo_url) => atualizar('logo_url', logo_url)} />
              </div>
                <label className="flex items-start gap-2 rounded-lg border border-border p-3 text-sm">
                  <input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand-600" checked={form.seed_default_neighborhoods} onChange={(event) => atualizar('seed_default_neighborhoods', event.target.checked)} />
                  <span><strong>Inserir bairros iniciais sugeridos</strong><span className="mt-0.5 block text-xs text-muted-foreground">Centro, Zona Rural, Cidade Nova, Aeroporto, São José, Santa Terezinha e Nova Esperança. São sugestões editáveis, não uma lista oficial do município.</span></span>
                </label>
              </div> : null}
              {passoCadastro === 2 ? <div className="border-t border-border pt-3">
                <p className="mb-2 flex items-center gap-2 text-sm font-semibold"><ShieldCheck className="h-4 w-4" /> Plano e condições comerciais</p>
                <div className="space-y-1">
                  <Label>Plano do catálogo</Label>
                  <Select
                    value={form.plan_id ?? '__custom__'}
                    onValueChange={(value) => {
                      if (value === '__custom__') {
                        setForm((old) => ({ ...old, plan_id: null, plan_name: old.plan_name || 'Personalizado' }));
                        return;
                      }
                      const selectedPlan = (planCatalog.data ?? []).find((plan) => plan.id === value);
                      if (selectedPlan) setForm((old) => ({ ...old, ...camposDoPlano(selectedPlan) }));
                    }}
                    options={opcoesPlano(form.organization_type, planCatalog.data ?? [], form.plan_id)}
                  />
                  {form.plan_id === null ? (
                    <Input id="org-plan-name" value={form.plan_name} onChange={(event) => atualizar('plan_name', event.target.value)} minLength={2} maxLength={60} required placeholder="Nome do plano personalizado" />
                  ) : (
                    <p className="text-xs text-muted-foreground">Condições preenchidas pelo catálogo. Ajustes feitos abaixo serão específicos deste contrato.</p>
                  )}
                  <p className="text-xs text-muted-foreground">Ainda não há plano? Cadastre um na Central de Planos acima.</p>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <div className="space-y-1"><Label htmlFor="org-monthly-fee">Valor contratado (R$)</Label><Input id="org-monthly-fee" type="number" inputMode="decimal" min={0} max={99999999.99} step="0.01" value={form.monthly_fee} onChange={(event) => atualizar('monthly_fee', Number(event.target.value) || 0)} disabled={form.billing_cycle === 'exempt'} /><p className="text-xs text-muted-foreground">{form.billing_cycle === 'annual' ? 'Valor da anuidade' : form.billing_cycle === 'exempt' ? 'Sem cobrança' : 'Valor mensal'}</p></div>
                  <div className="space-y-1"><Label htmlFor="org-billing-cycle">Ciclo de cobrança</Label><Select value={form.billing_cycle} onValueChange={(value) => setForm((old) => ({ ...old, billing_cycle: normalizarCiclo(value), monthly_fee: value === 'exempt' ? 0 : old.monthly_fee }))} options={CICLOS_COBRANCA} /></div>
                  <div className="space-y-1"><Label htmlFor="org-due-day">Dia do vencimento</Label><Input id="org-due-day" type="number" min={1} max={31} step={1} value={form.due_day} onChange={(event) => atualizar('due_day', Number(event.target.value) || 1)} required /></div>
                  <div className="space-y-1"><Label htmlFor="org-max-users">Limite de operadores</Label><Input id="org-max-users" type="number" min={1} step={1} value={form.max_users} onChange={(event) => atualizar('max_users', Number(event.target.value) || 1)} required /></div>
                </div>
                <div className="mt-3 space-y-1">
                  <Label htmlFor="org-contract-notes">Anotações Confidenciais do Master</Label>
                  <Textarea
                    id="org-contract-notes"
                    value={form.contract_notes}
                    onChange={(event) => atualizar('contract_notes', event.target.value)}
                    rows={3}
                    maxLength={4000}
                    placeholder="Ex.: Condições especiais acordadas com a gestão municipal."
                  />
                  <p className="text-xs text-amber-800 dark:text-amber-300">Visível somente para o Master Global. Ninguém do município tem acesso a este campo.</p>
                </div>
              </div> : null}
              {passoCadastro === 3 ? <div className="border-t border-border pt-3">
                <p className="mb-2 flex items-center gap-2 text-sm font-semibold"><ShieldCheck className="h-4 w-4" /> Primeiro administrador da organização</p>
                <div className="space-y-1"><Label htmlFor="admin-name">Nome completo</Label><Input id="admin-name" value={form.admin_full_name} onChange={(e) => atualizar('admin_full_name', e.target.value)} required minLength={3} maxLength={160} /></div>
                <div className="mt-3 space-y-1"><Label htmlFor="admin-email">E-mail de acesso</Label><Input id="admin-email" type="email" value={form.admin_email} onChange={(e) => atualizar('admin_email', e.target.value)} required /></div>
                <div className="mt-3 space-y-1"><Label htmlFor="admin-password">Senha inicial</Label><Input id="admin-password" type="password" value={form.admin_password} onChange={(e) => atualizar('admin_password', e.target.value)} required minLength={12} autoComplete="new-password" /><p className="text-xs text-muted-foreground">Mínimo de 12 caracteres. A senha não é armazenada no cadastro da organização.</p></div>
              </div> : null}
              {notice ? <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p> : null}
              {createMutation.isError ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{createMutation.error instanceof Error ? createMutation.error.message : 'Falha ao criar organização.'}</p> : null}
              {statusMutation.isError ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{statusMutation.error instanceof Error ? statusMutation.error.message : 'Falha ao atualizar a organização.'}</p> : null}
              <div className="flex flex-wrap justify-between gap-2">
                <Button type="button" variant="outline" disabled={passoCadastro === 1 || createMutation.isPending} onClick={() => setPassoCadastro((step) => (step === 3 ? 2 : 1))}>Voltar</Button>
                {passoCadastro < 3 ? (
                  <Button type="button" className="ml-auto" disabled={(passoCadastro === 1 && (form.name.trim().length < 3 || form.state.trim().length !== 2)) || (passoCadastro === 2 && (form.plan_name.trim().length < 2 || form.due_day < 1 || form.due_day > 31 || form.max_users < 1))} onClick={() => setPassoCadastro((step) => (step === 1 ? 2 : 3))}>Continuar</Button>
                ) : (
                  <Button type="submit" className="ml-auto" disabled={createMutation.isPending || editMutation.isPending || statusMutation.isPending || !slugAtual || form.admin_full_name.trim().length < 3 || !form.admin_email.includes('@') || form.admin_password.length < 12}>
                    {createMutation.isPending ? 'Criando organização…' : 'Criar organização e administrador'}
                  </Button>
                )}
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
