import { useMemo, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@/lib/cad-navigation';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  MapPin,
  Target,
  TrendingUp,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/cad/components/PageHeader';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  ListaSkeleton,
} from '@/cad/components/ui';
import { useAuth } from '@/cad/features/auth/AuthProvider';
import {
  useCadUnicoValidityCounts,
  useOrganization,
  useTeam,
  useUpdateMonthlyVisitGoal,
  useVisits,
} from '@/cad/features/hooks';
import { calculateInterviewerProductivity } from '@/cad/lib/team-productivity';
import { exportarExcel, exportarPdf } from '@/cad/lib/export';
import type { Organization } from '@/cad/lib/types';
import { consultarPopulacaoMunicipalIbge, resolverMunicipioIbge } from '@/cad/lib/public-data';
import {
  calculateGoalProgress,
  calculateTacPercent,
  simulateCadUnicoUpdates,
} from './goals-utils';

const AVISO_SIMULADOR =
  'Este simulador é uma ferramenta de apoio gerencial e planejamento local. Não substitui o cálculo oficial do Índice de Gestão Descentralizada (IGD-M) processado pelo Ministério do Desenvolvimento e Assistência Social (MDS).';

function obterMesAtual(): string {
  const hoje = new Date();
  return hoje.getFullYear() + '-' + String(hoje.getMonth() + 1).padStart(2, '0');
}

