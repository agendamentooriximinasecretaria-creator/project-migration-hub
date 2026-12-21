import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from '@/lib/cad-navigation';
import { Download, Eye, FileSpreadsheet, Plus, RotateCcw, Search, Trash2 } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  Input,
  ListaSkeleton,
  Modal,
  Paginacao,
  Select,
  Textarea,
} from '@/cad/components/ui';
import { PageHeader } from '@/cad/components/PageHeader';
import { CadUnicoValidityBadge } from '@/cad/components/CadUnicoValidityBadge';
import { SituationBadge, TempoEsperaBadge, VisitStatusBadge } from '@/cad/components/StatusBadges';
import { useAuth } from '@/cad/features/auth/AuthProvider';
import { useAssignCase, useCases, useDeleteCase, useNeighborhoods, useReferenceYears, useRestoreCase, useTeam } from '@/cad/features/hooks';
import {
  CASE_TYPE_LABEL,
  getSituationSelectPresentation,
  getVisitStatusSelectPresentation,
  RESULT_LABEL,
  SITUATIONS,
  VISIT_STATUSES,
} from '@/cad/lib/constants';
import { cn, formatarCpf, formatarData, formatarTelefone, hojeISO } from '@/cad/lib/utils';
import { exportarCsv, exportarExcel } from '@/cad/lib/export';
import type { CaseFilters, CaseType, ServiceCase, Situation, VisitStatus } from '@/cad/lib/types';

const MESES = Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: String(i + 1).padStart(2, '0') }));

