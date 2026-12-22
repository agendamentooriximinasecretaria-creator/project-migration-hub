import { useEffect, useMemo, useState } from 'react';
import { Link } from '@/lib/cad-navigation';
import {
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  FileSpreadsheet,
  MapPin,
  Pencil,
  Printer,
  Search,
  UserRound,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  Badge,
  Button,
  Card,
  CardContent,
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
import { VisitStatusBadge } from '@/cad/components/StatusBadges';
import { useAuth } from '@/cad/features/auth/AuthProvider';
import {
  useAssignCase,
  useLookups,
  useNeighborhoods,
  useOrganization,
  useRegisterVisitResult,
  useTeam,
  useUpdateVisit,
  useVisits,
  usePaginatedVisits,
  useVisitsExport,
  useVisitsByIds,
} from '@/cad/features/hooks';
import { RESULTS, RESULT_LABEL, VISIT_STATUS_LABEL, VISIT_STATUSES } from '@/cad/lib/constants';
import { exportarComprovanteVisitaPdf, exportarOrdemVisitaPdf, exportarRoteiroVisitasExcel, exportarRoteiroVisitasPdf } from '@/cad/lib/export';
import { SignaturePad } from '@/cad/components/SignaturePad';
import { cn, formatarCpf, formatarData, formatarDataHora, formatarTelefone, idade, hojeISO } from '@/cad/lib/utils';
import type { Visit, VisitStatus } from '@/cad/lib/types';

function deslocarDataISO(data: string, dias: number): string {
  const valor = new Date(data + 'T12:00:00');
  valor.setDate(valor.getDate() + dias);
  return `${valor.getFullYear()}-${String(valor.getMonth() + 1).padStart(2, '0')}-${String(valor.getDate()).padStart(2, '0')}`;
}

function visitaAtrasadaHa48Horas(visita: Visit, agora = Date.now()): boolean {
  if (!visita.scheduled_date || !['agendado', 'pendente', 'reagendado'].includes(visita.status)) return false;
  const horario = visita.scheduled_time?.slice(0, 8) || '23:59:59';
  const agendamento = new Date(visita.scheduled_date + 'T' + horario).getTime();
  return Number.isFinite(agendamento) && agendamento <= agora - 48 * 60 * 60 * 1000;
}

export function VisitsPage() {
  const { canManage, sessao, perfil, role } = useAuth();
  const { data: equipe } = useTeam();
  const { data: resultados } = useLookups('result');
  const { data: modeloWhatsAppConfig } = useLookups('config_whatsapp', false);
  const { data: organizacao } = useOrganization();
  const modeloWhatsApp = modeloWhatsAppConfig?.find((item) => item.label === 'modelo_padrao' && item.active)?.value;
  const { data: bairrosCadastrados = [] } = useNeighborhoods();
  const [status, setStatus] = useState<VisitStatus | 'todos'>('todos');
  const [entrevistador, setEntrevistador] = useState('todos');
  const [bairro, setBairro] = useState('todos');
  const [dataInicio, setDataInicio] = useState('');
  const [dataFim, setDataFim] = useState('');
  const [busca, setBusca] = useState('');
  const [resultadoAberto, setResultadoAberto] = useState<Visit | null>(null);
  const [atribuirAberto, setAtribuirAberto] = useState<Visit | null>(null);
  const [resultado, setResultado] = useState('');
  const [detalhe, setDetalhe] = useState('');
  const [responsavel, setResponsavel] = useState('');
  const [localizacao, setLocalizacao] = useState<{ latitude: number; longitude: number; accuracy: number; captured_at: string } | null>(null);
  const [statusLocalizacao, setStatusLocalizacao] = useState<'aguardando' | 'capturada' | 'indisponivel'>('indisponivel');
  const [assinatura, setAssinatura] = useState<string | null>(null);
  const [assinanteNome, setAssinanteNome] = useState('');
  const [assinanteCpf, setAssinanteCpf] = useState('');
  const [pagina, setPagina] = useState(1);
  const [visitasSelecionadas, setVisitasSelecionadas] = useState<Set<string>>(() => new Set());
  const POR_PAGINA = 30;

  const filtrosVisitas = useMemo(() => ({
    status,
    interviewer_id: entrevistador,
    neighborhood: bairro === 'todos' ? undefined : bairro,
    search: busca.trim() || undefined,
    date_from: dataInicio || undefined,
    date_to: dataFim || undefined,
  }), [status, entrevistador, bairro, busca, dataInicio, dataFim]);
  const { data: visitasPaginadas, isLoading, isError, error } = usePaginatedVisits({
    ...filtrosVisitas,
    page: pagina,
    pageSize: POR_PAGINA,
  });
  const { refetch: carregarVisitasExportacao, isFetching: exportando } = useVisitsExport(filtrosVisitas);
  const atualizar = useUpdateVisit();
  const registrar = useRegisterVisitResult();
  const atribuir = useAssignCase();

  useEffect(() => {
    setPagina(1);
  }, [status, entrevistador, busca, bairro, dataInicio, dataFim]);

  const opResultados = useMemo(
    () => (resultados?.length ? resultados.map((r) => ({ value: r.value, label: r.label })) : RESULTS.map((r) => ({ value: r.value, label: r.label }))),
    [resultados],
  );

  const abrirResultado = (visita: Visit) => {
    setResultadoAberto(visita);
    setResultado(visita.result_item?.result ?? '');
    setDetalhe(visita.result_item?.notes ?? '');
    setAssinatura(visita.result_item?.signature_base64 ?? null);
    setAssinanteNome(visita.result_item?.signed_by_name ?? visita.case_item?.citizen?.full_name ?? '');
    setAssinanteCpf(visita.result_item?.signed_by_cpf ?? formatarCpf(visita.case_item?.citizen?.cpf));
  };

  useEffect(() => {
    if (!resultadoAberto) return;
    let ativo = true;
    setLocalizacao(null);
    setStatusLocalizacao('aguardando');
    if (typeof navigator === 'undefined' || !navigator.geolocation) { setStatusLocalizacao('indisponivel'); return; }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (!ativo) return;
        setLocalizacao({ latitude: position.coords.latitude, longitude: position.coords.longitude, accuracy: position.coords.accuracy, captured_at: new Date(position.timestamp).toISOString() });
        setStatusLocalizacao('capturada');
      },
      () => { if (ativo) setStatusLocalizacao('indisponivel'); },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 },
    );
    return () => { ativo = false; };
  }, [resultadoAberto?.id]);

  const hoje = hojeISO();
  const todas = visitasPaginadas?.items ?? [];
  const totalEncontrado = visitasPaginadas?.total ?? 0;
  const contagens = visitasPaginadas?.counts;
  const meuEntrevistador = useMemo(
    () => (equipe ?? []).find((m) => m.profile_id === sessao?.user.id) ?? null,
    [equipe, sessao?.user.id],
  );
  const podeAtuarNaVisita = (visita: Visit) =>
    canManage || Boolean(meuEntrevistador && visita.interviewer_id === meuEntrevistador.id);
  const minhasVisitasDeHojeAtivas = Boolean(meuEntrevistador && dataInicio === hoje && dataFim === hoje && (entrevistador === 'todos' || entrevistador === meuEntrevistador.id));
  const { data: visitasRota = [] } = useVisits({
    status,
    interviewer_id: meuEntrevistador?.id ?? 'todos',
    date: hoje,
    neighborhood: bairro === 'todos' ? undefined : bairro,
    search: busca.trim() || undefined,
  }, minhasVisitasDeHojeAtivas);
  const { data: dadosVisitasSelecionadas = [] } = useVisitsByIds(Array.from(visitasSelecionadas), filtrosVisitas);
  const bairros = bairrosCadastrados;
  const visitasFiltradas = todas;
  const rotasGoogleMaps = useMemo(() => {
    if (!meuEntrevistador || dataInicio !== hoje || dataFim !== hoje) return [];
    const visitasDeHoje = visitasRota.filter((v) => v.status !== 'cancelado');
    const comEndereco = visitasDeHoje.flatMap((visita) => {
      const endereco = visita.case_item?.address;
      return endereco?.street && endereco.neighborhood ? [{ visita, endereco }] : [];
    });
    const grupos = new Map<string, typeof comEndereco>();
    if (comEndereco.length > 9) {
      comEndereco.forEach((item) => {
        const bairroVisita = item.endereco.neighborhood ?? 'Sem bairro';
        grupos.set(bairroVisita, [...(grupos.get(bairroVisita) ?? []), item]);
      });
    } else if (comEndereco.length) grupos.set('Rota de hoje', comEndereco);
    const lotes = Array.from(grupos.entries()).flatMap(([bairroRota, itens]) => {
      const partes: typeof comEndereco[] = [];
      for (let i = 0; i < itens.length; i += 10) partes.push(itens.slice(i, i + 10));
      return partes.map((itensParte, i) => {
        const enderecos = itensParte.map(({ endereco }) => [endereco.street_type, endereco.street, endereco.number, endereco.neighborhood, endereco.city, endereco.state].filter(Boolean).join(', '));
        const destino = enderecos[enderecos.length - 1];
        if (!destino) return null;
        const params = new URLSearchParams({ api: '1', origin: 'Current Location', destination: destino, travelmode: 'driving' });
        if (enderecos.length > 1) params.set('waypoints', enderecos.slice(0, -1).join('|'));
        return { label: `${bairroRota}${partes.length > 1 ? ` (${i + 1}/${partes.length})` : ''}`, url: `https://www.google.com/maps/dir/?${params.toString()}` };
      });
    }).filter((item): item is { label: string; url: string } => item !== null);
    return lotes;
  }, [visitasRota, meuEntrevistador, dataInicio, dataFim, hoje]);
  const selecionadasDoFiltro = useMemo(() => dadosVisitasSelecionadas.filter((visita) => visitasSelecionadas.has(visita.id)), [dadosVisitasSelecionadas, visitasSelecionadas]);
  const rotasManuais = useMemo(() => {
    const enderecos = selecionadasDoFiltro
      .filter((visita) => visita.status !== 'cancelado')
      .sort((a, b) => (a.scheduled_date ?? '').localeCompare(b.scheduled_date ?? '') || (a.scheduled_time ?? '').localeCompare(b.scheduled_time ?? ''))
      .flatMap((visita) => {
        const endereco = visita.case_item?.address;
        if (!endereco?.street) return [];
        const completo = [endereco.street_type, endereco.street, endereco.number, endereco.neighborhood, endereco.city, endereco.state].filter(Boolean).join(', ');
        return completo ? [completo] : [];
      });
    const rotas: { label: string; url: string }[] = [];
    for (let inicio = 0; inicio < enderecos.length; inicio += 10) {
      const trecho = enderecos.slice(inicio, inicio + 10);
      const destino = trecho[trecho.length - 1];
      if (!destino) continue;
      const params = new URLSearchParams({ api: '1', origin: 'Current Location', destination: destino, travelmode: 'driving' });
      if (trecho.length > 1) params.set('waypoints', trecho.slice(0, -1).join('|'));
      rotas.push({ label: `Trecho ${rotas.length + 1}`, url: `https://www.google.com/maps/dir/?${params.toString()}` });
    }
    return { rotas, totalEnderecadas: enderecos.length };
  }, [selecionadasDoFiltro]);
  const totalPaginas = Math.max(1, Math.ceil(totalEncontrado / POR_PAGINA));
  const visiveis = visitasFiltradas;
  const abertas = (contagens?.agendado ?? 0) + (contagens?.pendente ?? 0) + (contagens?.reagendado ?? 0);
  const resumoResponsaveis = useMemo(() => {
    const mapa = new Map<string, number>();
    visitasFiltradas.forEach((v) => {
      const nome = v.member?.full_name ?? 'Sem entrevistador';
      mapa.set(nome, (mapa.get(nome) ?? 0) + 1);
    });
    return Array.from(mapa.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR'));
  }, [visitasFiltradas]);
  const periodoExportacao = dataInicio && dataFim
    ? dataInicio === dataFim ? formatarData(dataInicio) : `${formatarData(dataInicio)} a ${formatarData(dataFim)}`
    : dataInicio ? `A partir de ${formatarData(dataInicio)}`
    : dataFim ? `Até ${formatarData(dataFim)}`
    : 'Todas as datas';
  const contextoExportacao = {
    organizacao: organizacao ?? perfil?.organization ?? null,
    entrevistador: entrevistador === 'todos' ? 'Todos os responsáveis' : equipe?.find((m) => m.id === entrevistador)?.full_name ?? 'Entrevistador selecionado',
    periodo: periodoExportacao,
    bairro: bairro === 'todos' ? 'Todos os bairros' : bairro,
    status: status === 'todos' ? 'Todos os status' : VISIT_STATUS_LABEL[status],
    busca: busca.trim(),
  };

  const aplicarPeriodoRapido = (atalho: 'todos' | 'hoje' | 'amanha' | 'semana') => {
    if (atalho === 'todos') {
      setDataInicio('');
      setDataFim('');
      return;
    }
    if (atalho === 'hoje') {
      setDataInicio(hoje);
      setDataFim(hoje);
      return;
    }
    if (atalho === 'amanha') {
      const amanha = deslocarDataISO(hoje, 1);
      setDataInicio(amanha);
      setDataFim(amanha);
      return;
    }
    const diaDaSemana = new Date(hoje + 'T12:00:00').getDay();
    const inicioSemana = deslocarDataISO(hoje, -((diaDaSemana + 6) % 7));
    setDataInicio(inicioSemana);
    setDataFim(deslocarDataISO(inicioSemana, 6));
  };

  const aplicarMinhasVisitas = (hojeApenas = false) => {
    if (!meuEntrevistador) {
      toast.error('Seu usuário ainda não está vinculado a um entrevistador na equipe.');
      return;
    }
    setEntrevistador(meuEntrevistador.id);
    if (hojeApenas) {
      setDataInicio(hoje);
      setDataFim(hoje);
    }
  };

  return (
    <>
      <PageHeader
        titulo="Visitas domiciliares"
        descricao="Organize os roteiros de campo, localize endereços e registre o resultado das visitas."
        acoes={
          <>
            {rotasGoogleMaps.map((rota) => (
              <Button key={rota.label} size="sm" variant="outline" asChild>
                <a href={rota.url} target="_blank" rel="noreferrer"><MapPin className="h-4 w-4" /> Rota Maps · {rota.label}</a>
              </Button>
            ))}
            <Button
              size="sm"
              variant="outline"
              disabled={totalEncontrado === 0 || exportando}
              onClick={async () => {
                try {
                  const resultado = await carregarVisitasExportacao();
                  if (resultado.error) throw resultado.error;
                  const visitasCompletas = resultado.data;
                  if (!visitasCompletas) throw new Error('Não foi possível carregar todas as visitas do filtro.');
                  await exportarRoteiroVisitasPdf(`roteiro-visitas-${hoje}.pdf`, visitasCompletas, contextoExportacao);
                } catch {
                  toast.error('Não foi possível gerar o PDF do roteiro.');
                }
              }}
            >
              <Printer className="h-4 w-4" /> PDF - Roteiro de Campo (Horizontal)
            </Button>
            <Button
              size="sm"
              disabled={totalEncontrado === 0}
              onClick={async () => {
                try {
                  const resultado = await carregarVisitasExportacao();
                  if (resultado.error) throw resultado.error;
                  const visitasCompletas = resultado.data;
                  if (!visitasCompletas) throw new Error('Não foi possível carregar todas as visitas do filtro.');
                  exportarRoteiroVisitasExcel(`roteiro-visitas-${hoje}.xlsx`, visitasCompletas, contextoExportacao);
                  toast.success('Planilha de visitas gerada.');
                } catch {
                  toast.error('Não foi possível gerar a planilha Excel.');
                }
              }}
            >
              <FileSpreadsheet className="h-4 w-4" /> Excel (.xlsx)
            </Button>
          </>
        }
      />

      {role === 'entrevistador' && !meuEntrevistador ? (
        <Card className="mb-4 border-amber-300">
          <CardContent className="p-3 text-sm text-amber-800">
            Seu login ainda não está vinculado a um integrante da equipe. A gestão precisa fazer esse vínculo antes de liberar visitas para execução.
          </CardContent>
        </Card>
      ) : null}

      {visitasSelecionadas.size > 0 ? (
        <Card className="mb-4 border-brand-200">
          <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold">{visitasSelecionadas.size} visita(s) selecionada(s)</p>
              <p className="text-xs text-muted-foreground">{rotasManuais.totalEnderecadas} endereço(s) apto(s) para rota. Visitas canceladas ou sem logradouro ficam fora do trajeto.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {rotasManuais.rotas.map((rota) => <Button key={rota.label} size="sm" variant="outline" onClick={() => window.open(rota.url, '_blank', 'noopener,noreferrer')}><MapPin className="h-4 w-4" /> {rota.label}</Button>)}
              <Button size="sm" variant="outline" onClick={() => setVisitasSelecionadas(new Set())}>Limpar seleção</Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* O que precisa da sua atenção agora */}
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Button
          variant={status === 'todos' ? 'default' : 'outline'}
          className="h-auto flex-col items-start gap-0.5 py-3"
          onClick={() => setStatus('todos')}
        >
          <span className="text-xs font-medium opacity-80">Total</span>
          <span className="text-xl font-bold tabular-nums">{totalEncontrado}</span>
        </Button>
        <Button
          variant={status === 'agendado' || status === 'pendente' || status === 'reagendado' ? 'default' : 'outline'}
          className="h-auto flex-col items-start gap-0.5 py-3"
          onClick={() => setStatus('todos')}
        >
          <span className="text-xs font-medium opacity-80">Pendentes</span>
          <span className="text-xl font-bold tabular-nums text-amber-700 dark:text-amber-300">{abertas}</span>
        </Button>
        <Button
          variant={status === 'realizado' ? 'default' : 'outline'}
          className="h-auto flex-col items-start gap-0.5 py-3"
          onClick={() => setStatus('realizado')}
        >
          <span className="text-xs font-medium opacity-80">Realizadas</span>
          <span className="text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-300">{contagens?.realizado ?? 0}</span>
        </Button>
        <Button
          variant={status === 'cancelado' ? 'default' : 'outline'}
          className="h-auto flex-col items-start gap-0.5 py-3"
          onClick={() => setStatus('cancelado')}
        >
          <span className="text-xs font-medium opacity-80">Canceladas</span>
          <span className="text-xl font-bold tabular-nums text-rose-700 dark:text-rose-300">
            {contagens?.cancelado ?? 0}
          </span>
        </Button>
      </div>

      <Card className="mb-4">
        <CardContent className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar cidadão ou protocolo…" className="pl-9" aria-label="Buscar visitas" />
          </div>
          <Select
            aria-label="Filtrar por status"
            value={status}
            onValueChange={(v) => setStatus(v as VisitStatus | 'todos')}
            options={[{ value: 'todos', label: 'Todos os status' }, ...VISIT_STATUSES.map((s) => ({ value: s.value, label: s.label }))]}
          />
          <Select
            aria-label="Filtrar por entrevistador"
            value={role === 'entrevistador' ? (meuEntrevistador?.id ?? '__sem_vinculo__') : entrevistador}
            onValueChange={setEntrevistador}
            disabled={role === 'entrevistador'}
            options={role === 'entrevistador'
              ? (meuEntrevistador ? [{ value: meuEntrevistador.id, label: meuEntrevistador.full_name }] : [{ value: '__sem_vinculo__', label: 'Conta ainda sem vínculo na equipe' }])
              : [
                  { value: 'todos', label: 'Todos os responsáveis' },
                  ...(equipe ?? []).map((m) => ({ value: m.id, label: m.full_name })),
                ]}
          />
          <Select
            aria-label="Filtrar por bairro"
            value={bairro}
            onValueChange={setBairro}
            options={[
              { value: 'todos', label: 'Todos os bairros' },
              ...bairros.map((item) => ({ value: item, label: item })),
            ]}
          />
          <div className="flex flex-wrap items-center gap-2 sm:col-span-2 xl:col-span-4">
            <span className="text-xs font-medium text-muted-foreground">Período rápido:</span>
            <Button size="sm" variant={!dataInicio && !dataFim ? 'default' : 'outline'} onClick={() => aplicarPeriodoRapido('todos')}>Todas</Button>
            <Button size="sm" variant={dataInicio === hoje && dataFim === hoje ? 'default' : 'outline'} onClick={() => aplicarPeriodoRapido('hoje')}>Hoje</Button>
            <Button size="sm" variant={dataInicio === deslocarDataISO(hoje, 1) && dataFim === deslocarDataISO(hoje, 1) ? 'default' : 'outline'} onClick={() => aplicarPeriodoRapido('amanha')}>Amanhã</Button>
            <Button size="sm" variant="outline" onClick={() => aplicarPeriodoRapido('semana')}>Esta semana</Button>
            <Button size="sm" variant="secondary" disabled={!meuEntrevistador} onClick={() => aplicarMinhasVisitas(false)}>Minhas visitas</Button>
            <Button size="sm" variant="secondary" disabled={!meuEntrevistador} onClick={() => aplicarMinhasVisitas(true)}>Minhas visitas de hoje</Button>
          </div>
          <div className="space-y-1">
            <Label htmlFor="visitas-data-inicio">Data inicial</Label>
            <Input id="visitas-data-inicio" type="date" value={dataInicio} onChange={(e) => setDataInicio(e.target.value)} aria-label="Data inicial das visitas" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="visitas-data-fim">Data final</Label>
            <Input id="visitas-data-fim" type="date" min={dataInicio || undefined} value={dataFim} onChange={(e) => setDataFim(e.target.value)} aria-label="Data final das visitas" />
          </div>
        </CardContent>
      </Card>

      <Card className="mb-4">
        <CardContent className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm font-semibold">{totalEncontrado} visita(s) no filtro atual · responsáveis exibidos nesta página</p>
          <div className="flex flex-wrap gap-2">
            {resumoResponsaveis.length
              ? resumoResponsaveis.map(([nome, total]) => <Badge key={nome} className="text-xs">{nome}: {total}</Badge>)
              : <span className="text-xs text-muted-foreground">Sem visitas por responsável neste filtro.</span>}
          </div>
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        {isError ? (
          <p className="p-6 text-sm text-rose-700">{(error as Error).message}</p>
        ) : isLoading ? (
          <ListaSkeleton linhas={7} />
        ) : totalEncontrado === 0 ? (
          <EmptyState
            icone={<ClipboardCheck className="h-5 w-5" />}
            titulo="Nenhuma visita encontrada"
            descricao="As visitas aparecem aqui quando um agendamento é criado na Agenda (ou quando um atendimento é salvo)."
          />
        ) : (
          <>
            <div className="divide-y divide-border">
              {visiveis.map((v) => {
                const semResponsavel = !v.interviewer_id;
                const podeAtuar = podeAtuarNaVisita(v);
                const atrasada = visitaAtrasadaHa48Horas(v);
                const endereco = v.case_item?.address;
                const cidadao = v.case_item?.citizen;
                return (
                  <div key={v.id} className={cn('p-4', atrasada && 'border-l-4 border-destructive bg-destructive/10')}>
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <input type="checkbox" className="h-4 w-4 accent-brand-600" checked={visitasSelecionadas.has(v.id)} onChange={(event) => setVisitasSelecionadas((atual) => { const proxima = new Set(atual); if (event.target.checked) proxima.add(v.id); else proxima.delete(v.id); return proxima; })} aria-label={`Selecionar visita de ${cidadao?.full_name ?? 'cidadão'}`} />
                          <Link to={`/casos/${v.case_id}`} className="font-semibold hover:underline">
                            {cidadao?.full_name ?? 'Cidadão'}
                          </Link>
                          <VisitStatusBadge status={v.status} />
                          <TempoEsperaBadge
                            data={v.status === 'reagendado' ? v.updated_at : v.created_at}
                            visitStatus={v.status}
                            dataAgendamento={v.scheduled_date ? v.scheduled_date + 'T' + (v.scheduled_time || '00:00') + ':00' : null}
                            horarioAgendamento={v.scheduled_time}
                          />
                          {atrasada ? <Badge className="bg-destructive/10 text-destructive ring-destructive/20">Atrasada há mais de 48h</Badge> : null}
                          {semResponsavel && v.status !== 'realizado' ? (
                            <Badge className="bg-amber-50 text-amber-700 ring-amber-200">
                              <UserRound className="mr-0.5 h-3 w-3" /> Sem entrevistador
                            </Badge>
                          ) : null}
                        </div>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {v.case_item?.protocol} · Agendada: <strong>{formatarData(v.scheduled_date)}</strong>
                          {v.scheduled_time ? ` às ${v.scheduled_time}` : ''}
                        </p>
                        {canManage ? (
                          <div className="mt-1 flex max-w-sm flex-wrap items-center gap-2">
                            <span className="text-xs text-muted-foreground">Entrevistador(a):</span>
                            <div className="min-w-[190px] flex-1">
                              <Select
                                value={v.interviewer_id ?? '__sem_entrevistador__'}
                                onValueChange={(memberId) => atribuir.mutate({ id: v.case_id, memberId: memberId === '__sem_entrevistador__' ? null : memberId })}
                                disabled={atribuir.isPending}
                                options={[
                                  { value: '__sem_entrevistador__', label: 'Sem entrevistador' },
                                  ...(equipe ?? []).filter((m) => m.active).map((m) => ({ value: m.id, label: m.full_name })),
                                ]}
                              />
                            </div>
                          </div>
                        ) : (
                          <p className="mt-0.5 text-xs text-muted-foreground">Entrevistador(a): {v.member?.full_name ?? 'em aberto'}</p>
                        )}
                        <p className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                          <span className="inline-flex items-center gap-1">
                            <UserRound className="h-3 w-3" />
                            {formatarCpf(cidadao?.cpf)} · Celular / WhatsApp principal: {formatarTelefone(cidadao?.mobile)}
                            {idade(cidadao?.birth_date) ? ` · ${idade(cidadao?.birth_date)} anos` : ''}
                          </span>
                        </p>
                        {cidadao?.phone ? <p className="mt-0.5 text-xs text-muted-foreground">Telefone de recado / Parente / Vizinho: <strong>{formatarTelefone(cidadao.phone)}</strong></p> : null}
                        {endereco ? (
                          <div className="mt-1 text-xs text-muted-foreground">
                            <p className="flex flex-wrap items-center gap-1">
                              <MapPin className="h-3 w-3" />
                              {[endereco.street_type, endereco.street, endereco.number ? 'Nº ' + endereco.number : '', endereco.neighborhood].filter(Boolean).join(', ') || 'Sem endereço'}
                            </p>
                            {endereco.complement ? <p className="mt-0.5 font-semibold text-amber-700 dark:text-amber-300">Ponto de referência: {endereco.complement}</p> : null}
                            <AbrirMapaLink endereco={endereco} />
                          </div>
                        ) : null}
                        {v.actual_date ? (
                          <p className="text-xs text-muted-foreground">Realizada em {formatarDataHora(v.actual_date)}</p>
                        ) : null}
                        {v.result_item ? (
                          <div className="mt-1 space-y-1 text-sm">
                            <p>Resultado: <strong>{RESULT_LABEL[v.result_item.result] ?? v.result_item.result}</strong>{v.result_item.notes ? ` — ${v.result_item.notes}` : ''}</p>
                            {v.result_item.latitude != null && v.result_item.longitude != null ? (
                              <a className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 underline" href={`https://www.google.com/maps?q=${v.result_item.latitude},${v.result_item.longitude}`} target="_blank" rel="noreferrer">Ver local da visita no mapa</a>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                      <div className="flex flex-wrap gap-2 sm:justify-end">
                        <AvisarAgendamentoLink
                          nome={cidadao?.full_name}
                          celular={cidadao?.mobile}
                          data={v.scheduled_date}
                          horario={v.scheduled_time}
                          status={v.status}
                          modelo={modeloWhatsApp}
                          protocolo={v.case_item?.protocol}
                          orgao={organizacao?.name ?? perfil?.organization?.name}
                        />
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => void exportarOrdemVisitaPdf(v, {
                            ...contextoExportacao,
                            entrevistador: v.member?.full_name ?? 'Não atribuído',
                          }).catch(() => toast.error('Não foi possível gerar a ordem de visita.'))}
                        >
                          <Printer className="h-3.5 w-3.5" /> Ordem de visita
                        </Button>
                        {v.result_item ? <Button size="sm" variant="outline" onClick={() => void exportarComprovanteVisitaPdf(v).catch(() => toast.error('Não foi possível gerar o comprovante.'))}><Printer className="h-3.5 w-3.5" /> Comprovante PDF</Button> : null}
                        {podeAtuar ? <>
                          {v.status !== 'realizado' && v.status !== 'cancelado' ? (
                            <>
                              <Button size="sm" onClick={() => {
                                abrirResultado(v);
                              }}>
                                <CheckCircle2 className="h-3.5 w-3.5" /> Concluir visita
                              </Button>
                              {canManage ? (
                                <Button variant="outline" size="sm" onClick={() => {
                                  setAtribuirAberto(v);
                                  setResponsavel(v.interviewer_id ?? '');
                                }}>
                                  <Pencil className="h-3.5 w-3.5" /> {semResponsavel ? 'Atribuir' : 'Trocar resp.'}
                                </Button>
                              ) : null}
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => atualizar.mutate({ id: v.id, dados: { status: 'reagendado' } })}
                              >
                                Reagendar
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => atualizar.mutate({ id: v.id, dados: { status: 'nao_realizado', actual_date: new Date().toISOString() } })}
                              >
                                <XCircle className="h-3.5 w-3.5" /> Não realizada
                              </Button>
                            </>
                          ) : (
                            <Button variant="outline" size="sm" onClick={() => {
                              abrirResultado(v);
                            }}>
                              <ClipboardList className="h-3.5 w-3.5" /> Ver / corrigir resultado
                            </Button>
                          )}
                        </> : null}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex flex-col gap-3 border-t border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-muted-foreground">
                Página <strong>{pagina}</strong> de <strong>{totalPaginas}</strong> ({totalEncontrado} visitas encontradas)
              </p>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={pagina <= 1 || isLoading} onClick={() => setPagina((atual) => Math.max(1, atual - 1))}>
                  Página anterior
                </Button>
                <Button variant="outline" size="sm" disabled={pagina >= totalPaginas || isLoading} onClick={() => setPagina((atual) => Math.min(totalPaginas, atual + 1))}>
                  Próxima página
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>

      <Modal
        open={Boolean(resultadoAberto)}
        onOpenChange={(v) => !v && setResultadoAberto(null)}
        title="Concluir visita — registrar resultado"
        description={resultadoAberto?.case_item?.citizen?.full_name}
      >
        <div className="space-y-4">
          <div className="rounded-xl bg-muted px-3 py-2 text-xs text-muted-foreground">
            {resultadoAberto?.case_item?.protocol} · Agendada para {formatarData(resultadoAberto?.scheduled_date ?? null)}
            {resultadoAberto?.scheduled_time ? ` às ${resultadoAberto.scheduled_time}` : ''}
            {resultadoAberto?.case_item?.address ? ` · ${[resultadoAberto.case_item.address.street_type, resultadoAberto.case_item.address.street, resultadoAberto.case_item.address.number, resultadoAberto.case_item.address.neighborhood, resultadoAberto.case_item.address.complement].filter(Boolean).join(', ')}` : ''}
          </div>
          <div className="rounded-lg border border-border px-3 py-2 text-xs" role="status">
            {statusLocalizacao === 'aguardando' ? 'Tentando capturar a localização do dispositivo…' : statusLocalizacao === 'capturada' && localizacao ? `📍 Localização capturada (precisão: ±${Math.round(localizacao.accuracy)} m)` : 'Localização não disponível (não impede o registro).'}
          </div>
          <div className="space-y-1.5">
            <Label>Resultado *</Label>
            <Select value={resultado} onValueChange={setResultado} options={opResultados} placeholder="Selecione…" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="obs-resultado">Detalhe / observação</Label>
            <Textarea id="obs-resultado" value={detalhe} onChange={(e) => setDetalhe(e.target.value)} placeholder="Ex.: casa fechada, vizinho informou que viajou…" />
          </div>
          <details className="rounded-lg border border-border p-3">
            <summary className="cursor-pointer text-sm font-medium">Coletar assinatura do responsável (opcional)</summary>
            <div className="mt-3 space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1"><Label htmlFor="assinante-nome">Nome de quem assinou</Label><Input id="assinante-nome" value={assinanteNome} maxLength={255} onChange={(event) => setAssinanteNome(event.target.value)} /></div>
                <div className="space-y-1"><Label htmlFor="assinante-cpf">CPF de quem assinou</Label><Input id="assinante-cpf" value={assinanteCpf} maxLength={14} onChange={(event) => setAssinanteCpf(event.target.value)} /></div>
              </div>
              <SignaturePad onConfirm={setAssinatura} onClear={() => setAssinatura(null)} />
              {assinatura ? <p className="text-xs font-medium text-emerald-700">Assinatura confirmada para este registro.</p> : null}
            </div>
          </details>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setResultadoAberto(null)}>Cancelar</Button>
            <Button
              carregando={registrar.isPending}
              disabled={!resultado}
              onClick={async () => {
                if (!resultadoAberto) return;
                await registrar.mutateAsync({
                  visitId: resultadoAberto.id, result: resultado, notes: detalhe.trim() || null,
                  capture: {
                    latitude: localizacao?.latitude ?? null, longitude: localizacao?.longitude ?? null,
                    accuracy: localizacao?.accuracy ?? null, captured_at: localizacao?.captured_at ?? null,
                    signature_base64: assinatura,
                    signed_by_name: assinatura ? assinanteNome.trim() || resultadoAberto.case_item?.citizen?.full_name || null : null,
                    signed_by_cpf: assinatura ? assinanteCpf.trim() || null : null,
                  },
                });
                setResultadoAberto(null);
              }}
            >
              Salvar resultado
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(atribuirAberto)}
        onOpenChange={(v) => !v && setAtribuirAberto(null)}
        title="Atribuir entrevistador(a)"
        description={atribuirAberto?.case_item?.citizen?.full_name}
      >
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Deixe em aberto se ainda não sabe quem vai fazer a visita — qualquer entrevistador poderá registrar o resultado depois.
          </p>
          <div className="space-y-1.5">
            <Label>Entrevistador(a)</Label>
            <Select
              value={responsavel}
              onValueChange={setResponsavel}
              options={(equipe ?? []).filter((m) => m.active).map((m) => ({ value: m.id, label: `${m.full_name}${m.role_title ? ` · ${m.role_title}` : ''}` }))}
              placeholder="Em aberto (sem responsável)"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setAtribuirAberto(null)}>Cancelar</Button>
            <Button
              carregando={atribuir.isPending}
              onClick={async () => {
                if (!atribuirAberto) return;
                await atribuir.mutateAsync({ id: atribuirAberto.case_id, memberId: responsavel || null });
                setAtribuirAberto(null);
              }}
            >
              Salvar
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
