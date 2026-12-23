import { useEffect, useMemo, useState } from 'react';
import { Link } from '@/lib/cad-navigation';
import { toast } from 'sonner';
import * as api from '@/cad/features/api';
import {
  CalendarPlus,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock,
  MapPin,
  RefreshCw,
  Search,
  UserRound,
  XCircle,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  Label,
  ListaSkeleton,
  Modal,
  Select,
  Textarea,
} from '@/cad/components/ui';
import { PageHeader } from '@/cad/components/PageHeader';
import { AbrirMapaLink, AvisarAgendamentoLink } from '@/cad/components/QuickActions';
import { TempoEsperaBadge } from '@/cad/components/StatusBadges';
import { useAuth } from '@/cad/features/auth/AuthProvider';
import {
  useAppointments,
  useAssignCase,
  useCases,
  useCitizens,
  useCreateAppointment,
  useCreateCase,
  useLookups,
  useNeighborhoods,
  useTeam,
  useUpdateAppointment,
} from '@/cad/features/hooks';
import { APPOINTMENT_STATUS_LABEL, CASE_TYPES, CASE_TYPE_LABEL, STREET_TYPES } from '@/cad/lib/constants';
import { cn, formatarCpf, formatarData, formatarTelefone, hojeISO } from '@/cad/lib/utils';
import type { Appointment, CaseType, Citizen, ServiceCase } from '@/cad/lib/types';

const AMANHA = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  const fuso = new Date(d.getTime() - d.getTimezoneOffset() * 60_000);
  return fuso.toISOString().slice(0, 10);
};

