import { useMemo, useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import { Button, Card, CardContent, CardHeader, CardTitle, EmptyState, ListaSkeleton, Select, StatCard } from '@/cad/components/ui';
import { PageHeader } from '@/cad/components/PageHeader';
import { useCases, useDashboard, useOrganization, useReferenceYears } from '@/cad/features/hooks';
import * as api from '@/cad/features/api';
import { CASE_TYPES, RESULTS, RESULT_LABEL, VISIT_STATUSES } from '@/cad/lib/constants';
import { exportarCsv, exportarExcel, exportarPdf } from '@/cad/lib/export';
import { formatarCpf, formatarData, formatarMesAno, formatarTelefone } from '@/cad/lib/utils';
import type { CaseType } from '@/cad/lib/types';

export function ReportsPage() {
  const { data: anos } = useReferenceYears();
  const { data: organization } = useOrganization();
  const ANO_ATUAL = new Date().getFullYear();
  const anosDisponiveis = useMemo(() => {
    const lista = new Set<number>([ANO_ATUAL]);
    (anos ?? []).forEach((y) => lista.add(y.year));
    return Array.from(lista).sort((a, b) => b - a);
  }, [anos, ANO_ATUAL]);
  const [ano, setAno] = useState(ANO_ATUAL);
  const [tipo, setTipo] = useState<CaseType | 'todos'>('todos');
  const anoEfetivo = anosDisponiveis.includes(ano) ? ano : anosDisponiveis[0];

  const { data: metricas, isLoading } = useDashboard({ year: anoEfetivo, case_type: tipo });
  const { data: casos } = useCases({
    year: anoEfetivo,
    case_type: tipo,
    include_deleted: false,
    page: 1,
    page_size: 1000,
  });

  const comparativoConsultas = useQueries({
    queries: anosDisponiveis.slice(0, 6).map((y) => ({
      queryKey: ['dashboard', { year: y }],
      queryFn: () => api.getDashboard({ year: y }),
      staleTime: 60_000,
    })),
  });
  const comparativo = comparativoConsultas
    .map((q, i) => ({
      ano: String(anosDisponiveis[i]),
      Inclusões: q.data?.inclusions ?? 0,
      Atualizações: q.data?.updates ?? 0,
    }))
    .reverse();

  const mensal = (metricas?.monthly ?? []).map((m) => ({
    mes: formatarMesAno(m.month),
    Inclusões: m.inclusions,
    Atualizações: m.updates,
  }));

  const statusDados = (metricas?.visit_status ?? []).filter((s) => s.total > 0).map((s, i) => ({
    name: VISIT_STATUSES.find((v) => v.value === s.status)?.label ?? s.status,
    value: s.total,
    color: ['#10b981', '#0ea5e9', '#f59e0b', '#8b5cf6', '#ef4444', '#64748b'][i % 6],
  }));

  const linhas = (casos?.items ?? []).map((c) => ({
    Protocolo: c.protocol,
    Tipo: c.case_type === 'inclusao' ? 'Inclusão técnica' : 'Atualização cadastral',
    Cidadão: c.citizen?.full_name ?? '',
    CPF: formatarCpf(c.citizen?.cpf),
    NIS: c.citizen?.nis ?? '',
    Celular: formatarTelefone(c.citizen?.mobile),
    Bairro: c.address?.neighborhood ?? '',
    Agendamento: formatarData(c.appointment_date),
    Situação: c.situation ?? '',
    Status: c.visit_status,
    Resultado: c.result ? RESULT_LABEL[c.result] ?? c.result : '',
    Entrevistador: c.assigned_member?.full_name ?? '',
    Observação: c.observation ?? '',
  }));

  const subtitulo = `Ano ${anoEfetivo} · ${tipo === 'todos' ? 'todos os tipos' : tipo === 'inclusao' ? 'inclusão técnica' : 'atualização cadastral'}`;
  const relatorioMunicipalIgd = () => {
    const itens = casos?.items ?? [];
    const resultadosSucesso = new Set(['CADASTRO_FEITO_NA_VISITA', 'CADASTRO_REALIZADO_NO_CAD', 'ATUALIZACAO_FEITA_NA_VISITA', 'ATUALIZACAO_REALIZADA_NO_CAD']);
    const sucesso = itens.filter((c) => c.result && resultadosSucesso.has(c.result));
    const inclusoesFeitas = sucesso.filter((c) => c.case_type === 'inclusao').length;
    const atualizacoesFeitas = sucesso.filter((c) => c.case_type === 'atualizacao').length;
    const motivos = ['CASA_FECHADA', 'ENDERECO_NAO_ENCONTRADO', 'MUDOU_DE_ENDERECO', 'VIAJANDO'];
    const familiasAtendidas = new Set(sucesso.map((c) => c.citizen_id)).size;
    const denominador = organization?.cadunico_total_families ?? null;
    const producao = new Map<string, number>();
    itens.filter((c) => c.visit_status === 'realizado').forEach((c) => { const nome = c.assigned_member?.full_name ?? 'Sem entrevistador'; producao.set(nome, (producao.get(nome) ?? 0) + 1); });
    const linhasIgd: (string | number)[][] = [
      ['Inclusões realizadas com sucesso', inclusoesFeitas, 'Resultado de sucesso registrado no CADvisita'],
      ['Atualizações realizadas com sucesso', atualizacoesFeitas, 'Resultado de sucesso registrado no CADvisita'],
      ['Famílias atendidas (pessoas de referência distintas)', familiasAtendidas, 'Contagem local por cidadão distinto'],
      ['Total de famílias de referência', denominador ?? 'Não informado', 'Informado pela gestão municipal'],
      ['Cobertura operacional estimada', denominador && denominador > 0 ? `${((familiasAtendidas / denominador) * 100).toFixed(1)}%` : 'Não calculável', 'Não corresponde à taxa oficial do MDS'],
      ...motivos.map((reason) => [RESULT_LABEL[reason] ?? reason, itens.filter((c) => c.result === reason).length, 'Motivo de não localização/dificuldade registrado no CADvisita']),
      ...Array.from(producao.entries()).map(([name, total]) => [`Produção: ${name}`, total, 'Visitas marcadas como realizadas']),
      ['Gestor Municipal do CadÚnico', organization?.cadunico_manager_name ?? '________________________________', 'Assinatura: __________________________________'],
      ['Secretário(a) de Assistência Social', organization?.social_assistance_secretary_name ?? '________________________________', 'Assinatura: __________________________________'],
    ];
    void exportarPdf(`relatorio-municipal-igd-pbf-${anoEfetivo}.pdf`, `Relatório Municipal de Apoio à Gestão do CadÚnico / IGD-PBF — ${organization?.name ?? 'Município'}`, `Período: ${anoEfetivo} · CNPJ: ${organization?.prefeitura_cnpj ?? 'não informado'} · Fundo: ${organization?.social_assistance_fund_name ?? 'não informado'} · Apoio gerencial local; não é formulário oficial do MDS nem cálculo oficial do IGD-M.`, ['Indicador', 'Quantidade', 'Observações'], linhasIgd, 'portrait', organization?.logo_url ?? undefined);
  };

  return (
    <>
      <PageHeader titulo="Relatórios e indicadores" descricao="Indicadores, comparação anual e exportação em CSV, Excel e PDF." />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Select aria-label="Ano" value={String(anoEfetivo)} onValueChange={(v) => setAno(Number(v))} options={anosDisponiveis.map((y) => ({ value: String(y), label: String(y) }))} className="w-32" />
        <Select aria-label="Tipo" value={tipo} onValueChange={(v) => setTipo(v as CaseType | 'todos')} options={[{ value: 'todos', label: 'Todos os tipos' }, ...CASE_TYPES.map((t) => ({ value: t.value, label: t.label }))]} className="w-56" />
        <span className="flex-1" />
        <Button variant="outline" size="sm" onClick={relatorioMunicipalIgd} disabled={!casos}>
          <FileText className="h-4 w-4" /> Relatório Municipal IGD-PBF
        </Button>
        <Button variant="outline" size="sm" onClick={() => exportarCsv(`relatorio-${anoEfetivo}.csv`, linhas)} disabled={linhas.length === 0}>
          <Download className="h-4 w-4" /> CSV
        </Button>
        <Button variant="outline" size="sm" onClick={() => exportarExcel(`relatorio-${anoEfetivo}.xlsx`, linhas)} disabled={linhas.length === 0}>
          <FileSpreadsheet className="h-4 w-4" /> Excel
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            void exportarPdf(
              `relatorio-${anoEfetivo}.pdf`,
              `Relatório de indicadores — ${organization?.name ?? 'CADvisita.app'}`,
              subtitulo,
              ['Protocolo', 'Tipo', 'Cidadão', 'CPF', 'Bairro', 'Agendamento', 'Status', 'Resultado', 'Entrevistador'],
              linhas.map((l) => [l.Protocolo, l.Tipo, l.Cidadão, l.CPF, l.Bairro, l.Agendamento, l.Status, l.Resultado, l.Entrevistador]),
              'landscape',
              organization?.logo_url ?? undefined,
            );
          }}
          disabled={linhas.length === 0}
        >
          <FileText className="h-4 w-4" /> PDF
        </Button>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-6">
        <StatCard rotulo="Cidadãos" valor={metricas?.citizens ?? 0} />
        <StatCard rotulo="Inclusões" valor={metricas?.inclusions ?? 0} />
        <StatCard rotulo="Atualizações" valor={metricas?.updates ?? 0} />
        <StatCard rotulo="Visitas realizadas" valor={metricas?.visits_done ?? 0} />
        <StatCard rotulo="Visitas pendentes" valor={metricas?.visits_pending ?? 0} />
        <StatCard rotulo="Urgentes" valor={metricas?.urgent ?? 0} />
      </div>

      {isLoading ? (
        <Card><ListaSkeleton linhas={6} /></Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Evolução mensal — {anoEfetivo}</CardTitle></CardHeader>
            <CardContent>
              {mensal.length === 0 ? (
                <EmptyState titulo="Sem atendimentos no ano" />
              ) : (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={mensal} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="mes" tick={{ fontSize: 12 }} />
                      <YAxis tick={{ fontSize: 12 }} allowDecimals={false} />
                      <RechartsTooltip />
                      <Legend />
                      <Line type="monotone" dataKey="Inclusões" stroke="#1351b4" strokeWidth={2} dot={{ r: 3 }} />
                      <Line type="monotone" dataKey="Atualizações" stroke="#2cc7b4" strokeWidth={2} dot={{ r: 3 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Comparação anual de produtividade</CardTitle></CardHeader>
            <CardContent>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={comparativo} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="ano" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} allowDecimals={false} />
                    <RechartsTooltip />
                    <Legend />
                    <Bar dataKey="Inclusões" fill="#1351b4" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Atualizações" fill="#2cc7b4" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Situação das visitas — {anoEfetivo}</CardTitle></CardHeader>
            <CardContent>
              {statusDados.length === 0 ? (
                <EmptyState titulo="Sem visitas" />
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={statusDados} dataKey="value" nameKey="name" innerRadius={55} outerRadius={88} paddingAngle={2}>
                        {statusDados.map((d) => (
                          <Cell key={d.name} fill={d.color} />
                        ))}
                      </Pie>
                      <RechartsTooltip />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Por entrevistador(a) — {anoEfetivo}</CardTitle></CardHeader>
            <CardContent>
              {(metricas?.by_interviewer ?? []).length === 0 ? (
                <EmptyState titulo="Sem dados" />
              ) : (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={(metricas?.by_interviewer ?? []).slice(0, 8)} layout="vertical" margin={{ left: 20, right: 16 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12 }} />
                      <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 11 }} />
                      <RechartsTooltip />
                      <Bar dataKey="total" fill="#1351b4" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="xl:col-span-2">
            <CardHeader><CardTitle>Resultados das visitas — {anoEfetivo}</CardTitle></CardHeader>
            <CardContent className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {(metricas?.by_result ?? []).length === 0 ? (
                <EmptyState titulo="Sem resultados" />
              ) : (
                (metricas?.by_result ?? []).map((r) => (
                  <div key={r.result} className="flex items-center justify-between rounded-xl bg-muted px-3 py-2 text-sm">
                    <span className="truncate">{r.result === 'EM_ABERTO' ? 'Em aberto' : RESULTS.find((x) => x.value === r.result)?.label ?? r.result}</span>
                    <span className="font-semibold tabular-nums">{r.total}</span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </>
  );
}
