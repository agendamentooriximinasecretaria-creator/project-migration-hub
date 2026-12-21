import { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  MapPin,
  Navigation,
  Phone,
  Printer,
  Route,
  Signature,
  UserRound,
  Users,
  WifiOff,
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
import { SignaturePad } from '@/cad/components/SignaturePad';
import { useAuth } from '@/cad/features/auth/AuthProvider';
import {
  useLookups,
  useOrganization,
  useRegisterVisitResult,
  useTeam,
  useVisits,
} from '@/cad/features/hooks';
import { RESULTS } from '@/cad/lib/constants';
import {
  formatarCpf,
  formatarData,
  formatarTelefone,
  hojeISO,
  somenteDigitos,
  urlWhatsApp,
} from '@/cad/lib/utils';
import type { Visit } from '@/cad/lib/types';
import {
  buildRoutingStops,
  formatRoutingAddress,
  googleMapsSearchUrl,
  groupVisitsByNeighborhood,
  isVisitPending,
  wazeSearchUrl,
} from './routing-utils';

type StatusRoteiro = 'pendentes' | 'concluidas';

type CapturaGps = {
  latitude: number;
  longitude: number;
  accuracy: number;
  captured_at: string;
};

function deslocarDataISO(data: string, dias: number): string {
  const valor = new Date(`${data}T12:00:00`);
  valor.setDate(valor.getDate() + dias);
  return `${valor.getFullYear()}-${String(valor.getMonth() + 1).padStart(2, '0')}-${String(valor.getDate()).padStart(2, '0')}`;
}

function semanaAtual(data: string): { inicio: string; fim: string } {
  const dia = new Date(`${data}T12:00:00`).getDay();
  const inicio = deslocarDataISO(data, -((dia + 6) % 7));
  return { inicio, fim: deslocarDataISO(inicio, 6) };
}

function periodoLabel(inicio: string, fim: string): string {
  if (inicio && fim && inicio === fim) return formatarData(inicio);
  if (inicio && fim) return `${formatarData(inicio)} a ${formatarData(fim)}`;
  if (inicio) return `A partir de ${formatarData(inicio)}`;
  if (fim) return `Até ${formatarData(fim)}`;
  return 'Todas as datas';
}

function telefoneHref(phone: string | null | undefined): string | null {
  const digits = somenteDigitos(phone);
  return digits ? `tel:${digits}` : null;
}

function ResultadoVisitaModal({
  visita,
  open,
  canWrite,
  onClose,
}: {
  visita: Visit | null;
  open: boolean;
  canWrite: boolean;
  onClose: () => void;
}) {
  const { data: resultados } = useLookups('result');
  const registrar = useRegisterVisitResult();
  const [resultado, setResultado] = useState('');
  const [detalhe, setDetalhe] = useState('');
  const [localizacao, setLocalizacao] = useState<CapturaGps | null>(null);
  const [statusGps, setStatusGps] = useState<'aguardando' | 'capturada' | 'indisponivel'>('indisponivel');
  const [assinatura, setAssinatura] = useState<string | null>(null);
  const [assinanteNome, setAssinanteNome] = useState('');
  const [assinanteCpf, setAssinanteCpf] = useState('');

  useEffect(() => {
    if (!open || !visita) return;
    setResultado(visita.result_item?.result ?? '');
    setDetalhe(visita.result_item?.notes ?? '');
    setAssinatura(visita.result_item?.signature_base64 ?? null);
    setAssinanteNome(visita.result_item?.signed_by_name ?? visita.case_item?.citizen?.full_name ?? '');
    setAssinanteCpf(visita.result_item?.signed_by_cpf ?? formatarCpf(visita.case_item?.citizen?.cpf));
    setLocalizacao(null);
    setStatusGps('aguardando');

    let ativo = true;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setStatusGps('indisponivel');
      return () => { ativo = false; };
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (!ativo) return;
        setLocalizacao({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
          captured_at: new Date(position.timestamp).toISOString(),
        });
        setStatusGps('capturada');
      },
      () => { if (ativo) setStatusGps('indisponivel'); },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 },
    );

    return () => { ativo = false; };
  }, [open, visita?.id]);

  const opcoesResultado = useMemo(
    () => resultados?.length
      ? resultados.map((item) => ({ value: item.value, label: item.label }))
      : RESULTS.map((item) => ({ value: item.value, label: item.label })),
    [resultados],
  );

  const endereco = visita?.case_item?.address;
  const addressLabel = formatRoutingAddress(endereco ?? null);

  return (
    <Modal
      open={open && Boolean(visita)}
      onOpenChange={(value) => { if (!value) onClose(); }}
      title="Registrar resultado da visita"
      description={visita?.case_item?.citizen?.full_name ?? 'Família atendida'}
    >
      <div className="space-y-4">
        <div className="rounded-xl bg-muted px-3 py-2 text-xs text-muted-foreground">
          <p className="font-semibold text-foreground">{visita?.case_item?.protocol ?? 'Visita domiciliar'}</p>
          <p className="mt-1">{addressLabel || 'Endereço não cadastrado'}</p>
          <p className="mt-1">
            {visita?.scheduled_date ? formatarData(visita.scheduled_date) : 'Data não informada'}
            {visita?.scheduled_time ? ` · ${visita.scheduled_time}` : ''}
          </p>
        </div>

        <div className="rounded-lg border border-border px-3 py-2 text-xs" role="status" aria-live="polite">
          {statusGps === 'aguardando'
            ? 'Tentando capturar a localização GPS do dispositivo…'
            : statusGps === 'capturada' && localizacao
              ? `Localização capturada · precisão aproximada de ±${Math.round(localizacao.accuracy)} m.`
              : 'GPS indisponível neste dispositivo. O registro continua permitido.'}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="routing-result">Resultado da visita *</Label>
          <Select
            value={resultado}
            onValueChange={setResultado}
            options={opcoesResultado}
            placeholder="Selecione o resultado…"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="routing-result-notes">Observação do atendimento</Label>
          <Textarea
            id="routing-result-notes"
            value={detalhe}
            onChange={(event) => setDetalhe(event.target.value)}
            placeholder="Descreva o resultado, pendências ou informações importantes…"
            rows={3}
          />
        </div>

        <details className="rounded-lg border border-border p-3">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-sm font-medium">
            <span className="flex items-center gap-2"><Signature className="h-4 w-4" /> Assinatura do responsável (opcional)</span>
            <ChevronDown className="h-4 w-4 text-muted-foreground" />
          </summary>
          <div className="mt-3 space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="routing-signed-name">Nome de quem assinou</Label>
                <Input id="routing-signed-name" value={assinanteNome} maxLength={255} onChange={(event) => setAssinanteNome(event.target.value)} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="routing-signed-cpf">CPF de quem assinou</Label>
                <Input id="routing-signed-cpf" value={assinanteCpf} maxLength={14} onChange={(event) => setAssinanteCpf(event.target.value)} />
              </div>
            </div>
            <SignaturePad onConfirm={setAssinatura} onClear={() => setAssinatura(null)} />
            {assinatura ? <p className="text-xs font-medium text-emerald-700">Assinatura adicionada ao registro.</p> : null}
          </div>
        </details>

        <div className="rounded-lg bg-muted/70 px-3 py-2 text-xs text-muted-foreground">
          Sem sinal? O resultado, as coordenadas disponíveis e a assinatura serão guardados na fila offline criptografada e enviados quando a conexão voltar.
        </div>

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
          <Button
            type="button"
            disabled={!canWrite || !resultado || registrar.isPending}
            carregando={registrar.isPending}
            onClick={async () => {
              if (!visita || !resultado) return;
              await registrar.mutateAsync({
                visitId: visita.id,
                result: resultado,
                notes: detalhe.trim() || null,
                capture: {
                  latitude: localizacao?.latitude ?? null,
                  longitude: localizacao?.longitude ?? null,
                  accuracy: localizacao?.accuracy ?? null,
                  captured_at: localizacao?.captured_at ?? null,
                  signature_base64: assinatura,
                  signed_by_name: assinatura ? assinanteNome.trim() || visita.case_item?.citizen?.full_name || null : null,
                  signed_by_cpf: assinatura ? assinanteCpf.trim() || null : null,
                },
              });
              onClose();
            }}
          >
            Salvar resultado
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export function RoutingPage() {
  const { canWrite, sessao, perfil } = useAuth();
  const { data: equipe = [] } = useTeam();
  const { data: organizacao } = useOrganization();
  const hoje = hojeISO();
  const [dataInicio, setDataInicio] = useState(hoje);
  const [dataFim, setDataFim] = useState(hoje);
  const [entrevistador, setEntrevistador] = useState('todos');
  const [bairro, setBairro] = useState('todos');
  const [statusRoteiro, setStatusRoteiro] = useState<StatusRoteiro>('pendentes');
  const [visitaSelecionada, setVisitaSelecionada] = useState<Visit | null>(null);

  const filtros = useMemo(() => ({
    status: 'todos' as const,
    interviewer_id: entrevistador,
    date_from: dataInicio || undefined,
    date_to: dataFim || undefined,
  }), [entrevistador, dataInicio, dataFim]);

  const { data: visitas = [], isLoading, isError, error } = useVisits(filtros);
  const meuEntrevistador = useMemo(
    () => equipe.find((membro) => membro.profile_id === sessao?.user.id && membro.active) ?? null,
    [equipe, sessao?.user.id],
  );

  const visitasPeriodo = useMemo(
    () => visitas.filter((visit) => (
      (!dataInicio || (visit.scheduled_date ?? '') >= dataInicio)
      && (!dataFim || (visit.scheduled_date ?? '') <= dataFim)
      && visit.status !== 'cancelado'
    )),
    [visitas, dataInicio, dataFim],
  );

  const bairrosDisponiveis = useMemo(() => {
    const items = new Set(visitasPeriodo.map((visit) => visit.case_item?.address?.neighborhood?.trim()).filter((value): value is string => Boolean(value)));
    return Array.from(items).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [visitasPeriodo]);

  const visitasComBairro = useMemo(
    () => bairro === 'todos'
      ? visitasPeriodo
      : visitasPeriodo.filter((visit) => (
        (visit.case_item?.address?.neighborhood?.trim() || 'Bairro não informado')
          .toLocaleLowerCase('pt-BR') === bairro.toLocaleLowerCase('pt-BR')
      )),
    [visitasPeriodo, bairro],
  );

  const metricas = useMemo(() => {
    const concluidas = visitasComBairro.filter((visit) => visit.status === 'realizado');
    const pendentes = visitasComBairro.filter(isVisitPending);
    const comGps = concluidas.filter((visit) => (
      visit.result_item?.latitude != null && visit.result_item?.longitude != null
    ));
    const bairros = new Set(visitasComBairro.map((visit) => (
      visit.case_item?.address?.neighborhood?.trim() || 'Bairro não informado'
    )));
    return {
      total: visitasComBairro.length,
      concluidas: concluidas.length,
      pendentes: pendentes.length,
      comGps: comGps.length,
      taxaGps: concluidas.length ? Math.round((comGps.length / concluidas.length) * 100) : 0,
      bairros: bairros.size,
    };
  }, [visitasComBairro]);

  const clusters = useMemo(() => groupVisitsByNeighborhood(visitasComBairro)
    .map((cluster) => ({
      ...cluster,
      visits: cluster.visits.filter((visit) => statusRoteiro === 'concluidas'
        ? visit.status === 'realizado'
        : isVisitPending(visit)),
    }))
    .filter((cluster) => cluster.visits.length > 0),
  [visitasComBairro, statusRoteiro]);

  const paradas = useMemo(
    () => buildRoutingStops(clusters.flatMap((cluster) => cluster.visits)),
    [clusters],
  );

  const entrevistadorLabel = entrevistador === 'todos'
    ? 'Todas as rotas'
    : equipe.find((membro) => membro.id === entrevistador)?.full_name ?? 'Entrevistador selecionado';
  const organizacaoAtual = organizacao ?? perfil?.organization ?? null;
  const nomeEntrevistadorImpresso = entrevistador === 'todos'
    ? 'Equipe de campo'
    : equipe.find((membro) => membro.id === entrevistador)?.full_name ?? 'Entrevistador selecionado';

  const aplicarPeriodoRapido = (periodo: 'hoje' | 'amanha' | 'semana') => {
    if (periodo === 'hoje') {
      setDataInicio(hoje);
      setDataFim(hoje);
    } else if (periodo === 'amanha') {
      const amanha = deslocarDataISO(hoje, 1);
      setDataInicio(amanha);
      setDataFim(amanha);
    } else {
      const semana = semanaAtual(hoje);
      setDataInicio(semana.inicio);
      setDataFim(semana.fim);
    }
    setBairro('todos');
  };

  const aplicarMinhasRotas = () => {
    if (!meuEntrevistador) {
      toast.error('Seu usuário ainda não está vinculado a um entrevistador ativo na equipe.');
      return;
    }
    setEntrevistador(meuEntrevistador.id);
  };

  const dataLabel = periodoLabel(dataInicio, dataFim);

  return (
    <>
      <div className="routing-no-print">
        <PageHeader
          titulo="Roteirização Inteligente"
          descricao="Planeje as paradas por bairro, organize as visitas e registre a execução em campo."
          acoes={
            <Button type="button" size="sm" variant="outline" disabled={paradas.length === 0} onClick={() => window.print()}>
              <Printer className="h-4 w-4" /> Imprimir roteiro
            </Button>
          }
        />

        <Card className="mb-4">
          <CardContent className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="space-y-1">
              <Label htmlFor="routing-date">Data do roteiro</Label>
              <Input
                id="routing-date"
                type="date"
                value={dataInicio === dataFim ? dataInicio : ''}
                onChange={(event) => {
                  setDataInicio(event.target.value);
                  setDataFim(event.target.value);
                  setBairro('todos');
                }}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="routing-interviewer">Entrevistador</Label>
              <Select
                aria-label="Filtrar por entrevistador"
                value={entrevistador}
                onValueChange={setEntrevistador}
                options={[
                  { value: 'todos', label: 'Todas as rotas' },
                  ...equipe.filter((membro) => membro.active).map((membro) => ({ value: membro.id, label: membro.full_name })),
                ]}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="routing-neighborhood">Bairro / microrregião</Label>
              <Select
                aria-label="Filtrar por bairro"
                value={bairro}
                onValueChange={setBairro}
                options={[
                  { value: 'todos', label: 'Todos os bairros' },
                  ...bairrosDisponiveis.map((item) => ({ value: item, label: item })),
                ]}
              />
            </div>
            <div className="space-y-1">
              <Label>Status das paradas</Label>
              <div className="grid grid-cols-2 gap-2">
                <Button type="button" size="sm" variant={statusRoteiro === 'pendentes' ? 'default' : 'outline'} onClick={() => setStatusRoteiro('pendentes')}>Pendentes</Button>
                <Button type="button" size="sm" variant={statusRoteiro === 'concluidas' ? 'default' : 'outline'} onClick={() => setStatusRoteiro('concluidas')}>Concluídas</Button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 sm:col-span-2 xl:col-span-4">
              <span className="flex items-center text-xs font-medium text-muted-foreground">Período rápido:</span>
              <Button type="button" size="sm" variant="outline" onClick={() => aplicarPeriodoRapido('hoje')}>Hoje</Button>
              <Button type="button" size="sm" variant="outline" onClick={() => aplicarPeriodoRapido('amanha')}>Amanhã</Button>
              <Button type="button" size="sm" variant="outline" onClick={() => aplicarPeriodoRapido('semana')}>Esta semana</Button>
              <Button type="button" size="sm" variant={entrevistador === 'todos' ? 'secondary' : 'outline'} onClick={() => setEntrevistador('todos')}>Todas as rotas</Button>
              <Button type="button" size="sm" variant={entrevistador !== 'todos' ? 'secondary' : 'outline'} disabled={!meuEntrevistador} onClick={aplicarMinhasRotas}>Minhas rotas</Button>
            </div>
            <div className="text-xs text-muted-foreground sm:col-span-2 xl:col-span-4">
              Período selecionado: <strong>{dataLabel}</strong>
            </div>
          </CardContent>
        </Card>

        <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
          <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Famílias no roteiro</p><p className="mt-1 text-2xl font-bold tabular-nums">{metricas.total}</p></CardContent></Card>
          <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Concluídas / pendentes</p><p className="mt-1 text-2xl font-bold tabular-nums">{metricas.concluidas}<span className="text-muted-foreground"> / </span>{metricas.pendentes}</p></CardContent></Card>
          <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Conclusões com GPS</p><p className="mt-1 text-2xl font-bold tabular-nums">{metricas.comGps}<span className="text-sm font-medium text-muted-foreground"> · {metricas.taxaGps}%</span></p></CardContent></Card>
          <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Bairros contemplados</p><p className="mt-1 text-2xl font-bold tabular-nums">{metricas.bairros}</p></CardContent></Card>
        </div>

        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold">Sequência das paradas</h2>
            <p className="text-xs text-muted-foreground">{entrevistadorLabel} · {metricas.pendentes} pendentes · {metricas.concluidas} concluídas</p>
          </div>
          <Badge className="gap-1"><Route className="h-3 w-3" /> {paradas.length} parada(s) nesta visualização</Badge>
        </div>
      </div>

      {isError ? (
        <Card><CardContent className="p-5 text-sm text-destructive">{error instanceof Error ? error.message : 'Não foi possível carregar as visitas do município.'}</CardContent></Card>
      ) : isLoading ? (
        <Card><ListaSkeleton linhas={6} /></Card>
      ) : clusters.length === 0 ? (
        <Card><CardContent className="p-5"><EmptyState icone={<ClipboardCheck className="h-5 w-5" />} titulo="Nenhuma parada neste filtro" descricao="Ajuste o período, o entrevistador, o bairro ou o status para localizar visitas." /></CardContent></Card>
      ) : (
        <div className="space-y-4">
          {clusters.map((cluster) => {
            let numeroParada = paradas.findIndex((stop) => stop.visit.id === cluster.visits[0]?.id) + 1;
            return (
              <Card key={cluster.neighborhood} className="overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/40 px-4 py-3">
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-primary" />
                    <h3 className="font-semibold">{cluster.neighborhood}</h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge>{cluster.pendingCount} visita(s) pendente(s)</Badge>
                    <Badge variant="outline">{cluster.visits.length} nesta visualização</Badge>
                  </div>
                </div>
                <div className="divide-y divide-border">
                  {cluster.visits.map((visit) => {
                    const index = paradas.findIndex((stop) => stop.visit.id === visit.id);
                    const stopNumber = index >= 0 ? paradas[index]!.stopNumber : numeroParada++;
                    const citizen = visit.case_item?.citizen;
                    const address = visit.case_item?.address;
                    const fullAddress = formatRoutingAddress(address ?? null);
                    const googleHref = googleMapsSearchUrl(address ?? null);
                    const wazeHref = wazeSearchUrl(address ?? null);
                    const phone = citizen?.mobile || citizen?.phone || null;
                    const phoneLink = telefoneHref(phone);
                    const whatsappLink = urlWhatsApp(phone, `Olá, ${citizen?.full_name ?? 'família'}. A equipe está a caminho da visita domiciliar agendada.`);
                    return (
                      <article key={visit.id} className="p-4">
                        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge className="font-mono">Parada #{stopNumber}</Badge>
                              {visit.status === 'realizado'
                                ? <Badge className="bg-emerald-50 text-emerald-800 ring-emerald-200">Concluída</Badge>
                                : <Badge className="bg-amber-50 text-amber-800 ring-amber-200">Pendente</Badge>}
                              <span className="text-xs text-muted-foreground">{visit.member?.full_name ?? 'Sem entrevistador atribuído'}</span>
                            </div>
                            <h4 className="mt-2 text-base font-semibold">{citizen?.full_name ?? 'Família sem responsável identificado'}</h4>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              {citizen?.nis ? `NIS: ${citizen.nis}` : citizen?.cpf ? `CPF: ${formatarCpf(citizen.cpf)}` : 'NIS / CPF não informado'}
                              {visit.case_item?.protocol ? ` · Protocolo ${visit.case_item.protocol}` : ''}
                            </p>
                            <div className="mt-3 grid gap-3 sm:grid-cols-2">
                              <div>
                                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Endereço completo</p>
                                <p className="mt-1 text-sm">{fullAddress || 'Endereço não cadastrado'}</p>
                              </div>
                              <div className="rounded-lg border border-amber-300 bg-amber-50/70 p-3 dark:border-amber-900 dark:bg-amber-950/20">
                                <p className="text-[11px] font-bold uppercase tracking-wide text-amber-900 dark:text-amber-200">Ponto de referência / complemento</p>
                                <p className="mt-1 text-sm font-medium text-amber-950 dark:text-amber-100">{address?.complement?.trim() || 'Não informado no cadastro atual'}</p>
                              </div>
                            </div>
                            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                              <span className="flex items-center gap-1.5 text-muted-foreground"><CalendarDays className="h-3.5 w-3.5" /> {visit.scheduled_date ? formatarData(visit.scheduled_date) : 'Data não definida'}{visit.scheduled_time ? ` · ${visit.scheduled_time}` : ''}</span>
                              <span className="flex items-center gap-1.5 text-muted-foreground"><Users className="h-3.5 w-3.5" /> {visit.member?.full_name ?? 'Responsável em aberto'}</span>
                              {phone ? <span className="flex items-center gap-1.5"><Phone className="h-3.5 w-3.5" /><a className="underline underline-offset-2" href={phoneLink ?? undefined}>{formatarTelefone(phone)}</a></span> : <span className="text-muted-foreground">Telefone não cadastrado</span>}
                            </div>
                          </div>
                          <div className="flex shrink-0 flex-wrap gap-2 lg:max-w-56 lg:justify-end">
                            {googleHref ? <a className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-2 text-xs font-medium hover:bg-muted" href={googleHref} target="_blank" rel="noopener noreferrer"><Navigation className="h-3.5 w-3.5" /> Navegar no Mapa</a> : null}
                            {wazeHref ? <a className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-2 text-xs font-medium hover:bg-muted" href={wazeHref} target="_blank" rel="noopener noreferrer">Waze</a> : null}
                            {whatsappLink ? <a className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-2 text-xs font-medium hover:bg-muted" href={whatsappLink} target="_blank" rel="noopener noreferrer">WhatsApp</a> : null}
                            {visit.case_item?.citizen_id ? <a className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-2 text-xs font-medium hover:bg-muted" href={`/cidadaos/${visit.case_item.citizen_id}`} target="_blank" rel="noopener noreferrer"><UserRound className="h-3.5 w-3.5" /> Ficha 360°</a> : null}
                            {canWrite && visit.status !== 'realizado' ? <Button type="button" size="sm" onClick={() => setVisitaSelecionada(visit)}><ClipboardCheck className="h-3.5 w-3.5" /> Registrar visita</Button> : null}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <div className="routing-print-sheet">
        <header className="routing-print-header">
          <h1>{organizacaoAtual?.name ?? 'CADvisita.app'}</h1>
          <p>{organizacaoAtual?.acronym ? `${organizacaoAtual.acronym} · ` : ''}{organizacaoAtual?.city ?? ''}{organizacaoAtual?.state ? ` / ${organizacaoAtual.state}` : ''}</p>
          <h2>Folha de Campo — Roteiro de Visitas</h2>
          <div className="routing-print-meta">
            <span><strong>Data:</strong> {dataLabel}</span>
            <span><strong>Entrevistador:</strong> {nomeEntrevistadorImpresso}</span>
            <span><strong>Emitido em:</strong> {formatarData(hoje)}</span>
          </div>
        </header>
        <table className="routing-print-table">
          <thead>
            <tr><th>Parada</th><th>Nome do cidadão / RF</th><th>Endereço / Referência</th><th>Telefone</th><th>Data / hora / resultado / assinatura</th></tr>
          </thead>
          <tbody>
            {paradas.map((stop) => {
              const citizen = stop.visit.case_item?.citizen;
              const phone = citizen?.mobile || citizen?.phone || '';
              return (
                <tr key={stop.visit.id}>
                  <td>#{stop.stopNumber}<br /><small>{stop.neighborhood}</small></td>
                  <td><strong>{citizen?.full_name ?? 'Não informado'}</strong><br /><small>{citizen?.nis ? `NIS: ${citizen.nis}` : citizen?.cpf ? `CPF: ${formatarCpf(citizen.cpf)}` : ''}</small></td>
                  <td>{formatRoutingAddress(stop.visit.case_item?.address ?? null)}<br /><strong>Referência:</strong> {stop.visit.case_item?.address?.complement || 'Não informada'}</td>
                  <td>{phone ? formatarTelefone(phone) : '—'}</td>
                  <td><span className="routing-writing-line">Data / hora:</span><span className="routing-writing-line">Resultado / anotação:</span><span className="routing-writing-line">Assinatura:</span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <footer className="routing-print-footer">
          Total de paradas: {paradas.length} · Documento de apoio para uso da equipe de campo.
        </footer>
      </div>

      <ResultadoVisitaModal
        visita={visitaSelecionada}
        open={Boolean(visitaSelecionada)}
        canWrite={canWrite}
        onClose={() => setVisitaSelecionada(null)}
      />
    </>
  );
}