export function CasesPage({ tipo }: { tipo?: CaseType  | undefined}) {
  const { canWrite, canManage } = useAuth();
  const navegar = useNavigate();
  const { data: equipe } = useTeam();
  const { data: anos } = useReferenceYears();
  const { data: bairros = [] } = useNeighborhoods();

  const [busca, setBusca] = useState('');
  const [buscaAplicada, setBuscaAplicada] = useState('');
  const [status, setStatus] = useState<VisitStatus | 'todos'>('todos');
  const [situacao, setSituacao] = useState<Situation | 'todos'>('todos');
  const [entrevistador, setEntrevistador] = useState('todos');
  const [bairro, setBairro] = useState('todos');
  const [ano, setAno] = useState<string>('todos');
  const [mes, setMes] = useState<string>('todos');
  const [incluirExcluidos, setIncluirExcluidos] = useState(false);
  const [pagina, setPagina] = useState(1);
  const [excluir, setExcluir] = useState<ServiceCase | null>(null);
  const [motivo, setMotivo] = useState('');

  const excluirMut = useDeleteCase();
  const restaurarMut = useRestoreCase();
  const atribuirMut = useAssignCase();

  useEffect(() => {
    const t = window.setTimeout(() => {
      setBuscaAplicada(busca);
      setPagina(1);
    }, 300);
    return () => window.clearTimeout(t);
  }, [busca]);

  const filtros: CaseFilters = useMemo(
    () => ({
      search: buscaAplicada,
      case_type: tipo ?? 'todos',
      visit_status: status,
      situation: situacao,
      interviewer_id: entrevistador,
      neighborhood: bairro,
      year: ano === 'todos' ? 'todos' : Number(ano),
      month: mes === 'todos' ? 'todos' : Number(mes),
      include_deleted: incluirExcluidos,
      page: pagina,
      page_size: 20,
    }),
    [buscaAplicada, tipo, status, situacao, entrevistador, bairro, ano, mes, incluirExcluidos, pagina],
  );

  const { data, isLoading, isError, error, isFetching } = useCases(filtros);
  const totalPaginas = Math.max(1, Math.ceil((data?.total ?? 0) / 20));
  const hoje = hojeISO();
  const idsAtrasados = new Set((data?.items ?? []).filter((caso) =>
    Boolean(caso.appointment_date && caso.appointment_date < hoje)
    && (caso.visit_status === 'pendente' || caso.visit_status === 'reagendado')
    && !caso.deleted_at,
  ).map((caso) => caso.id));

  const titulo = tipo === 'inclusao' ? 'Inclusão técnica' : tipo === 'atualizacao' ? 'Atualização cadastral' : 'Atendimentos';

  function limpar() {
    setBusca('');
    setStatus('todos');
    setSituacao('todos');
    setEntrevistador('todos');
    setBairro('todos');
    setAno('todos');
    setMes('todos');
    setIncluirExcluidos(false);
    setPagina(1);
  }

  function linhasExport() {
    return (data?.items ?? []).map((c) => ({
      Protocolo: c.protocol,
      Tipo: CASE_TYPE_LABEL[c.case_type],
      Cidadão: c.citizen?.full_name ?? '',
      CPF: formatarCpf(c.citizen?.cpf),
      NIS: c.citizen?.nis ?? '',
      'Celular / WhatsApp principal': formatarTelefone(c.citizen?.mobile),
      'Telefone de recado': formatarTelefone(c.citizen?.phone),
      Bairro: c.address?.neighborhood ?? '',
      Endereço: [c.address?.street_type, c.address?.street, c.address?.number].filter(Boolean).join(' '),
      'Ponto de referência': c.address?.complement ? `Ponto de referência: ${c.address.complement}` : '',
      Agendamento: formatarData(c.appointment_date),
      Horário: c.appointment_time ?? '',
      Situação: c.situation ?? '',
      Status: c.visit_status,
      Resultado: c.result ? RESULT_LABEL[c.result] ?? c.result : '',
      Detalhe: c.result_detail ?? '',
      Entrevistador: c.assigned_member?.full_name ?? '',
      Recepção: c.reception_member?.full_name ?? '',
      Observação: c.observation ?? '',
      Excluído: c.deleted_at ? formatarData(c.deleted_at) : '',
      Motivo: c.deleted_reason ?? '',
    }));
  }

  return (
    <>
      <PageHeader
        titulo={titulo}
        descricao="Casos de atendimento com histórico permanente, filtros e exportação."
        acoes={
          <>
            <Button variant="outline" size="sm" onClick={() => exportarCsv('casos.csv', linhasExport())} disabled={!data?.items.length}>
              <Download className="h-4 w-4" /> CSV
            </Button>
            <Button variant="outline" size="sm" onClick={() => exportarExcel('casos.xlsx', linhasExport())} disabled={!data?.items.length}>
              <FileSpreadsheet className="h-4 w-4" /> Excel
            </Button>
            {canWrite ? (
              <Button onClick={() => navegar(`/casos/novo?tipo=${tipo ?? 'inclusao'}`)}>
                <Plus className="h-4 w-4" /> Novo caso
              </Button>
            ) : null}
          </>
        }
      />

      <Card className="mb-4">
        <CardContent className="space-y-3 p-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar por nome, CPF, NIS, protocolo, endereço ou observação…"
              className="pl-9"
              aria-label="Buscar casos"
            />
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
            <Select
              aria-label="Status da visita"
              value={status}
              onValueChange={(v) => {
                setStatus(v as VisitStatus | 'todos');
                setPagina(1);
              }}
              options={[{ value: 'todos', label: 'Todos os status' }, ...VISIT_STATUSES.map((s) => ({ value: s.value, label: s.label, ...getVisitStatusSelectPresentation(s.value) }))]}
            />
            <Select
              aria-label="Situação"
              value={situacao}
              onValueChange={(v) => {
                setSituacao(v as Situation | 'todos');
                setPagina(1);
              }}
              options={[{ value: 'todos', label: 'Todas as situações' }, ...SITUATIONS.map((s) => ({ value: s.value, label: s.label, ...getSituationSelectPresentation(s.value) }))]}
            />
            <Select
              aria-label="Entrevistador"
              value={entrevistador}
              onValueChange={(v) => {
                setEntrevistador(v);
                setPagina(1);
              }}
              options={[{ value: 'todos', label: 'Todos os entrevistadores' }, ...(equipe ?? []).map((m) => ({ value: m.id, label: m.full_name }))]}
            />
            <Select
              aria-label="Bairro"
              value={bairro}
              onValueChange={(v) => { setBairro(v); setPagina(1); }}
              options={[{ value: 'todos', label: 'Todos os bairros' }, ...bairros.map((item) => ({ value: item, label: item }))]}
            />
            <Select
              aria-label="Ano"
              value={ano}
              onValueChange={(v) => {
                setAno(v);
                setPagina(1);
              }}
              options={[{ value: 'todos', label: 'Todos os anos' }, ...(anos ?? []).map((y) => ({ value: String(y.year), label: String(y.year) }))]}
            />
            <Select
              aria-label="Mês"
              value={mes}
              onValueChange={(v) => {
                setMes(v);
                setPagina(1);
              }}
              options={[{ value: 'todos', label: 'Todos os meses' }, ...MESES]}
            />
            <Button variant="outline" onClick={limpar}>
              <RotateCcw className="h-4 w-4" /> Limpar
            </Button>
          </div>
          {canManage ? (
            <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
              <input
                type="checkbox"
                checked={incluirExcluidos}
                onChange={(e) => {
                  setIncluirExcluidos(e.target.checked);
                  setPagina(1);
                }}
                className="h-4 w-4 accent-brand-600"
              />
              Mostrar registros excluídos (exclusão lógica, histórico preservado)
            </label>
          ) : null}
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        {isError ? (
          <p className="p-6 text-sm text-rose-700">Erro: {(error as Error).message}</p>
        ) : isLoading ? (
          <ListaSkeleton linhas={7} />
        ) : (data?.items ?? []).length === 0 ? (
          <EmptyState titulo="Nenhum caso encontrado" descricao="Ajuste os filtros ou crie um novo atendimento." />
        ) : (
          <>
            <div className="scroll-thin hidden overflow-x-auto lg:block">
              <table className="w-full min-w-[1080px]">
                <thead className="border-b border-border bg-muted/50">
                  <tr>
                    <th className="table-head">Cidadão</th>
                    <th className="table-head">Protocolo</th>
                    {!tipo ? <th className="table-head">Tipo</th> : null}
                    <th className="table-head">Agendamento</th>
                    <th className="table-head">Situação</th>
                    <th className="table-head">Status</th>
                    <th className="table-head">Resultado</th>
                    <th className="table-head">Entrevistador</th>
                    <th className="table-head text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {(data?.items ?? []).map((c) => (
                    <tr key={c.id} className={cn('hover:bg-muted/40', c.deleted_at && 'opacity-60', idsAtrasados.has(c.id) && 'border-l-4 border-destructive bg-destructive/10')}>
                      <td className="table-cell">
                        <p className="font-semibold">{c.citizen?.full_name ?? '—'}</p>
                        <div className="mt-1"><CadUnicoValidityBadge lastUpdatedAt={c.citizen?.cadunico_last_updated_at} /></div>
                        <p className="text-xs text-muted-foreground">
                          {formatarCpf(c.citizen?.cpf)} · {c.address?.neighborhood ?? 'Sem bairro'}
                        </p>
                      </td>
                      <td className="table-cell">
                        <span className="font-mono text-xs">{c.protocol}</span>
                        {c.deleted_at ? <Badge className="ml-1 bg-rose-50 text-rose-700 ring-rose-200">Excluído</Badge> : null}
                      </td>
                      {!tipo ? <td className="table-cell text-xs">{CASE_TYPE_LABEL[c.case_type]}</td> : null}
                      <td className="table-cell whitespace-nowrap">
                        {formatarData(c.appointment_date)}
                        {c.appointment_time ? <span className="block text-xs text-muted-foreground">{c.appointment_time}</span> : null}
                        <div className="mt-1">
                          <TempoEsperaBadge
                            data={c.visit_status === 'reagendado' ? c.updated_at : c.created_at}
                            visitStatus={c.visit_status}
                            situation={c.situation}
                            dataAgendamento={c.appointment_date ? c.appointment_date + 'T' + (c.appointment_time || '00:00') + ':00' : null}
                            horarioAgendamento={c.appointment_time}
                          />
                        </div>
                      </td>
                      <td className="table-cell">{c.situation ? <SituationBadge situation={c.situation} /> : '—'}</td>
                      <td className="table-cell">
                        <VisitStatusBadge status={c.visit_status} />
                      {idsAtrasados.has(c.id) ? <Badge className="ml-1 bg-destructive/10 text-destructive ring-destructive/20">Fora do prazo</Badge> : null}
                      </td>
                      <td className="table-cell text-xs">{c.result ? RESULT_LABEL[c.result] ?? c.result : 'Em aberto'}</td>
                      <td className="table-cell">
                        {canManage ? (
                          <div className="min-w-[180px]">
                            <Select
                              value={c.assigned_to ?? '__sem_entrevistador__'}
                              onValueChange={(memberId) => atribuirMut.mutate({ id: c.id, memberId: memberId === '__sem_entrevistador__' ? null : memberId })}
                              disabled={atribuirMut.isPending || Boolean(c.deleted_at)}
                              options={[
                                { value: '__sem_entrevistador__', label: 'Sem entrevistador' },
                                ...(equipe ?? []).filter((m) => m.active).map((m) => ({ value: m.id, label: m.full_name })),
                              ]}
                            />
                          </div>
                        ) : (
                          <span className="text-xs">{c.assigned_member?.full_name ?? '—'}</span>
                        )}
                      </td>
                      <td className="table-cell">
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="icon" asChild aria-label="Ver caso">
                            <Link to={`/casos/${c.id}`}>
                              <Eye className="h-4 w-4" />
                            </Link>
                          </Button>
                          {canManage ? (
                            c.deleted_at ? (
                              <Button variant="ghost" size="sm" onClick={() => restaurarMut.mutate(c.id)}>
                                Restaurar
                              </Button>
                            ) : (
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label="Excluir caso"
                                onClick={() => {
                                  setExcluir(c);
                                  setMotivo('');
                                }}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            )
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ul className="divide-y divide-border lg:hidden">
              {(data?.items ?? []).map((c) => (
                <li key={c.id} className={cn('p-4', c.deleted_at && 'opacity-60', idsAtrasados.has(c.id) && 'border-l-4 border-destructive bg-destructive/10')}>
                  <Link to={`/casos/${c.id}`} className="block">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold">{c.citizen?.full_name ?? '—'}</p>
                      <CadUnicoValidityBadge lastUpdatedAt={c.citizen?.cadunico_last_updated_at} />
                      <VisitStatusBadge status={c.visit_status} />
                      {idsAtrasados.has(c.id) ? <Badge className="bg-destructive/10 text-destructive ring-destructive/20">Fora do prazo</Badge> : null}
                    </div>
                    <div className="mt-1">
                      <TempoEsperaBadge
                        data={c.visit_status === 'reagendado' ? c.updated_at : c.created_at}
                        visitStatus={c.visit_status}
                        situation={c.situation}
                        dataAgendamento={c.appointment_date ? c.appointment_date + 'T' + (c.appointment_time || '00:00') + ':00' : null}
                        horarioAgendamento={c.appointment_time}
                      />
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {c.protocol} · {CASE_TYPE_LABEL[c.case_type]}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Agendado: {formatarData(c.appointment_date)} {c.appointment_time ?? ''} · {c.address?.neighborhood ?? 'Sem bairro'}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {c.situation ? <SituationBadge situation={c.situation} /> : null}
                      {c.result ? <Badge>{RESULT_LABEL[c.result] ?? c.result}</Badge> : null}
                    </div>
                  </Link>
                  {canManage && !c.deleted_at ? (
                    <div className="mt-2 max-w-xs">
                      <Select
                        value={c.assigned_to ?? '__sem_entrevistador__'}
                        onValueChange={(memberId) => atribuirMut.mutate({ id: c.id, memberId: memberId === '__sem_entrevistador__' ? null : memberId })}
                        disabled={atribuirMut.isPending}
                        options={[
                          { value: '__sem_entrevistador__', label: 'Sem entrevistador' },
                          ...(equipe ?? []).filter((m) => m.active).map((m) => ({ value: m.id, label: m.full_name })),
                        ]}
                      />
                    </div>
                  ) : null}
                  {canManage && !c.deleted_at ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="mt-2 px-1"
                      onClick={() => {
                        setExcluir(c);
                        setMotivo('');
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Excluir
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
            <Paginacao pagina={pagina} totalPaginas={totalPaginas} total={data?.total ?? 0} aoMudar={setPagina} />
          </>
        )}
        {isFetching && !isLoading ? <p className="border-t border-border px-4 py-2 text-xs text-muted-foreground">Atualizando…</p> : null}
      </Card>

      <Modal
        open={Boolean(excluir)}
        onOpenChange={(v) => !v && setExcluir(null)}
        title="Excluir caso (exclusão lógica)"
        description={excluir ? `${excluir.protocol} — ${excluir.citizen?.full_name ?? ''}` : undefined}
        footer={
          <>
            <Button variant="outline" onClick={() => setExcluir(null)}>Cancelar</Button>
            <Button
              variant="destructive"
              carregando={excluirMut.isPending}
              onClick={() => {
                if (!excluir) return;
                excluirMut.mutate(
                  { id: excluir.id, reason: motivo.trim() || null },
                  { onSuccess: () => setExcluir(null) },
                );
              }}
            >
              Excluir
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted-foreground">
          O caso sai das listas e relatórios, mas continua guardado com todo o histórico e pode ser restaurado.
        </p>
        <label className="field-label mt-4" htmlFor="motivo-exclusao">Motivo (opcional)</label>
        <Textarea id="motivo-exclusao" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
      </Modal>
    </>
  );
}
