import { useEffect, useMemo, useState } from 'react';
import { Link } from '@/lib/cad-navigation';
import {
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  MapPin,
  Pencil,
  Search,
  UserRound,
  XCircle,
} from 'lucide-react';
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
  Paginacao,
  Select,
  Textarea,
} from '@/cad/components/ui';
import { PageHeader } from '@/cad/components/PageHeader';
import { VisitStatusBadge } from '@/cad/components/StatusBadges';
import { useAuth } from '@/cad/features/auth/AuthProvider';
import {
  useAssignCase,
  useLookups,
  useRegisterVisitResult,
  useTeam,
  useUpdateVisit,
  useVisits,
} from '@/cad/features/hooks';
import { RESULTS, RESULT_LABEL, VISIT_STATUSES } from '@/cad/lib/constants';
import { cn, formatarCpf, formatarData, formatarDataHora, formatarTelefone, idade, hojeISO } from '@/cad/lib/utils';
import type { Visit, VisitStatus } from '@/cad/lib/types';

export function VisitsPage() {
  const { canWrite } = useAuth();
  const { data: equipe } = useTeam();
  const { data: resultados } = useLookups('result');
  const [status, setStatus] = useState<VisitStatus | 'todos'>('todos');
  const [entrevistador, setEntrevistador] = useState('todos');
  const [busca, setBusca] = useState('');
  const [resultadoAberto, setResultadoAberto] = useState<Visit | null>(null);
  const [atribuirAberto, setAtribuirAberto] = useState<Visit | null>(null);
  const [resultado, setResultado] = useState('');
  const [detalhe, setDetalhe] = useState('');
  const [responsavel, setResponsavel] = useState('');
  const [pagina, setPagina] = useState(1);
  const POR_PAGINA = 30;

  const { data: visitas, isLoading, isError, error } = useVisits({ status, interviewer_id: entrevistador, search: busca });
  const atualizar = useUpdateVisit();
  const registrar = useRegisterVisitResult();
  const atribuir = useAssignCase();

  useEffect(() => {
    setPagina(1);
  }, [status, entrevistador, busca]);

  const opResultados = useMemo(
    () => (resultados?.length ? resultados.map((r) => ({ value: r.value, label: r.label })) : RESULTS.map((r) => ({ value: r.value, label: r.label }))),
    [resultados],
  );

  const todas = visitas ?? [];
  const hoje = hojeISO();
  const totalPaginas = Math.max(1, Math.ceil(todas.length / POR_PAGINA));
  const visiveis = todas.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA);

  const contagens = useMemo(() => {
    const mapa = new Map<string, number>();
    todas.forEach((v) => mapa.set(v.status, (mapa.get(v.status) ?? 0) + 1));
    return mapa;
  }, [todas]);

  const abertas = todas.filter((v) => v.status !== 'realizado' && v.status !== 'cancelado').length;

  return (
    <>
      <PageHeader
        titulo="Visitas domiciliares"
        descricao="Lista única de visitas (ordens de serviço). Filtre o que interessa e registre o resultado em dois cliques."
      />

      {/* O que precisa da sua atenção agora */}
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Button
          variant={status === 'todos' ? 'default' : 'outline'}
          className="h-auto flex-col items-start gap-0.5 py-3"
          onClick={() => setStatus('todos')}
        >
          <span className="text-xs font-medium opacity-80">Todas</span>
          <span className="text-xl font-bold tabular-nums">{todas.length}</span>
        </Button>
        <Button
          variant={status === 'agendado' || status === 'pendente' || status === 'reagendado' ? 'default' : 'outline'}
          className="h-auto flex-col items-start gap-0.5 py-3"
          onClick={() => setStatus('todos')}
        >
          <span className="text-xs font-medium opacity-80">Abertas</span>
          <span className="text-xl font-bold tabular-nums text-amber-700 dark:text-amber-300">{abertas}</span>
        </Button>
        <Button
          variant={status === 'realizado' ? 'default' : 'outline'}
          className="h-auto flex-col items-start gap-0.5 py-3"
          onClick={() => setStatus('realizado')}
        >
          <span className="text-xs font-medium opacity-80">Realizadas</span>
          <span className="text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-300">{contagens.get('realizado') ?? 0}</span>
        </Button>
        <Button
          variant={status === 'nao_realizado' || status === 'cancelado' ? 'default' : 'outline'}
          className="h-auto flex-col items-start gap-0.5 py-3"
          onClick={() => setStatus('nao_realizado')}
        >
          <span className="text-xs font-medium opacity-80">Não realizadas</span>
          <span className="text-xl font-bold tabular-nums text-rose-700 dark:text-rose-300">
            {(contagens.get('nao_realizado') ?? 0) + (contagens.get('cancelado') ?? 0)}
          </span>
        </Button>
      </div>

      <Card className="mb-4">
        <CardContent className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-3">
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
            value={entrevistador}
            onValueChange={setEntrevistador}
            options={[
              { value: 'todos', label: 'Todos os responsáveis' },
              ...(equipe ?? []).map((m) => ({ value: m.id, label: m.full_name })),
            ]}
          />
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        {isError ? (
          <p className="p-6 text-sm text-rose-700">{(error as Error).message}</p>
        ) : isLoading ? (
          <ListaSkeleton linhas={7} />
        ) : todas.length === 0 ? (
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
                const atrasada = Boolean(v.scheduled_date && v.scheduled_date < hoje)
                  && (v.status === 'pendente' || v.status === 'reagendado');
                const endereco = v.case_item?.address;
                const cidadao = v.case_item?.citizen;
                return (
                  <div key={v.id} className={cn('p-4', atrasada && 'border-l-4 border-destructive bg-destructive/10')}>
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link to={`/casos/${v.case_id}`} className="font-semibold hover:underline">
                            {cidadao?.full_name ?? 'Cidadão'}
                          </Link>
                          <VisitStatusBadge status={v.status} />
                          {atrasada ? <Badge className="bg-destructive/10 text-destructive ring-destructive/20">Fora do prazo</Badge> : null}
                          {semResponsavel && v.status !== 'realizado' ? (
                            <Badge className="bg-amber-50 text-amber-700 ring-amber-200">
                              <UserRound className="mr-0.5 h-3 w-3" /> Sem entrevistador
                            </Badge>
                          ) : null}
                        </div>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {v.case_item?.protocol} · Agendada: <strong>{formatarData(v.scheduled_date)}</strong>
                          {v.scheduled_time ? ` às ${v.scheduled_time}` : ''} · Entrevistador(a): {v.member?.full_name ?? 'em aberto'}
                        </p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                          <span className="inline-flex items-center gap-1">
                            <UserRound className="h-3 w-3" />
                            {formatarCpf(cidadao?.cpf)} · {formatarTelefone(cidadao?.mobile)}
                            {idade(cidadao?.birth_date) ? ` · ${idade(cidadao?.birth_date)} anos` : ''}
                          </span>
                          {endereco ? (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3 w-3" />
                              {[endereco.street_type, endereco.street, endereco.number, endereco.neighborhood].filter(Boolean).join(', ') || 'Sem endereço'}
                            </span>
                          ) : null}
                        </p>
                        {v.actual_date ? (
                          <p className="text-xs text-muted-foreground">Realizada em {formatarDataHora(v.actual_date)}</p>
                        ) : null}
                        {v.result_item ? (
                          <p className="mt-1 text-sm">
                            Resultado: <strong>{RESULT_LABEL[v.result_item.result] ?? v.result_item.result}</strong>
                            {v.result_item.notes ? ` — ${v.result_item.notes}` : ''}
                          </p>
                        ) : null}
                      </div>
                      {canWrite ? (
                        <div className="flex flex-wrap gap-2 sm:justify-end">
                          {v.status !== 'realizado' && v.status !== 'cancelado' ? (
                            <>
                              <Button size="sm" onClick={() => {
                                setResultadoAberto(v);
                                setResultado(v.result_item?.result ?? '');
                                setDetalhe(v.result_item?.notes ?? '');
                              }}>
                                <CheckCircle2 className="h-3.5 w-3.5" /> Concluir visita
                              </Button>
                              <Button variant="outline" size="sm" onClick={() => {
                                setAtribuirAberto(v);
                                setResponsavel(v.interviewer_id ?? '');
                              }}>
                                <Pencil className="h-3.5 w-3.5" /> {semResponsavel ? 'Atribuir' : 'Trocar resp.'}
                              </Button>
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
                              setResultadoAberto(v);
                              setResultado(v.result_item?.result ?? '');
                              setDetalhe(v.result_item?.notes ?? '');
                            }}>
                              <ClipboardList className="h-3.5 w-3.5" /> Ver / corrigir resultado
                            </Button>
                          )}
                        </div>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
            <Paginacao pagina={pagina} totalPaginas={totalPaginas} total={todas.length} aoMudar={setPagina} />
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
            {resultadoAberto?.case_item?.address ? ` · ${[resultadoAberto.case_item.address.street, resultadoAberto.case_item.address.neighborhood].filter(Boolean).join(', ')}` : ''}
          </div>
          <div className="space-y-1.5">
            <Label>Resultado *</Label>
            <Select value={resultado} onValueChange={setResultado} options={opResultados} placeholder="Selecione…" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="obs-resultado">Detalhe / observação</Label>
            <Textarea id="obs-resultado" value={detalhe} onChange={(e) => setDetalhe(e.target.value)} placeholder="Ex.: casa fechada, vizinho informou que viajou…" />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setResultadoAberto(null)}>Cancelar</Button>
            <Button
              carregando={registrar.isPending}
              disabled={!resultado}
              onClick={async () => {
                if (!resultadoAberto) return;
                await registrar.mutateAsync({ visitId: resultadoAberto.id, result: resultado, notes: detalhe.trim() || null });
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
