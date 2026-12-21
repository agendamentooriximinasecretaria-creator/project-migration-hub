import { useMemo, useState } from 'react';
import { Link } from '@/lib/cad-navigation';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Clock,
  RefreshCw,
  UsersRound,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarraProgresso, Card, CardContent, CardHeader, CardTitle, EmptyState, ListaSkeleton, Select, StatCard } from '@/cad/components/ui';
import { PageHeader } from '@/cad/components/PageHeader';
import { useCases, useDashboard, useOrganization, usePending, useReferenceYears, useTeam } from '@/cad/features/hooks';
import { formatarMesAno } from '@/cad/lib/utils';
import { CASE_TYPES, RESULT_LABEL, SITUATION_LABEL, SITUATIONS, VISIT_STATUS_LABEL, getSituationSelectPresentation } from '@/cad/lib/constants';
import type { CaseType, DashboardFilters, Situation } from '@/cad/lib/types';

const MESES = Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: String(i + 1).padStart(2, '0') }));
const ANO_ATUAL = new Date().getFullYear();

export function DashboardPage() {
  const { data: anos } = useReferenceYears();
  const { data: organization } = useOrganization();
  const { data: equipe } = useTeam();
  const [filtros, setFiltros] = useState<DashboardFilters>({ year: ANO_ATUAL });

  const { data: amostra } = useCases({ page_size: 200 });
  const bairros = useMemo(
    () =>
      Array.from(new Set((amostra?.items ?? []).map((c) => c.address?.neighborhood).filter(Boolean) as string[]))
        .sort((a, b) => a.localeCompare(b, 'pt-BR')),
    [amostra],
  );

  const { data: metricas, isLoading, isError } = useDashboard(filtros);
  const { data: pendencias } = usePending();
  const limiteUrgencia = Date.now() - 48 * 60 * 60 * 1000;
  const visitasAtrasadas = (pendencias ?? []).filter((caso) => {
    if (!['agendado', 'pendente', 'reagendado'].includes(caso.visit_status)) return false;
    if (!caso.appointment_date) return false;
    const horario = caso.appointment_time?.slice(0, 8) || '23:59:59';
    const agendamento = new Date(caso.appointment_date + 'T' + horario).getTime();
    return Number.isFinite(agendamento) && agendamento <= limiteUrgencia;
  }).length;
  const urgentesAguardando = (pendencias ?? []).filter((caso) =>
    caso.situation === 'urgente'
    && !caso.appointment_date
    && new Date(caso.created_at).getTime() <= limiteUrgencia,
  ).length;

  const mensal = (metricas?.monthly ?? []).map((m) => ({
    mes: formatarMesAno(m.month),
    Inclusões: m.inclusions,
    Atualizações: m.updates,
  }));

  const statusResumo = useMemo(() => {
    const mapa = new Map((metricas?.visit_status ?? []).map((s) => [s.status, s.total]));
    return {
      realizadas: mapa.get('realizado') ?? 0,
      pendentes: (mapa.get('agendado') ?? 0) + (mapa.get('pendente') ?? 0) + (mapa.get('reagendado') ?? 0),
      naoRealizadas: (mapa.get('nao_realizado') ?? 0) + (mapa.get('cancelado') ?? 0),
    };
  }, [metricas]);
  const totalStatus = statusResumo.realizadas + statusResumo.pendentes + statusResumo.naoRealizadas;
  const statusDados = [
    { name: 'Realizadas', value: statusResumo.realizadas, color: '#10b981' },
    { name: 'Pendentes', value: statusResumo.pendentes, color: '#f59e0b' },
    { name: 'Não realizadas', value: statusResumo.naoRealizadas, color: '#ef4444' },
  ].filter((d) => d.value > 0);

  const percentual = (v: number) => (totalStatus > 0 ? Math.round((v / totalStatus) * 100) : 0);

  const atualizar = (parcial: Partial<DashboardFilters>) => setFiltros((atual) => ({ ...atual, ...parcial }));

  const opcoesAno = [
    { value: 'todos', label: 'Todos os anos' },
    ...(anos ?? []).map((y) => ({ value: String(y.year), label: String(y.year) })),
  ];

  return (
    <>
      <PageHeader
        titulo="Visão geral"
        descricao={`Acompanhamento em tempo real das visitas e atendimentos · ${organization?.name ?? 'Sua organização'}`}
      />

      <Card className="mb-4">
        <CardContent className="grid grid-cols-2 gap-3 p-4 lg:grid-cols-6">
          <Select
            aria-label="Filtrar por ano"
            value={String(filtros.year ?? 'todos')}
            onValueChange={(v) => atualizar({ year: v === 'todos' ? 'todos' : Number(v) })}
            options={opcoesAno}
          />
          <Select
            aria-label="Filtrar por mês"
            value={String(filtros.month ?? 'todos')}
            onValueChange={(v) => atualizar({ month: v === 'todos' ? 'todos' : Number(v) })}
            options={[{ value: 'todos', label: 'Todos os meses' }, ...MESES]}
          />
          <Select
            aria-label="Filtrar por bairro"
            value={String(filtros.neighborhood ?? 'todos')}
            onValueChange={(v) => atualizar({ neighborhood: v })}
            options={[{ value: 'todos', label: 'Todos os bairros' }, ...bairros.map((b) => ({ value: b, label: b }))]}
          />
          <Select
            aria-label="Filtrar por entrevistador"
            value={String(filtros.interviewer_id ?? 'todos')}
            onValueChange={(v) => atualizar({ interviewer_id: v })}
            options={[
              { value: 'todos', label: 'Todos os entrevistadores' },
              ...(equipe ?? []).map((m) => ({ value: m.id, label: m.full_name })),
            ]}
          />
          <Select
            aria-label="Filtrar por situação"
            value={String(filtros.situation ?? 'todos')}
            onValueChange={(v) => atualizar({ situation: v as Situation | 'todos' })}
            options={[
              { value: 'todos', label: 'Todas as situações' },
              ...SITUATIONS.map((s) => ({ ...getSituationSelectPresentation(s.value), value: s.value, label: s.label })),
            ]}
          />
          <Select
            aria-label="Filtrar por tipo de atendimento"
            value={String(filtros.case_type ?? 'todos')}
            onValueChange={(v) => atualizar({ case_type: v as CaseType | 'todos' })}
            options={[{ value: 'todos', label: 'Todos os tipos' }, ...CASE_TYPES.map((t) => ({ value: t.value, label: t.label }))]}
          />
        </CardContent>
      </Card>

      {isError ? (
        <Card className="mb-4 border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:bg-rose-950/30">
          Não foi possível carregar o painel. Verifique a conexão com o banco.
        </Card>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <StatCard rotulo="Cidadãos cadastrados" valor={isLoading ? '…' : metricas?.citizens ?? 0} icone={<UsersRound className="h-5 w-5" />} />
        <StatCard rotulo="Inclusões" valor={isLoading ? '…' : metricas?.inclusions ?? 0} icone={<ClipboardList className="h-5 w-5" />} />
        <StatCard rotulo="Atualizações" valor={isLoading ? '…' : metricas?.updates ?? 0} icone={<RefreshCw className="h-5 w-5" />} />
        <StatCard rotulo="Visitas realizadas" valor={isLoading ? '…' : metricas?.visits_done ?? 0} icone={<CheckCircle2 className="h-5 w-5" />} />
        <StatCard rotulo="Visitas pendentes" valor={isLoading ? '…' : metricas?.visits_pending ?? 0} icone={<Clock className="h-5 w-5" />} />
        <StatCard rotulo="Casos urgentes" valor={isLoading ? '…' : metricas?.urgent ?? 0} icone={<AlertTriangle className="h-5 w-5" />} />
      </div>

      {(visitasAtrasadas > 0 || urgentesAguardando > 0) ? (
        <Card className="mt-4 border-destructive/40 bg-destructive/10">
          <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
              <div>
                <p className="font-semibold text-foreground">Pendências que exigem atenção</p>
                <p className="text-sm text-muted-foreground">
                  {visitasAtrasadas > 0 ? `${visitasAtrasadas} visita(s) atrasada(s) há mais de 48 horas` : ''}
                  {visitasAtrasadas > 0 && urgentesAguardando > 0 ? ' · ' : ''}
                  {urgentesAguardando > 0 ? `${urgentesAguardando} caso(s) urgente(s) aguardando agendamento há mais de 48 horas` : ''}
                </p>
              </div>
            </div>
            <Link to="/pendencias" className="inline-flex shrink-0 items-center gap-2 text-sm font-semibold text-destructive hover:underline">Abrir pendências <ArrowRight className="h-4 w-4" /></Link>
          </CardContent>
        </Card>
      ) : null}

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Evolução dos atendimentos</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <ListaSkeleton linhas={5} />
            ) : mensal.length === 0 ? (
              <EmptyState titulo="Sem atendimentos no período" />
            ) : (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={mensal} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="mes" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} allowDecimals={false} />
                    <RechartsTooltip />
                    <Legend />
                    <Bar dataKey="Inclusões" fill="#1351b4" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Atualizações" fill="#2cc7b4" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Situação das visitas</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <ListaSkeleton linhas={4} />
            ) : statusDados.length === 0 ? (
              <EmptyState titulo="Sem visitas no período" />
            ) : (
              <>
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={statusDados} dataKey="value" nameKey="name" innerRadius={52} outerRadius={82} paddingAngle={2}>
                        {statusDados.map((d) => (
                          <Cell key={d.name} fill={d.color} />
                        ))}
                      </Pie>
                      <RechartsTooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <ul className="space-y-2">
                  {statusDados.map((d) => (
                    <li key={d.name} className="flex items-center justify-between gap-3 text-sm">
                      <span className="flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ background: d.color }} />
                        {d.name}
                      </span>
                      <span className="font-semibold tabular-nums">
                        {d.value} <span className="text-xs text-muted-foreground">({percentual(d.value)}%)</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Por entrevistador(a)</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <ListaSkeleton linhas={4} />
            ) : (metricas?.by_interviewer ?? []).length === 0 ? (
              <EmptyState titulo="Sem dados" />
            ) : (
              <ul className="space-y-3">
                {(metricas?.by_interviewer ?? []).slice(0, 8).map((item) => (
                  <li key={item.name}>
                    <div className="mb-1 flex justify-between gap-2 text-sm">
                      <span className="truncate">{item.name}</span>
                      <span className="font-semibold tabular-nums">{item.total}</span>
                    </div>
                    <BarraProgresso valor={item.total} maximo={Math.max(1, ...(metricas?.by_interviewer ?? []).map((x) => x.total))} rotulo={item.name} />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Resultados das visitas</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <ListaSkeleton linhas={4} />
            ) : (metricas?.by_result ?? []).length === 0 ? (
              <EmptyState titulo="Sem resultados" />
            ) : (
              <ul className="space-y-2">
                {(metricas?.by_result ?? []).slice(0, 8).map((item) => (
                  <li key={item.result} className="flex items-center justify-between gap-3 rounded-xl bg-muted px-3 py-2 text-sm">
                    <span className="truncate">{item.result === 'EM_ABERTO' ? 'Em aberto' : RESULT_LABEL[item.result] ?? item.result}</span>
                    <span className="font-semibold tabular-nums">{item.total}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Por bairro</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <ListaSkeleton linhas={4} />
            ) : (metricas?.by_neighborhood ?? []).length === 0 ? (
              <EmptyState titulo="Sem dados" />
            ) : (
              <ol className="space-y-2">
                {(metricas?.by_neighborhood ?? []).slice(0, 8).map((item, i) => (
                  <li key={item.neighborhood} className="flex items-center gap-3 rounded-xl bg-muted px-3 py-2 text-sm">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-card text-xs font-bold">{i + 1}</span>
                    <span className="flex-1 truncate">{item.neighborhood}</span>
                    <span className="font-semibold tabular-nums">{item.total}</span>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          { para: '/inclusoes', texto: 'Novo agendamento de inclusão', icone: ClipboardList },
          { para: '/atualizacoes', texto: 'Novo agendamento de atualização', icone: RefreshCw },
          { para: '/cidadaos', texto: 'Consultar Ficha 360°', icone: UsersRound },
        ].map((item) => (
          <Link
            key={item.para}
            to={item.para}
            className="flex items-center justify-between rounded-2xl border border-border bg-card px-4 py-3 text-sm font-semibold shadow-card transition hover:border-brand-200 hover:bg-brand-50 dark:hover:bg-slate-800"
          >
            <span className="flex items-center gap-2">
              <item.icone className="h-4 w-4 text-brand-600" />
              {item.texto}
            </span>
            <ArrowRight className="h-4 w-4 text-brand-600" />
          </Link>
        ))}
      </div>

      <p className="mt-4 text-xs text-muted-foreground">
        Status possíveis: {Object.values(VISIT_STATUS_LABEL).join(' · ')} · Situações: {SITUATIONS.map((s) => SITUATION_LABEL[s.value]).join(' · ')}
      </p>
    </>
  );
}