function periodoDoMes(mes: string): { inicio: string; fim: string; rotulo: string } {
  const [anoTexto = '', numeroMesTexto = ''] = mes.split('-');
  const ano = Number(anoTexto);
  const numeroMes = Number(numeroMesTexto);
  const valido = Number.isInteger(ano) && ano >= 2000 && Number.isInteger(numeroMes) && numeroMes >= 1 && numeroMes <= 12;
  const anoSeguro = valido ? ano : new Date().getFullYear();
  const mesSeguro = valido ? numeroMes : new Date().getMonth() + 1;
  const inicio = anoSeguro + '-' + String(mesSeguro).padStart(2, '0') + '-01';
  const ultimoDia = new Date(anoSeguro, mesSeguro, 0).getDate();
  const fim = anoSeguro + '-' + String(mesSeguro).padStart(2, '0') + '-' + String(ultimoDia).padStart(2, '0');
  const rotulo = new Date(anoSeguro, mesSeguro - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  return { inicio, fim, rotulo };
}

function percentual(valor: number | null): string {
  return valor === null ? '—' : valor.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%';
}

function BarraProgresso({ valor, cor = 'bg-brand-600' }: { valor: number; cor?: string }) {
  const limitado = Math.max(0, Math.min(100, valor));
  return (
    <div
      className="h-2.5 w-full overflow-hidden rounded-full bg-muted"
      role="progressbar"
      aria-valuenow={limitado}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={`Progresso: ${valor}%`}
    >
      <div className={`h-full rounded-full transition-[width] ${cor}`} style={{ width: `${limitado}%` }} />
    </div>
  );
}

function CardIndicador({
  titulo,
  valor,
  descricao,
  tom,
  icone,
}: {
  titulo: string;
  valor: string;
  descricao: string;
  tom: 'green' | 'amber' | 'red' | 'slate' | 'blue';
  icone: ReactNode;
}) {
  const tons = {
    green: 'border-emerald-200 bg-emerald-50/70 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/20 dark:text-emerald-300',
    amber: 'border-amber-200 bg-amber-50/70 text-amber-900 dark:border-amber-900 dark:bg-amber-950/20 dark:text-amber-300',
    red: 'border-rose-200 bg-rose-50/70 text-rose-900 dark:border-rose-900 dark:bg-rose-950/20 dark:text-rose-300',
    slate: 'border-border bg-card text-foreground',
    blue: 'border-sky-200 bg-sky-50/70 text-sky-900 dark:border-sky-900 dark:bg-sky-950/20 dark:text-sky-300',
  };

  return (
    <Card className={`border ${tons[tom]}`}>
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide opacity-80">{titulo}</p>
            <p className="mt-2 text-3xl font-bold tabular-nums">{valor}</p>
            <p className="mt-1 text-xs opacity-80">{descricao}</p>
          </div>
          <span className="rounded-xl bg-background/70 p-2">{icone}</span>
        </div>
      </CardContent>
    </Card>
  );
}

export function GoalsPage() {
  const { canWrite, canManage, ehMaster, perfil } = useAuth();
  const navigate = useNavigate();
  const [mesReferencia, setMesReferencia] = useState(obterMesAtual);
  const [familiasParaAtualizar, setFamiliasParaAtualizar] = useState(10);
  const salvarMeta = useUpdateMonthlyVisitGoal();
  const periodo = useMemo(() => periodoDoMes(mesReferencia), [mesReferencia]);

  const { data: organizacaoConsulta, isLoading: carregandoOrganizacao, isError: erroOrganizacao } = useOrganization();
  const organizacao: Organization | null = organizacaoConsulta ?? perfil?.organization ?? null;
  const { data: municipioIbge, isLoading: carregandoMunicipioIbge, isError: erroMunicipioIbge } = useQuery({
    queryKey: ['ibge-localidade-organizacao', organizacao?.city ?? '', organizacao?.state ?? ''],
    queryFn: ({ signal }) => resolverMunicipioIbge(organizacao?.city ?? '', organizacao?.state ?? '', signal),
    enabled: Boolean(organizacao?.city && organizacao?.state),
    staleTime: 7 * 24 * 60 * 60 * 1000,
    retry: 1,
  });
  const { data: populacaoIbge, isLoading: carregandoPopulacaoIbge, isError: erroPopulacaoIbge } = useQuery({
    queryKey: ['ibge-populacao-municipal', municipioIbge?.id ?? ''],
    queryFn: ({ signal }) => consultarPopulacaoMunicipalIbge(municipioIbge?.id ?? '', signal),
    enabled: Boolean(municipioIbge?.id),
    staleTime: 24 * 60 * 60 * 1000,
    retry: 1,
  });
  const { data: validade, isLoading: carregandoValidade, isError: erroValidade } = useCadUnicoValidityCounts();
  const { data: equipe = [], isLoading: carregandoEquipe, isError: erroEquipe } = useTeam();
  const { data: visitas = [], isLoading: carregandoVisitas, isError: erroVisitas } = useVisits({
    date_from: periodo.inicio,
    date_to: periodo.fim,
  });

  const membrosAtivos = useMemo(() => equipe.filter((membro) => membro.active), [equipe]);
  const produtividade = useMemo(() => membrosAtivos.map((membro) => {
    const meta = membro.monthly_visit_goal ?? 60;
    const indicador = calculateInterviewerProductivity(visitas, membro.id, meta);
    const agendadas = visitas.filter((visita) => visita.interviewer_id === membro.id && visita.status !== 'cancelado').length;
    return { membro, meta, agendadas, ...indicador };
  }).sort((a, b) => b.total - a.total || a.membro.full_name.localeCompare(b.membro.full_name, 'pt-BR')), [membrosAtivos, visitas]);

  const familiasReferencia = organizacao?.cadunico_total_families ?? null;
  const totalAtualizadas = validade?.updated ?? 0;
  const totalEmRevisao = validade?.review ?? 0;
  const totalVencidas = validade?.expired ?? 0;
  const totalSemData = validade?.unknown ?? 0;
  const tacAtual = calculateTacPercent(totalAtualizadas, familiasReferencia);
  const familiasSimuladas = Math.min(familiasParaAtualizar, totalVencidas);
  const simulacao = simulateCadUnicoUpdates(totalAtualizadas, totalVencidas, familiasReferencia, familiasSimuladas);
  const metaGlobal = produtividade.reduce((total, item) => total + item.meta, 0);
  const visitasConcluidas = visitas.filter((visita) => visita.status === 'realizado').length;
  const progressoGlobal = calculateGoalProgress(visitasConcluidas, metaGlobal);
  const podeEditarMetas = canWrite && canManage && !ehMaster;
  const temErro = erroOrganizacao || erroValidade || erroEquipe || erroVisitas;
  const carregando = carregandoOrganizacao || carregandoValidade || carregandoEquipe || carregandoVisitas;

  const prepararRelatorio = () => {
    const nomeMunicipio = organizacao?.name ?? 'Município';
    const totalBase = validade?.total ?? 0;
    const linhasPdf: (string | number)[][] = [
      ['Base cadastral ativa considerada', totalBase, 'Registros ativos com cadastros não excluídos'],
      ['Total de famílias de referência', familiasReferencia ?? 'Não informado', 'Informado nas configurações municipais'],
      ['Cadastros atualizados (< 18 meses)', totalAtualizadas, percentual(tacAtual)],
      ['Em alerta de revisão (18 a 24 meses)', totalEmRevisao, 'Priorizar busca ativa preventiva'],
      ['Cadastros vencidos (24 meses ou mais)', totalVencidas, 'Prioridade para atualização cadastral'],
      ['Sem data confirmada', totalSemData, 'Conferência documental necessária'],
      ['Meta global mensal da equipe', metaGlobal, 'Soma das metas individuais'],
      ['Visitas concluídas no período', visitasConcluidas, percentual(metaGlobal > 0 ? Math.round(visitasConcluidas / metaGlobal * 1000) / 10 : 0)],
      ...produtividade.map((item) => [
        item.membro.full_name + ' · ' + (item.membro.role_title ?? 'Entrevistador(a)'),
        item.total + ' / ' + item.meta,
        'Agendadas: ' + item.agendadas + ' · Sucesso: ' + item.success + ' · Dificuldades: ' + item.difficulties + ' · Efetividade: ' + item.effectivenessPercent + '%',
      ]),
      ['Gestor(a) Municipal do CadÚnico', organizacao?.cadunico_manager_name ?? 'Nome não informado', 'Assinatura: __________________________________  Data: ____/____/______'],
      ['Secretário(a) Municipal de Assistência Social', organizacao?.social_assistance_secretary_name ?? 'Nome não informado', 'Assinatura: __________________________________  Data: ____/____/______'],
    ];
    const resumo = [
      nomeMunicipio,
      periodo.rotulo,
      'Relatório gerencial local — não substitui os indicadores oficiais do MDS.',
    ].join(' · ');
    return { linhasPdf, resumo };
  };

  const exportarRelatorioPdf = () => {
    if (carregando || temErro) {
      toast.error('Aguarde o carregamento dos indicadores antes de exportar.');
      return;
    }
    const { linhasPdf, resumo } = prepararRelatorio();
    void exportarPdf(
      'relatorio-igd-pbf-' + mesReferencia,
      'RELATÓRIO CONSOLIDADO — IGD-PBF',
      resumo,
      ['Indicador / responsável', 'Total / identificação', 'Resultado / observações / assinaturas'],
      linhasPdf,
      'portrait',
      organizacao?.logo_url ?? undefined,
    ).catch(() => toast.error('Não foi possível gerar o relatório PDF.'));
  };

  const exportarRelatorioExcel = () => {
    if (carregando || temErro) {
      toast.error('Aguarde o carregamento dos indicadores antes de exportar.');
      return;
    }
    const linhas = [
      { Seção: 'Identificação', Indicador: 'Município', Resultado: organizacao?.name ?? 'Não informado', Referência: periodo.rotulo },
      { Seção: 'Identificação', Indicador: 'Gestor(a) Municipal do CadÚnico', Resultado: organizacao?.cadunico_manager_name ?? 'Não informado' },
      { Seção: 'Identificação', Indicador: 'Secretário(a) Municipal de Assistência Social', Resultado: organizacao?.social_assistance_secretary_name ?? 'Não informado' },
      { Seção: 'Base cadastral', Indicador: 'Famílias de referência', Resultado: familiasReferencia ?? 'Não informado' },
      { Seção: 'Base cadastral', Indicador: 'Base ativa considerada', Resultado: validade?.total ?? 0 },
      { Seção: 'Diagnóstico', Indicador: 'Atualizadas (< 18 meses)', Resultado: totalAtualizadas, 'TAC local': tacAtual === null ? 'Não calculável — informe o total de famílias' : percentual(tacAtual) },
      { Seção: 'Diagnóstico', Indicador: 'Em revisão (18 a 24 meses)', Resultado: totalEmRevisao },
      { Seção: 'Diagnóstico', Indicador: 'Vencidas (24 meses ou mais)', Resultado: totalVencidas },
      { Seção: 'Diagnóstico', Indicador: 'Sem data confirmada', Resultado: totalSemData },
      { Seção: 'Metas', Indicador: 'Meta global do mês', Resultado: metaGlobal },
      { Seção: 'Metas', Indicador: 'Visitas concluídas', Resultado: visitasConcluidas, Progresso: progressoGlobal + '%' },
      ...produtividade.map((item) => ({
        Seção: 'Produtividade',
        Indicador: item.membro.full_name,
        Cargo: item.membro.role_title ?? 'Entrevistador(a)',
        Agendadas: item.agendadas,
        Concluídas: item.total,
        Sucesso: item.success,
        Dificuldades: item.difficulties,
        'Meta mensal': item.meta,
        Progresso: item.progressPercent + '%',
        Efetividade: item.effectivenessPercent + '%',
      })),
      { Seção: 'Assinaturas', Indicador: 'Gestor(a) Municipal do CadÚnico', Responsável: organizacao?.cadunico_manager_name ?? 'Nome não informado', Assinatura: '__________________________________', Data: '____/____/______' },
      { Seção: 'Assinaturas', Indicador: 'Secretário(a) Municipal de Assistência Social', Responsável: organizacao?.social_assistance_secretary_name ?? 'Nome não informado', Assinatura: '__________________________________', Data: '____/____/______' },
      { Seção: 'Observação', Indicador: 'Simulador IGD-PBF', Resultado: AVISO_SIMULADOR },
    ];
    exportarExcel('relatorio-igd-pbf-' + mesReferencia, linhas, 'IGD-PBF');
  };

  return (
    <>
      <PageHeader
        titulo="Central de Inteligência do CadÚnico"
        descricao="Diagnóstico cadastral, metas da equipe de campo e planejamento local do IGD-PBF."
        acoes={
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={exportarRelatorioExcel} disabled={carregando || Boolean(temErro)}>
              <FileSpreadsheet className="h-4 w-4" /> Exportar Excel
            </Button>
            <Button type="button" onClick={exportarRelatorioPdf} disabled={carregando || Boolean(temErro)}>
              <FileText className="h-4 w-4" /> Exportar relatório IGD-PBF
            </Button>
          </div>
        }
      />

      <Card className="mb-4">
        <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="bg-brand-50 text-brand-800 ring-brand-200">{organizacao?.city ?? 'Município'}{organizacao?.state ? ' · ' + organizacao.state : ''}</Badge>
              <span className="text-sm font-semibold">{organizacao?.name ?? 'Organização municipal'}</span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Gestor(a) Municipal do CadÚnico: <strong>{organizacao?.cadunico_manager_name || 'Nome não informado nas configurações'}</strong>
              {' · '}
              Famílias de referência: <strong className="tabular-nums">{familiasReferencia === null ? 'Não informado' : familiasReferencia.toLocaleString('pt-BR')}</strong>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-muted-foreground" />
            <label htmlFor="igd-reference-month" className="sr-only">Mês e ano de referência</label>
            <Input
              id="igd-reference-month"
              className="w-44"
              type="month"
              value={mesReferencia}
              onChange={(event) => setMesReferencia(event.target.value || obterMesAtual())}
            />
          </div>
        </CardContent>
      </Card>

      <section aria-labelledby="igd-territorio-heading" className="mb-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <MapPin className="h-4 w-4" /> Contexto territorial — dados públicos do IBGE
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              Identificação oficial do município e estimativa populacional para apoiar o planejamento territorial.
            </p>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <p className="text-xs text-muted-foreground">Município identificado</p>
                <p className="mt-1 font-semibold">
                  {carregandoMunicipioIbge ? 'Consultando IBGE…' : municipioIbge ? `${municipioIbge.nome}/${municipioIbge.uf}` : [organizacao?.city, organizacao?.state].filter(Boolean).join(' / ') || 'Não informado'}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Código oficial do município (IBGE)</p>
                <p className="mt-1 font-semibold tabular-nums">
                  {carregandoMunicipioIbge ? 'Consultando…' : municipioIbge?.id ?? (erroMunicipioIbge ? 'Indisponível' : 'Não identificado')}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">População residente estimada</p>
                <p className="mt-1 text-2xl font-bold tabular-nums">
                  {carregandoMunicipioIbge || carregandoPopulacaoIbge
                    ? '…'
                    : populacaoIbge
                      ? populacaoIbge.populacao.toLocaleString('pt-BR')
                      : '—'}
                </p>
                <p className="text-xs text-muted-foreground">
                  {populacaoIbge ? `Estimativa de ${populacaoIbge.ano}` : erroPopulacaoIbge ? 'Consulta temporariamente indisponível' : 'Aguardando identificação territorial'}
                </p>
              </div>
            </div>
            {(erroMunicipioIbge || erroPopulacaoIbge) ? (
              <p className="text-xs text-muted-foreground" role="status">
                Não foi possível consultar temporariamente uma das fontes do IBGE. Os demais indicadores do CADvisita continuam funcionando normalmente.
              </p>
            ) : null}
            <p className="text-xs text-muted-foreground">
              Fonte: API IBGE Localidades e IBGE/SIDRA, tabela 6579, variável 9324. A população residente é uma estimativa municipal e não representa o número de famílias ou pessoas registradas no CadÚnico.
              {' '}<a className="font-medium underline underline-offset-2" href="https://sidra.ibge.gov.br/tabela/6579" target="_blank" rel="noreferrer">Consultar tabela oficial no SIDRA</a>.
            </p>
          </CardContent>
        </Card>
      </section>

      {temErro ? (
        <Card className="mb-4 border-destructive/40">
          <CardContent className="p-4 text-sm text-destructive" role="alert">
            Não foi possível carregar todos os indicadores desta organização. Confira sua conexão e tente novamente antes de exportar.
          </CardContent>
        </Card>
      ) : null}

      <section aria-labelledby="igd-diagnostic-heading" className="mb-6">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="igd-diagnostic-heading" className="text-base font-bold">Diagnóstico da base cadastral</h2>
            <p className="text-xs text-muted-foreground">Classificação por tempo desde a última atualização, conforme a regra local de 18 e 24 meses.</p>
          </div>
          <Badge className="bg-muted text-foreground ring-border">Base ativa: {validade?.total?.toLocaleString('pt-BR') ?? '—'} registros</Badge>
        </div>

        {carregandoValidade ? <ListaSkeleton linhas={2} /> : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <CardIndicador
              titulo="TAC local"
              valor={percentual(tacAtual)}
              descricao={familiasReferencia && familiasReferencia > 0
                ? totalAtualizadas.toLocaleString('pt-BR') + ' atualizados de ' + familiasReferencia.toLocaleString('pt-BR') + ' famílias de referência'
                : 'Informe o total de famílias nas configurações municipais'}
              tom="blue"
              icone={<TrendingUp className="h-5 w-5" />}
            />
            <CardIndicador
              titulo="Atualizadas"
              valor={totalAtualizadas.toLocaleString('pt-BR')}
              descricao="Última atualização há menos de 18 meses"
              tom="green"
              icone={<CheckCircle2 className="h-5 w-5" />}
            />
            <CardIndicador
              titulo="Em alerta de revisão"
              valor={totalEmRevisao.toLocaleString('pt-BR')}
              descricao="Entre 18 e 24 meses — busca ativa preventiva"
              tom="amber"
              icone={<AlertTriangle className="h-5 w-5" />}
            />
            <CardIndicador
              titulo="Cadastros vencidos"
              valor={totalVencidas.toLocaleString('pt-BR')}
              descricao="24 meses ou mais — prioridade de atualização"
              tom="red"
              icone={<AlertTriangle className="h-5 w-5" />}
            />
            <CardIndicador
              titulo="Sem data confirmada"
              valor={totalSemData.toLocaleString('pt-BR')}
              descricao="Necessitam de conferência documental"
              tom="slate"
              icone={<Users className="h-5 w-5" />}
            />
          </div>
        )}
        <p className="mt-2 text-xs text-muted-foreground">
          Indicador calculado sobre cidadãos ativos com cadastro não excluído no município. A TAC exibida é uma estimativa gerencial local baseada nas famílias de referência configuradas; não é uma apuração oficial do MDS.
        </p>
      </section>

      <section aria-labelledby="igd-team-heading" className="mb-6">
        <div className="mb-3">
          <h2 id="igd-team-heading" className="text-base font-bold">Metas e produtividade dos entrevistadores</h2>
          <p className="text-xs text-muted-foreground">Referência: {periodo.rotulo}. Progresso calculado a partir das visitas registradas no período.</p>
        </div>
        <Card className="mb-3">
          <CardContent className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-3">
            <div>
              <p className="text-xs text-muted-foreground">Meta global do mês</p>
              <p className="mt-1 text-2xl font-bold tabular-nums">{metaGlobal.toLocaleString('pt-BR')}</p>
              <p className="text-xs text-muted-foreground">Soma das metas de {membrosAtivos.length} profissionais ativos</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Visitas concluídas</p>
              <p className="mt-1 text-2xl font-bold tabular-nums">{visitasConcluidas.toLocaleString('pt-BR')}</p>
              <p className="text-xs text-muted-foreground">No período selecionado</p>
            </div>
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">Progresso global</p>
                <strong className="text-sm tabular-nums">{progressoGlobal}%</strong>
              </div>
              <div className="mt-3"><BarraProgresso valor={progressoGlobal} /></div>
              <p className="mt-2 text-xs text-muted-foreground">{metaGlobal > 0 ? 'Concluídas em relação à meta definida' : 'Defina metas individuais para calcular o progresso'}</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base"><Users className="h-4 w-4" /> Desempenho individual</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {carregandoEquipe || carregandoVisitas ? <ListaSkeleton linhas={4} /> : produtividade.length === 0 ? (
              <p className="rounded-lg border border-dashed p-5 text-center text-sm text-muted-foreground">Nenhum entrevistador ativo foi encontrado nesta organização.</p>
            ) : produtividade.map((item) => (
              <div key={item.membro.id} className="rounded-xl border border-border p-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold">{item.membro.full_name}</p>
                    <p className="text-xs text-muted-foreground">{item.membro.role_title ?? 'Entrevistador(a)'}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Badge className="bg-muted text-foreground ring-border">{item.agendadas} agendadas</Badge>
                    <Badge className="bg-emerald-50 text-emerald-800 ring-emerald-200">{item.success} sucesso</Badge>
                    <Badge className="bg-amber-50 text-amber-800 ring-amber-200">{item.difficulties} dificuldades</Badge>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-1 items-end gap-3 sm:grid-cols-[1fr_auto]">
                  <div>
                    <div className="mb-1 flex justify-between gap-2 text-xs">
                      <span className="text-muted-foreground">Progresso da meta individual</span>
                      <strong className="tabular-nums">{item.total} / {item.meta} · {calculateGoalProgress(item.total, item.meta)}%</strong>
                    </div>
                    <BarraProgresso valor={calculateGoalProgress(item.total, item.meta)} />
                    <p className="mt-1 text-xs text-muted-foreground">Taxa de efetividade: {item.effectivenessPercent}% · {item.total} visitas registradas como concluídas</p>
                  </div>
                  <div className="min-w-36">
                    {podeEditarMetas && item.membro.profile_id ? (
                      <label className="block text-xs font-medium">
                        Meta mensal
                        <Input
                          className="mt-1 h-9"
                          type="number"
                          min={0}
                          max={10000}
                          defaultValue={item.meta}
                          aria-label={`Meta mensal de ${item.membro.full_name}`}
                          disabled={salvarMeta.isPending}
                          onBlur={(event) => {
                            const valor = Number(event.currentTarget.value);
                            if (Number.isInteger(valor) && valor >= 0 && valor <= 10000 && valor !== item.meta) {
                              salvarMeta.mutate({ profileId: item.membro.profile_id as string, goal: valor });
                            } else if (!Number.isInteger(valor) || valor < 0 || valor > 10000) {
                              event.currentTarget.value = String(item.meta);
                              toast.error('A meta deve ser um número inteiro entre 0 e 10.000.');
                            }
                          }}
                        />
                      </label>
                    ) : (
                      <div className="text-xs text-muted-foreground">
                        <p>Meta mensal</p>
                        <p className="mt-1 font-semibold text-foreground">{item.meta.toLocaleString('pt-BR')}</p>
                        {!item.membro.profile_id ? <p className="mt-1">Sem usuário vinculado</p> : null}
                        {item.membro.profile_id && !podeEditarMetas ? <p className="mt-1">Somente leitura</p> : null}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
            {membrosAtivos.some((membro) => !membro.profile_id) ? (
              <p className="text-xs text-muted-foreground">Profissionais sem usuário vinculado aparecem nos indicadores, mas não permitem edição da meta nesta tela.</p>
            ) : null}
          </CardContent>
        </Card>
      </section>

      <section aria-labelledby="igd-simulator-heading" className="mb-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base"><Target className="h-4 w-4" /> Simulador educativo de atualização cadastral</CardTitle>
            <p className="text-sm text-muted-foreground">Planeje o impacto potencial da busca ativa na taxa local de cadastros em dia.</p>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <label className="text-sm font-medium" htmlFor="igd-simulation-count">Quantas famílias vencidas a equipe pretende atualizar neste mês?</label>
                <Input
                  id="igd-simulation-count"
                  type="number"
                  min={0}
                  max={totalVencidas}
                  value={familiasSimuladas}
                  onChange={(event) => setFamiliasParaAtualizar(Math.max(0, Math.min(totalVencidas, Math.trunc(Number(event.target.value) || 0))))}
                />
                <p className="text-xs text-muted-foreground">Limite atual: {totalVencidas.toLocaleString('pt-BR')} famílias vencidas disponíveis na base.</p>
              </div>
              <div className="rounded-xl bg-muted/60 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Projeção após a busca ativa</p>
                {simulacao.projectedTac === null || tacAtual === null ? (
                  <p className="mt-2 text-sm">Informe um total de famílias de referência maior que zero nas configurações municipais para calcular a taxa.</p>
                ) : (
                  <>
                    <p className="mt-2 text-sm">
                      Se a equipe atualizar mais <strong>{simulacao.additionalUpdates.toLocaleString('pt-BR')}</strong> famílias vencidas neste mês, a TAC local estimada passará de{' '}
                      <strong>{percentual(tacAtual)}</strong> para <strong className="text-emerald-700 dark:text-emerald-300">{percentual(simulacao.projectedTac)}</strong>.
                    </p>
                    <div className="mt-3 flex items-end justify-between gap-3">
                      <div><p className="text-xs text-muted-foreground">Novos cadastros em dia</p><p className="text-2xl font-bold tabular-nums">+{simulacao.additionalUpdates}</p></div>
                      <div className="text-right"><p className="text-xs text-muted-foreground">Ganho estimado</p><p className="text-xl font-bold tabular-nums">+{(simulacao.projectedTac - tacAtual).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} p.p.</p></div>
                    </div>
                  </>
                )}
              </div>
            </div>
            <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-3 text-xs leading-relaxed text-amber-950 dark:border-amber-900 dark:bg-amber-950/20 dark:text-amber-200">
              <strong>Aviso obrigatório:</strong> {AVISO_SIMULADOR}
              <p className="mt-2">O sistema não estima valores em reais. O repasse efetivo depende do cálculo oficial do IGD-M e dos parâmetros federais vigentes, que não são calculados nesta ferramenta.</p>
            </div>
          </CardContent>
        </Card>
      </section>

      <section aria-labelledby="igd-field-actions-heading">
        <div className="mb-3">
          <h2 id="igd-field-actions-heading" className="text-base font-bold">Ações rápidas de campo</h2>
          <p className="text-xs text-muted-foreground">Transforme o diagnóstico em uma lista de trabalho para a equipe.</p>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Card>
            <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div><p className="font-semibold">Buscar famílias com cadastro vencido</p><p className="text-xs text-muted-foreground">{totalVencidas.toLocaleString('pt-BR')} registros prioritários para atualização.</p></div>
              <Button type="button" onClick={() => void navigate('/cidadaos?cadunico=expired')} disabled={totalVencidas === 0}>
                Iniciar busca ativa
              </Button>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div><p className="font-semibold">Antecipar revisões cadastrais</p><p className="text-xs text-muted-foreground">{totalEmRevisao.toLocaleString('pt-BR')} registros em janela de revisão.</p></div>
              <Button type="button" variant="outline" onClick={() => void navigate('/cidadaos?cadunico=review')} disabled={totalEmRevisao === 0}>
                Ver famílias em revisão
              </Button>
            </CardContent>
          </Card>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Referência do relatório: {periodo.rotulo}. A base cadastral é calculada sobre os registros ativos da organização; os indicadores e as metas são dados locais de gestão.
        </p>
      </section>
    </>
  );
}