export function AgendaPage() {
  const { canManage, role, sessao } = useAuth();
  const { data: equipe } = useTeam();
  const { data: horarios } = useLookups('appointment_time');
  const { data: bairros = [] } = useNeighborhoods();
  const [data, setData] = useState<string>(hojeISO());
  const [entrevistador, setEntrevistador] = useState('todos');
  const [bairro, setBairro] = useState('todos');
  const [busca, setBusca] = useState('');
  const [buscaAplicada, setBuscaAplicada] = useState('');
  const [novoAberto, setNovoAberto] = useState(false);
  const [reagendar, setReagendar] = useState<Appointment | null>(null);
  const [semDataParaAgendar, setSemDataParaAgendar] = useState<Appointment | null>(null);
  const [dataConfirmada, setDataConfirmada] = useState('');
  const [limitesPorDia, setLimitesPorDia] = useState<Record<string, number>>({});
  const meuEntrevistador = useMemo(
    () => (equipe ?? []).find((m) => m.profile_id === sessao?.user.id) ?? null,
    [equipe, sessao?.user.id],
  );
  const podeAgendar = canManage || role === 'recepcao';
  const podeAtuarNoAgendamento = (agendamento: Appointment) =>
    canManage
    || role === 'recepcao'
    || (role === 'entrevistador' && Boolean(meuEntrevistador && agendamento.assigned_to === meuEntrevistador.id));
  const [modoModalAgenda, setModoModalAgenda] = useState<'selecionar' | 'novo'>('selecionar');
  const [buscaCidadaoNovo, setBuscaCidadaoNovo] = useState('');
  const [cidadaoSelecionado, setCidadaoSelecionado] = useState<Citizen | null>(null);
  const [novoTipoCaso, setNovoTipoCaso] = useState<CaseType>('inclusao');
  const [dadosCidadaoNovo, setDadosCidadaoNovo] = useState({
    full_name: '',
    cpf: '',
    nis: '',
    birth_date: '',
    mobile: '',
    phone: '',
    street_type: '',
    street: '',
    number: '',
    complement: '',
    neighborhood: '',
  });

  useEffect(() => {
    const t = window.setTimeout(() => setBuscaAplicada(busca), 250);
    return () => window.clearTimeout(t);
  }, [busca]);

  const { data: agendamentos, isLoading, isError, error } = useAppointments({
    date: data || undefined,
    interviewer_id: entrevistador,
    search: buscaAplicada,
    neighborhood: bairro === 'todos' ? undefined : bairro,
  });
  const criar = useCreateAppointment();
  const criarCaso = useCreateCase();
  const atualizar = useUpdateAppointment();
  const atribuir = useAssignCase();
  const { data: cidadaosEncontrados } = useCitizens(buscaCidadaoNovo, 1, 8);

  const [form, setForm] = useState({
    case_type: 'inclusao' as CaseType | 'todos',
    buscaCaso: '',
    case_id: '',
    scheduled_date: hojeISO(),
    scheduled_time: '',
    assigned_to: '',
    notes: '',
  });
  const [formReagendar, setFormReagendar] = useState({
    scheduled_date: hojeISO(),
    scheduled_time: '',
    assigned_to: '',
  });

  const [buscaCasoAplicada, setBuscaCasoAplicada] = useState('');
  useEffect(() => {
    const timer = window.setTimeout(() => setBuscaCasoAplicada(form.buscaCaso), 250);
    return () => window.clearTimeout(timer);
  }, [form.buscaCaso]);

  const { data: casos, isFetching: carregandoCasos } = useCases({
    page: 1,
    page_size: 40,
    include_deleted: false,
    case_type: form.case_type,
    visit_statuses: ['agendado', 'pendente', 'reagendado', 'nao_realizado'],
    appointment_date_before: form.scheduled_date || data,
    search: buscaCasoAplicada,
  }, novoAberto && modoModalAgenda === 'selecionar');

  const agrupado = useMemo(() => {
    const mapa = new Map<string, Appointment[]>();
    (agendamentos ?? []).forEach((a) => {
      const chave = a.scheduled_date ?? 'Sem data';
      mapa.set(chave, [...(mapa.get(chave) ?? []), a]);
    });
    return Array.from(mapa.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [agendamentos]);

  const distribuicao = useMemo(() => {
    const mapa = new Map<string, { nome: string; total: number; pendentes: number; realizadas: number }>();
    (agendamentos ?? []).forEach((a) => {
      const nome = a.member?.full_name ?? 'Em aberto (sem responsável)';
      const atual = mapa.get(nome) ?? { nome, total: 0, pendentes: 0, realizadas: 0 };
      atual.total += 1;
      if (a.status === 'agendado' || a.status === 'reagendado') atual.pendentes += 1;
      if (a.status === 'realizado') atual.realizadas += 1;
      mapa.set(nome, atual);
    });
    return Array.from(mapa.values()).sort((a, b) => b.total - a.total);
  }, [agendamentos]);

  // A consulta já chega filtrada/paginada pelo PostgreSQL; não filtra milhares de casos no navegador.
  const casosDoTipo = carregandoCasos ? [] : casos?.items ?? [];
  const opcoesCasos = useMemo(() => casosDoTipo.map((c) => ({
    value: c.id,
    label: `${c.protocol} · ${c.citizen?.full_name ?? 'Cidadão'}${c.citizen?.cpf ? ` · ${formatarCpf(c.citizen.cpf)}` : ''}`,
  })), [casosDoTipo]);

  const opcoesEntrevistadores = (equipe ?? []).filter((m) => m.active).map((m) => ({ value: m.id, label: `${m.full_name}${m.role_title ? ` · ${m.role_title}` : ''}` }));
  const opcoesHorario = (horarios?.length ? horarios : ['08:00', '09:00', '10:00', '14:00', '15:00'].map((h) => ({ value: h, label: h }))).map((h) => ({ value: h.value, label: h.label }));

  async function criarAgendamento() {
    if (!form.case_id || !form.scheduled_date) return;
    await criar.mutateAsync({
      case_id: form.case_id,
      scheduled_date: form.scheduled_date,
      scheduled_time: form.scheduled_time || undefined,
      assigned_to: form.assigned_to || undefined,
      notes: form.notes || undefined,
    });
    setNovoAberto(false);
    setForm({
      case_type: form.case_type,
      buscaCaso: '',
      case_id: '',
      scheduled_date: form.scheduled_date,
      scheduled_time: '',
      assigned_to: '',
      notes: '',
    });
  }

  async function selecionarCidadaoParaNovoCaso(cidadao: Citizen) {
    setCidadaoSelecionado(cidadao);
    setBuscaCidadaoNovo('');
    try {
      const endereco = await api.getCitizenCurrentAddress(cidadao.id);
      setDadosCidadaoNovo({
        full_name: cidadao.full_name ?? '',
        cpf: cidadao.cpf ?? '',
        nis: cidadao.nis ?? '',
        birth_date: cidadao.birth_date ?? '',
        mobile: cidadao.mobile ?? '',
        phone: cidadao.phone ?? '',
        street_type: endereco?.street_type ?? '',
        street: endereco?.street ?? '',
        number: endereco?.number ?? '',
        complement: endereco?.complement ?? '',
        neighborhood: endereco?.neighborhood ?? '',
      });
    } catch {
      toast.warning('Não foi possível carregar o endereço atual. Confira os dados antes de salvar.');
      setDadosCidadaoNovo((atual) => ({
        ...atual,
        full_name: cidadao.full_name ?? '',
        cpf: cidadao.cpf ?? '',
        nis: cidadao.nis ?? '',
        birth_date: cidadao.birth_date ?? '',
        mobile: cidadao.mobile ?? '',
        phone: cidadao.phone ?? '',
      }));
    }
  }

  function limparCidadaoSelecionado() {
    setCidadaoSelecionado(null);
    setBuscaCidadaoNovo('');
    setDadosCidadaoNovo({
      full_name: '',
      cpf: '',
      nis: '',
      birth_date: '',
      mobile: '',
      phone: '',
      street_type: '',
      street: '',
      number: '',
      complement: '',
      neighborhood: '',
    });
  }

  async function criarNovoAtendimentoAgenda() {
    if (!dadosCidadaoNovo.full_name.trim() || !form.scheduled_date) {
      toast.warning('Informe o nome do cidadão e a data do atendimento.');
      return;
    }
    try {
      await criarCaso.mutateAsync({
        ...(cidadaoSelecionado ? { citizen_id: cidadaoSelecionado.id } : {}),
        case_type: novoTipoCaso,
        full_name: dadosCidadaoNovo.full_name.trim(),
        cpf: dadosCidadaoNovo.cpf,
        nis: dadosCidadaoNovo.nis,
        birth_date: dadosCidadaoNovo.birth_date,
        mobile: dadosCidadaoNovo.mobile,
        phone: dadosCidadaoNovo.phone,
        street_type: dadosCidadaoNovo.street_type,
        street: dadosCidadaoNovo.street,
        number: dadosCidadaoNovo.number,
        complement: dadosCidadaoNovo.complement,
        neighborhood: dadosCidadaoNovo.neighborhood,
        appointment_date: form.scheduled_date,
        appointment_time: form.scheduled_time,
        situation: '',
        visit_status: 'agendado',
        observation: form.notes,
        result: '',
        result_detail: '',
        assigned_to: form.assigned_to,
        reception_id: '',
      });
      setData(form.scheduled_date);
      setNovoAberto(false);
      setModoModalAgenda('selecionar');
      setForm((atual) => ({
        ...atual,
        case_id: '',
        buscaCaso: '',
        scheduled_time: '',
        assigned_to: '',
        notes: '',
      }));
      limparCidadaoSelecionado();
    } catch {
      // A mutation apresenta a mensagem de erro.
    }
  }

  async function confirmarReagendamento() {
    if (!reagendar || !formReagendar.scheduled_date) return;
    await atualizar.mutateAsync({ id: reagendar.id, dados: { status: 'reagendado' } });
    await criar.mutateAsync({
      case_id: reagendar.case_id,
      scheduled_date: formReagendar.scheduled_date,
      scheduled_time: formReagendar.scheduled_time || undefined,
      assigned_to: formReagendar.assigned_to || reagendar.assigned_to || undefined,
    });
    setReagendar(null);
  }

  async function confirmarDataPendente() {
    if (!semDataParaAgendar || !dataConfirmada) return;
    await atualizar.mutateAsync({
      id: semDataParaAgendar.id,
      dados: { scheduled_date: dataConfirmada },
    });
    setSemDataParaAgendar(null);
    setDataConfirmada('');
  }

  const casoSelecionado = (casos?.items ?? []).find((c) => c.id === form.case_id) as ServiceCase | undefined;

  return (
    <>
      <PageHeader
        titulo="Agenda de visitas"
        descricao="Crie compromissos de visita (ordens de serviço). O entrevistador pode ficar em aberto e ser atribuído depois."
        acoes={
          podeAgendar ? (
            <Button onClick={() => {
              setModoModalAgenda('selecionar');
              limparCidadaoSelecionado();
              setBuscaCidadaoNovo('');
              setForm((atual) => ({
                ...atual,
                case_id: '',
                buscaCaso: '',
                scheduled_date: data || hojeISO(),
                scheduled_time: '',
                assigned_to: '',
                notes: '',
              }));
              setNovoAberto(true);
            }}>
              <CalendarPlus className="h-4 w-4" /> Agendar visita
            </Button>
          ) : null
        }
      />

      {role === 'entrevistador' && !meuEntrevistador ? (
        <Card className="mb-4 border-amber-300">
          <CardContent className="p-3 text-sm text-amber-800">
            Seu login ainda não está vinculado a um integrante da equipe. A gestão precisa fazer esse vínculo antes de liberar operações de campo.
          </CardContent>
        </Card>
      ) : null}

      <Card className="mb-4">
        <CardContent className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar cidadão ou protocolo…" className="pl-9" aria-label="Buscar agendamentos" />
          </div>
          <Input type="date" value={data} onChange={(e) => setData(e.target.value)} aria-label="Filtrar por data" />
          <Select
            aria-label="Filtrar por entrevistador"
            value={role === 'entrevistador' ? (meuEntrevistador?.id ?? '__sem_vinculo__') : entrevistador}
            onValueChange={setEntrevistador}
            disabled={role === 'entrevistador'}
            options={role === 'entrevistador'
              ? (meuEntrevistador ? [{ value: meuEntrevistador.id, label: meuEntrevistador.full_name }] : [{ value: '__sem_vinculo__', label: 'Conta ainda sem vínculo na equipe' }])
              : [
                  { value: 'todos', label: 'Todos os responsáveis' },
                  { value: 'abertos', label: 'Apenas em aberto (sem responsável)' },
                  ...opcoesEntrevistadores,
                ]}
          />
          <Select
            aria-label="Filtrar por bairro"
            value={bairro}
            onValueChange={setBairro}
            options={[{ value: 'todos', label: 'Todos os bairros' }, ...bairros.map((item) => ({ value: item, label: item }))]}
          />
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setData(hojeISO())}>Hoje</Button>
            <Button variant="outline" size="sm" onClick={() => setData(AMANHA())}>Amanhã</Button>
            <Button variant="ghost" size="sm" onClick={() => setData('')}>Todos os dias</Button>
          </div>
        </CardContent>
      </Card>

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {distribuicao.slice(0, 6).map((d) => (
          <Card key={d.nome} className="p-3">
            <p className="truncate text-xs font-semibold text-muted-foreground">{d.nome}</p>
            <p className="mt-1 text-xl font-bold tabular-nums">{d.total}</p>
            <p className="text-[11px] text-muted-foreground">{d.pendentes} pendente(s) · {d.realizadas} realizada(s)</p>
          </Card>
        ))}
        {distribuicao.length === 0 ? (
          <Card className="col-span-full p-3 text-sm text-muted-foreground">Nenhum agendamento no filtro atual.</Card>
        ) : null}
      </div>

      {isError ? (
        <Card className="p-6 text-sm text-rose-700">{(error as Error).message}</Card>
      ) : isLoading ? (
        <Card><ListaSkeleton linhas={6} /></Card>
      ) : agrupado.length === 0 ? (
        <Card>
          <EmptyState
            icone={<CalendarDays className="h-5 w-5" />}
            titulo={data ? 'Nenhum agendamento nesta data' : 'Nenhum agendamento'}
            descricao="Escolha outra data, veja todos os dias ou crie um novo agendamento."
            acao={data ? <Button variant="outline" onClick={() => setData('')}>Ver todos os dias</Button> : undefined}
          />
        </Card>
      ) : (
        <div className="space-y-4">
          {agrupado.map(([dia, itens]) => {
            const limiteDia = limitesPorDia[dia] ?? 100;
            return (
            <Card key={dia}>
              <CardHeader className="flex-row items-center justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <CalendarDays className="h-4 w-4 text-brand-600" /> {dia === 'Sem data' ? 'Sem data — regularizar' : formatarData(dia)}
                  </CardTitle>
                  {dia === 'Sem data' ? (
                    <p className="mt-1 text-xs text-muted-foreground">
                      Registros preservados sem data válida. Informe uma data somente após confirmação com a família.
                    </p>
                  ) : null}
                </div>
                <Badge>{itens.length} agendamento(s)</Badge>
              </CardHeader>
              <CardContent className="divide-y divide-border">
                {itens.slice(0, limiteDia).map((a) => {
                  const semResponsavel = !a.member;
                  const semDataAberta = !a.scheduled_date
                    && (a.status === 'agendado' || a.status === 'reagendado')
                    && a.case_item?.visit_status !== 'realizado'
                    && a.case_item?.visit_status !== 'cancelado';
                  return (
                    <div key={a.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="mt-0.5 flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl bg-brand-50 text-xs font-bold text-brand-700 dark:bg-slate-800 dark:text-brand-300">
                          {a.scheduled_time?.slice(0, 2) ?? '--'}
                          <span className="text-[9px] font-medium">{a.scheduled_time?.slice(3, 5) ?? ''}</span>
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link to={`/casos/${a.case_id}`} className="truncate text-sm font-semibold hover:underline">
                              {a.case_item?.citizen?.full_name ?? 'Cidadão'}
                            </Link>
                            <Badge className={a.case_item?.case_type === 'inclusao' ? 'bg-brand-50 text-brand-700 ring-brand-200' : 'bg-accent-50 text-accent-700 ring-accent-200'}>
                              {a.case_item ? CASE_TYPE_LABEL[a.case_item.case_type] : ''}
                            </Badge>
                            {semResponsavel ? (
                              <Badge className="bg-amber-50 text-amber-700 ring-amber-200">
                                <UserRound className="mr-0.5 h-3 w-3" /> Em aberto
                              </Badge>
                            ) : null}
                            <TempoEsperaBadge
                              data={a.status === 'reagendado' ? a.updated_at : a.created_at}
                              visitStatus={a.status}
                              dataAgendamento={a.scheduled_date ? a.scheduled_date + 'T' + (a.scheduled_time || '00:00') + ':00' : null}
                              horarioAgendamento={a.scheduled_time}
                              somenteVencidosOuReagendados
                            />
                          </div>
                          {canManage ? (
                            <div className="mt-1 flex max-w-sm flex-wrap items-center gap-2">
                              <span className="text-xs text-muted-foreground">Entrevistador(a):</span>
                              <div className="min-w-[190px] flex-1">
                                <Select
                                  value={a.assigned_to ?? '__sem_entrevistador__'}
                                  onValueChange={(memberId) => atribuir.mutate({ id: a.case_id, memberId: memberId === '__sem_entrevistador__' ? null : memberId })}
                                  disabled={atribuir.isPending || a.status === 'realizado' || a.status === 'cancelado'}
                                  options={[
                                    { value: '__sem_entrevistador__', label: 'Sem entrevistador' },
                                    ...opcoesEntrevistadores,
                                  ]}
                                />
                              </div>
                            </div>
                          ) : (
                            <p className="text-xs text-muted-foreground">
                              {a.case_item?.protocol} · {a.member?.full_name ?? 'Sem responsável — qualquer entrevistador pode registrar'}
                            </p>
                          )}
                          {a.case_item?.address ? (
                            <div className="mt-1 text-xs text-muted-foreground">
                              <p className="flex items-center gap-1"><MapPin className="h-3 w-3" />
                                {[a.case_item.address.street_type, a.case_item.address.street, a.case_item.address.number, a.case_item.address.neighborhood].filter(Boolean).join(', ')}
                              </p>
                              {a.case_item.address.complement ? <p className="mt-0.5 font-semibold text-amber-700 dark:text-amber-300">Ponto de referência: {a.case_item.address.complement}</p> : null}
                              <AbrirMapaLink endereco={a.case_item.address} />
                            </div>
                          ) : null}
                          {a.case_item?.citizen?.mobile ? <p className="mt-0.5 text-xs text-muted-foreground">Celular / WhatsApp principal: {formatarTelefone(a.case_item.citizen.mobile)}</p> : null}
                          {a.case_item?.citizen?.phone ? <p className="text-xs text-muted-foreground">Telefone de recado: {formatarTelefone(a.case_item.citizen.phone)}</p> : null}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                        {a.scheduled_date ? (
                          <AvisarAgendamentoLink nome={a.case_item?.citizen?.full_name} celular={a.case_item?.citizen?.mobile} data={a.scheduled_date} horario={a.scheduled_time} status={a.status} />
                        ) : null}
                        <Badge
                          className={cn(
                            a.status === 'realizado' && 'bg-emerald-50 text-emerald-700 ring-emerald-200',
                            a.status === 'cancelado' && 'bg-rose-50 text-rose-700 ring-rose-200',
                            a.status === 'reagendado' && 'bg-violet-50 text-violet-700 ring-violet-200',
                            a.status === 'reagendado' && Boolean(a.scheduled_date && a.scheduled_date < hojeISO()) && 'border-destructive bg-destructive/10 text-destructive',
                          )}
                        >
                          {!a.scheduled_date && a.case_item?.visit_status === 'pendente'
                            ? 'Pendente · sem data'
                            : !a.scheduled_date
                              ? 'Sem data · a confirmar'
                              : APPOINTMENT_STATUS_LABEL[a.status]}
                        </Badge>
                        {a.status === 'reagendado' && Boolean(a.scheduled_date && a.scheduled_date < hojeISO()) ? <Badge className="bg-destructive/10 text-destructive ring-destructive/20">Fora do prazo</Badge> : null}
                        {semDataAberta && podeAtuarNoAgendamento(a) ? (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setSemDataParaAgendar(a);
                              setDataConfirmada('');
                            }}
                          >
                            <CalendarPlus className="h-3.5 w-3.5" /> Informar data
                          </Button>
                        ) : null}
                        {podeAtuarNoAgendamento(a) && !semDataAberta ? (
                          a.status !== 'realizado' && a.status !== 'cancelado' ? (
                            <>
                              <Button variant="outline" size="sm" onClick={() => atualizar.mutate({ id: a.id, dados: { status: 'realizado' } })}>
                                <CheckCircle2 className="h-3.5 w-3.5" /> Realizado
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setReagendar(a);
                                  setFormReagendar({
                                    scheduled_date: a.scheduled_date ?? hojeISO(),
                                    scheduled_time: a.scheduled_time ?? '',
                                    assigned_to: a.assigned_to ?? '',
                                  });
                                }}
                              >
                                <RefreshCw className="h-3.5 w-3.5" /> Reagendar
                              </Button>
                              <Button variant="ghost" size="sm" onClick={() => atualizar.mutate({ id: a.id, dados: { status: 'cancelado' } })}>
                                <XCircle className="h-3.5 w-3.5" /> Cancelar
                              </Button>
                            </>
                          ) : null
                        ) : null}
                      </div>
                    </div>
                  );
                })}
                {itens.length > limiteDia ? (
                  <div className="border-t border-border p-4">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setLimitesPorDia((atual) => ({
                        ...atual,
                        [dia]: Math.min((atual[dia] ?? 100) + 100, itens.length),
                      }))}
                    >
                      Mostrar mais {Math.min(100, itens.length - limiteDia)} registro(s)
                      {' '}({limiteDia} de {itens.length} exibidos)
                    </Button>
                  </div>
                ) : null}
              </CardContent>
            </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={novoAberto}
        title="Agendar visita (ordem de serviço)"
        description="Selecione um atendimento existente ou cadastre um novo cidadão e atendimento na mesma etapa."
        className="max-w-3xl"
        onOpenChange={(aberto) => {
          setNovoAberto(aberto);
          if (!aberto) {
            setModoModalAgenda('selecionar');
            limparCidadaoSelecionado();
            setBuscaCidadaoNovo('');
          }
        }}
      >
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2 rounded-xl bg-muted p-1">
            <Button
              type="button"
              size="sm"
              variant={modoModalAgenda === 'selecionar' ? 'default' : 'ghost'}
              onClick={() => setModoModalAgenda('selecionar')}
            >
              Selecionar Atendimento Aberto
            </Button>
            <Button
              type="button"
              size="sm"
              variant={modoModalAgenda === 'novo' ? 'default' : 'ghost'}
              onClick={() => setModoModalAgenda('novo')}
            >
              <CalendarPlus className="h-4 w-4" /> Criar Novo para esta Data
            </Button>
          </div>

          {modoModalAgenda === 'selecionar' ? (
          <>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Tipo de atendimento</Label>
              <Select
                value={form.case_type}
                onValueChange={(v) => setForm({ ...form, case_type: v as CaseType | 'todos', case_id: '' })}
                options={[
                  { value: 'todos', label: 'Todos os tipos' },
                  ...CASE_TYPES.map((t) => ({ value: t.value, label: t.label })),
                ]}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Data *</Label>
              <Input type="date" value={form.scheduled_date} onChange={(e) => setForm({ ...form, scheduled_date: e.target.value })} />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Atendimento (caso) *</Label>
            {carregandoCasos ? <p className="text-xs text-muted-foreground">Buscando atendimentos abertos no município…</p> : null}
            {!carregandoCasos && casosDoTipo.length === 0 ? <p className="text-xs text-muted-foreground">Nenhum atendimento em aberto encontrado até a data selecionada. Tente outro tipo ou termo de busca.</p> : null}
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={form.buscaCaso}
                onChange={(e) => setForm({ ...form, buscaCaso: e.target.value })}
                placeholder="Buscar por nome, CPF ou protocolo…"
                className="pl-9"
                aria-label="Buscar atendimento"
              />
            </div>
            <div className="max-h-52 overflow-y-auto rounded-xl border border-border">
              {opcoesCasos.length === 0 ? (
                <p className="px-3 py-3 text-sm text-muted-foreground">
                  Nenhum atendimento aberto deste tipo. {casosDoTipo.length === 0 ? 'Crie um novo atendimento primeiro.' : ''}
                </p>
              ) : (
                <ul className="divide-y divide-border">
                  {opcoesCasos.map((op) => (
                    <li key={op.value}>
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, case_id: op.value })}
                        className={cn(
                          'flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm hover:bg-muted',
                          form.case_id === op.value && 'bg-brand-50 dark:bg-slate-800',
                        )}
                      >
                        <ClipboardList className="h-4 w-4 shrink-0 text-brand-600" />
                        <span className="truncate">{op.label}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {casoSelecionado ? (
              <p className="text-xs text-muted-foreground">
                Selecionado: <strong>{casoSelecionado.citizen?.full_name}</strong> · {casoSelecionado.protocol}
                {casoSelecionado.address?.neighborhood ? ` · ${casoSelecionado.address.neighborhood}` : ''}
              </p>
            ) : null}
          </div>
          </>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Tipo de atendimento *</Label>
                  <Select
                    value={novoTipoCaso}
                    onValueChange={(valor) => setNovoTipoCaso(valor as CaseType)}
                    options={CASE_TYPES.map((tipo) => ({ value: tipo.value, label: tipo.label }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Data do atendimento *</Label>
                  <Input type="date" value={form.scheduled_date} onChange={(e) => setForm({ ...form, scheduled_date: e.target.value })} />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Buscar cidadão por nome ou CPF</Label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={buscaCidadaoNovo}
                    onChange={(e) => setBuscaCidadaoNovo(e.target.value)}
                    placeholder="Digite o nome ou CPF para localizar o cadastro…"
                    className="pl-9"
                    aria-label="Buscar cidadão para novo atendimento"
                  />
                </div>
                {buscaCidadaoNovo.trim().length >= 2 ? (
                  <div className="max-h-40 overflow-y-auto rounded-lg border border-border bg-card">
                    {(cidadaosEncontrados?.items ?? []).length === 0 ? (
                      <p className="px-3 py-2 text-xs text-muted-foreground">Nenhum cidadão encontrado. Preencha os dados abaixo para cadastrar um novo.</p>
                    ) : (
                      <ul className="divide-y divide-border">
                        {(cidadaosEncontrados?.items ?? []).map((cidadao) => (
                          <li key={cidadao.id}>
                            <button
                              type="button"
                              onClick={() => void selecionarCidadaoParaNovoCaso(cidadao)}
                              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted"
                            >
                              <UserRound className="h-4 w-4 shrink-0 text-brand-600" />
                              <span className="min-w-0 flex-1 truncate">
                                <strong>{cidadao.full_name}</strong> · CPF {formatarCpf(cidadao.cpf)}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ) : null}
              </div>

              {cidadaoSelecionado ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2 text-sm text-emerald-900">
                  <span><strong>{cidadaoSelecionado.full_name}</strong> · Cadastro existente selecionado</span>
                  <Button type="button" size="sm" variant="ghost" onClick={limparCidadaoSelecionado}>Trocar cidadão</Button>
                </div>
              ) : null}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Nome completo *</Label>
                  <Input
                    value={dadosCidadaoNovo.full_name}
                    readOnly={Boolean(cidadaoSelecionado)}
                    onChange={(e) => setDadosCidadaoNovo({ ...dadosCidadaoNovo, full_name: e.target.value })}
                    placeholder="Nome completo do cidadão"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>CPF</Label>
                  <Input
                    value={dadosCidadaoNovo.cpf}
                    readOnly={Boolean(cidadaoSelecionado)}
                    onChange={(e) => setDadosCidadaoNovo({ ...dadosCidadaoNovo, cpf: e.target.value })}
                    placeholder="000.000.000-00"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>NIS</Label>
                  <Input
                    value={dadosCidadaoNovo.nis}
                    readOnly={Boolean(cidadaoSelecionado)}
                    onChange={(e) => setDadosCidadaoNovo({ ...dadosCidadaoNovo, nis: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Data de nascimento</Label>
                  <Input
                    type="date"
                    value={dadosCidadaoNovo.birth_date}
                    readOnly={Boolean(cidadaoSelecionado)}
                    onChange={(e) => setDadosCidadaoNovo({ ...dadosCidadaoNovo, birth_date: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Celular / WhatsApp principal</Label>
                  <Input
                    value={dadosCidadaoNovo.mobile}
                    readOnly={Boolean(cidadaoSelecionado)}
                    onChange={(e) => setDadosCidadaoNovo({ ...dadosCidadaoNovo, mobile: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Telefone de recado</Label>
                  <Input
                    value={dadosCidadaoNovo.phone}
                    readOnly={Boolean(cidadaoSelecionado)}
                    onChange={(e) => setDadosCidadaoNovo({ ...dadosCidadaoNovo, phone: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Tipo de logradouro</Label>
                  <Select
                    value={dadosCidadaoNovo.street_type}
                    onValueChange={(valor) => setDadosCidadaoNovo({ ...dadosCidadaoNovo, street_type: valor })}
                    options={STREET_TYPES.map((tipo) => ({ value: tipo, label: tipo }))}
                    placeholder="Selecione…"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Bairro / comunidade</Label>
                  <Input value={dadosCidadaoNovo.neighborhood} onChange={(e) => setDadosCidadaoNovo({ ...dadosCidadaoNovo, neighborhood: e.target.value.toUpperCase() })} />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Endereço</Label>
                  <Input value={dadosCidadaoNovo.street} onChange={(e) => setDadosCidadaoNovo({ ...dadosCidadaoNovo, street: e.target.value.toUpperCase() })} />
                </div>
                <div className="space-y-1.5">
                  <Label>Número</Label>
                  <Input value={dadosCidadaoNovo.number} onChange={(e) => setDadosCidadaoNovo({ ...dadosCidadaoNovo, number: e.target.value })} />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Complemento / ponto de referência</Label>
                  <Input value={dadosCidadaoNovo.complement} onChange={(e) => setDadosCidadaoNovo({ ...dadosCidadaoNovo, complement: e.target.value })} />
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Horário</Label>
              <Select value={form.scheduled_time} onValueChange={(v) => setForm({ ...form, scheduled_time: v })} options={opcoesHorario} placeholder="Selecione…" />
            </div>
            <div className="space-y-1.5">
              <Label>Entrevistador(a)</Label>
              <Select
                value={form.assigned_to}
                onValueChange={(v) => setForm({ ...form, assigned_to: v })}
                options={opcoesEntrevistadores}
                placeholder="Em aberto (definir depois)"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ag-obs">Observações</Label>
            <Textarea id="ag-obs" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setNovoAberto(false)}>Cancelar</Button>
            {modoModalAgenda === 'selecionar' ? (
              <Button carregando={criar.isPending} disabled={!form.case_id || !form.scheduled_date || criar.isPending} onClick={() => void criarAgendamento()}>
                <CalendarPlus className="h-4 w-4" /> Agendar
              </Button>
            ) : (
              <Button
                carregando={criarCaso.isPending}
                disabled={!dadosCidadaoNovo.full_name.trim() || !form.scheduled_date || criarCaso.isPending}
                onClick={() => void criarNovoAtendimentoAgenda()}
              >
                <CalendarPlus className="h-4 w-4" /> Salvar atendimento e agendar
              </Button>
            )}
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(semDataParaAgendar)}
        onOpenChange={(aberto) => {
          if (!aberto) {
            setSemDataParaAgendar(null);
            setDataConfirmada('');
          }
        }}
        title="Informar data confirmada"
        description="O registro será atualizado no compromisso existente, sem criar outra visita nem concluir o atendimento."
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="agenda-data-confirmada">Data confirmada *</Label>
            <Input
              id="agenda-data-confirmada"
              type="date"
              value={dataConfirmada}
              onChange={(event) => setDataConfirmada(event.target.value)}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Use somente uma data já confirmada com a família. O caso permanecerá pendente até a equipe registrar o resultado da visita.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => {
              setSemDataParaAgendar(null);
              setDataConfirmada('');
            }}>Cancelar</Button>
            <Button
              carregando={atualizar.isPending}
              disabled={!semDataParaAgendar || !dataConfirmada || atualizar.isPending}
              onClick={() => void confirmarDataPendente()}
            >
              <CalendarPlus className="h-4 w-4" /> Salvar data no compromisso
            </Button>
          </div>
        </div>
      </Modal>

      <Modal open={Boolean(reagendar)} onOpenChange={(v) => !v && setReagendar(null)} title="Reagendar visita" description="O compromisso anterior fica registrado como reagendado.">
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="re-data">Nova data *</Label>
              <Input id="re-data" type="date" value={formReagendar.scheduled_date} onChange={(e) => setFormReagendar({ ...formReagendar, scheduled_date: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Novo horário</Label>
              <Select value={formReagendar.scheduled_time} onValueChange={(v) => setFormReagendar({ ...formReagendar, scheduled_time: v })} options={opcoesHorario} placeholder="Selecione…" />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Entrevistador(a)</Label>
            <Select
              value={formReagendar.assigned_to}
              onValueChange={(v) => setFormReagendar({ ...formReagendar, assigned_to: v })}
              options={opcoesEntrevistadores}
              placeholder="Em aberto (definir depois)"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setReagendar(null)}>Cancelar</Button>
            <Button carregando={atualizar.isPending || criar.isPending} disabled={!formReagendar.scheduled_date || atualizar.isPending || criar.isPending} onClick={() => void confirmarReagendamento()}>
              <Clock className="h-4 w-4" /> Confirmar reagendamento
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
