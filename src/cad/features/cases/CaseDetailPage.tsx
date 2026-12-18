import { useState } from 'react';
import { Link, useNavigate, useParams } from '@/lib/cad-navigation';
import { ArrowRight, Edit3, FileText, RotateCcw, Trash2, UserRound } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ListaSkeleton,
  Modal,
  Textarea,
} from '@/cad/components/ui';
import { PageHeader } from '@/cad/components/PageHeader';
import { AbrirMapaLink, AvisarAgendamentoLink } from '@/cad/components/QuickActions';
import { SituationBadge, VisitStatusBadge } from '@/cad/components/StatusBadges';
import { useAuth } from '@/cad/features/auth/AuthProvider';
import { useCase, useCaseEvents, useDeleteCase, useRestoreCase } from '@/cad/features/hooks';
import {
  CASE_EVENT_LABEL,
  CASE_TYPE_LABEL,
  FIELD_LABEL,
  RESULT_LABEL,
} from '@/cad/lib/constants';
import { formatarCpf, formatarData, formatarDataHora, formatarTelefone, idade, valorOuTraco } from '@/cad/lib/utils';
import type { CaseEvent } from '@/cad/lib/types';

function Valor({ valor }: { valor: unknown }) {
  if (valor === null || valor === undefined || valor === '') return <span className="text-muted-foreground">—</span>;
  if (typeof valor === 'object') return <span className="break-words">{JSON.stringify(valor)}</span>;
  return <span className="break-words">{String(valor)}</span>;
}

function EventoTimeline({ evento }: { evento: CaseEvent }) {
  const campos = evento.changed_fields ?? [];
  return (
    <li className="relative pl-7">
      <span className="absolute left-1 top-1.5 h-3 w-3 rounded-full border-2 border-card bg-brand-500 ring-2 ring-brand-100" />
      <div className="pb-5">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-semibold">{CASE_EVENT_LABEL[evento.event_type] ?? evento.event_type}</p>
          <Badge>{formatarDataHora(evento.created_at)}</Badge>
        </div>
        <p className="mt-0.5 text-xs text-muted-foreground">Por {evento.actor_name ?? 'Sistema'}</p>
        {campos.length > 0 ? (
          <div className="mt-2 space-y-1.5">
            {campos.slice(0, 6).map((campo) => (
              <div key={campo} className="rounded-lg bg-muted px-2.5 py-1.5 text-xs">
                <p className="font-semibold text-muted-foreground">{FIELD_LABEL[campo] ?? campo}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-1.5">
                  <span className="text-rose-700 line-through decoration-rose-300 dark:text-rose-400">
                    <Valor valor={evento.old_data?.[campo]} />
                  </span>
                  <ArrowRight className="h-3 w-3 text-muted-foreground" />
                  <span className="font-medium text-emerald-700 dark:text-emerald-400">
                    <Valor valor={evento.new_data?.[campo]} />
                  </span>
                </p>
              </div>
            ))}
            {campos.length > 6 ? <p className="text-xs text-muted-foreground">+{campos.length - 6} outro(s) campo(s) alterado(s).</p> : null}
          </div>
        ) : null}
      </div>
    </li>
  );
}

export function CaseDetailPage() {
  const { id } = useParams();
  const navegar = useNavigate();
  const { canWrite, canManage } = useAuth();
  const { data: caso, isLoading, isError, error } = useCase(id);
  const { data: eventos, isLoading: carregandoEventos } = useCaseEvents(id);
  const excluir = useDeleteCase();
  const restaurar = useRestoreCase();
  const [confirmar, setConfirmar] = useState(false);
  const [motivo, setMotivo] = useState('');

  if (isLoading) {
    return (
      <>
        <PageHeader titulo="Carregando caso…" voltarPara="/casos" />
        <Card><ListaSkeleton linhas={4} /></Card>
      </>
    );
  }
  if (isError || !caso) {
    return (
      <>
        <PageHeader titulo="Caso não encontrado" voltarPara="/casos" />
        <Card><CardContent className="p-6 text-sm text-rose-700">{(error as Error)?.message ?? 'Registro inexistente.'}</CardContent></Card>
      </>
    );
  }

  const campos = [
    { rotulo: 'Protocolo', valor: <span className="font-mono text-xs">{caso.protocol}</span> },
    { rotulo: 'Tipo de atendimento', valor: CASE_TYPE_LABEL[caso.case_type] },
    { rotulo: 'Ano de referência', valor: caso.reference_year?.year ?? '—' },
    { rotulo: 'Data do agendamento', valor: formatarData(caso.appointment_date) },
    { rotulo: 'Horário', valor: valorOuTraco(caso.appointment_time) },
    { rotulo: 'Recepção', valor: valorOuTraco(caso.reception_member?.full_name) },
    { rotulo: 'Entrevistador(a)', valor: valorOuTraco(caso.assigned_member?.full_name) },
    { rotulo: 'Resultado', valor: caso.result ? RESULT_LABEL[caso.result] ?? caso.result : 'Em aberto' },
    { rotulo: 'Detalhe do resultado', valor: valorOuTraco(caso.result_detail) },
    { rotulo: 'Observações', valor: valorOuTraco(caso.observation) },
  ];

  return (
    <>
      <PageHeader
        voltarPara={caso.case_type === 'inclusao' ? '/inclusoes' : '/atualizacoes'}
        titulo={caso.citizen?.full_name ?? 'Cidadão'}
        descricao={`${CASE_TYPE_LABEL[caso.case_type]} · Protocolo ${caso.protocol}${caso.legacy_id ? ` · ID legado ${caso.legacy_id}` : ''}`}
        acoes={
          <>
            {caso.deleted_at ? <Badge className="bg-rose-50 text-rose-700 ring-rose-200">Excluído</Badge> : null}
            {canManage && caso.deleted_at ? (
              <Button variant="outline" carregando={restaurar.isPending} onClick={() => restaurar.mutate(caso.id)}>
                <RotateCcw className="h-4 w-4" /> Restaurar
              </Button>
            ) : null}
            {canManage && !caso.deleted_at ? (
              <Button variant="outline" onClick={() => setConfirmar(true)}>
                <Trash2 className="h-4 w-4" /> Excluir
              </Button>
            ) : null}
            <AvisarAgendamentoLink
              nome={caso.citizen?.full_name}
              celular={caso.citizen?.mobile}
              data={caso.appointment_date}
              horario={caso.appointment_time}
              status={caso.visit_status}
            />
            {canWrite ? (
              <Button onClick={() => navegar(`/casos/${caso.id}/editar`)}>
                <Edit3 className="h-4 w-4" /> Editar
              </Button>
            ) : null}
          </>
        }
      />

      {caso.deleted_at ? (
        <Card className="mb-4 border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:bg-rose-950/30 dark:text-rose-200">
          Caso excluído logicamente em {formatarDataHora(caso.deleted_at)}. Histórico preservado.
          {caso.deleted_reason ? ` Motivo: ${caso.deleted_reason}` : ''}
        </Card>
      ) : null}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card>
            <CardHeader className="flex-row items-start justify-between">
              <CardTitle>Dados do cidadão</CardTitle>
              <div className="flex flex-wrap gap-1.5">
                <VisitStatusBadge status={caso.visit_status} />
                {caso.situation ? <SituationBadge situation={caso.situation} /> : null}
              </div>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Nome</dt>
                  <dd className="mt-0.5 text-sm">{caso.citizen?.full_name ?? '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">CPF</dt>
                  <dd className="mt-0.5 text-sm">{formatarCpf(caso.citizen?.cpf)}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">NIS</dt>
                  <dd className="mt-0.5 text-sm">{valorOuTraco(caso.citizen?.nis)}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Nascimento</dt>
                  <dd className="mt-0.5 text-sm">
                    {formatarData(caso.citizen?.birth_date)}
                    {idade(caso.citizen?.birth_date) ? ` (${idade(caso.citizen?.birth_date)} anos)` : ''}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Celular / WhatsApp principal</dt>
                  <dd className="mt-0.5 text-sm">{formatarTelefone(caso.citizen?.mobile)}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Telefone de recado / Parente / Vizinho</dt>
                  <dd className="mt-0.5 text-sm">{formatarTelefone(caso.citizen?.phone)}</dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Endereço</dt>
                  <dd className="mt-0.5 space-y-1 text-sm">
                    <p>{[caso.address?.street_type, caso.address?.street, caso.address?.number].filter(Boolean).join(', ') || '—'}{caso.address?.neighborhood ? ` · ${caso.address.neighborhood}` : ''}</p>
                    {caso.address?.complement ? <p className="font-semibold text-amber-700 dark:text-amber-300">Ponto de referência: {caso.address.complement}</p> : null}
                    <AbrirMapaLink endereco={caso.address} />
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Atendimento</CardTitle></CardHeader>
            <CardContent>
              <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
                {campos.map((c) => (
                  <div key={c.rotulo} className={c.rotulo.includes('Observa') || c.rotulo.includes('Detalhe') ? 'sm:col-span-2' : ''}>
                    <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{c.rotulo}</dt>
                    <dd className="mt-0.5 whitespace-pre-line break-words text-sm">{c.valor || '—'}</dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Rastreabilidade</CardTitle></CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Criado por</dt>
                <dd className="mt-0.5">{caso.created_by_name ?? 'Importação / sistema'}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Criado em</dt>
                <dd className="mt-0.5">{formatarDataHora(caso.created_at)}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Última alteração por</dt>
                <dd className="mt-0.5">{caso.updated_by_name ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Última alteração em</dt>
                <dd className="mt-0.5">{formatarDataHora(caso.updated_at)}</dd>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          {caso.citizen_id ? (
            <Card>
              <CardHeader>
                <CardTitle>Ficha 360° do cidadão</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">Consulte todos os atendimentos, endereços (atuais e anteriores) e eventos deste cidadão em todos os anos.</p>
                <Button variant="secondary" className="mt-3 w-full" asChild>
                  <Link to={`/cidadaos/${caso.citizen_id}`}>
                    <UserRound className="h-4 w-4" /> Abrir Ficha 360°
                  </Link>
                </Button>
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><FileText className="h-4 w-4" /> Histórico deste caso</CardTitle>
            </CardHeader>
            {carregandoEventos ? (
              <ListaSkeleton linhas={4} />
            ) : (eventos ?? []).length === 0 ? (
              <CardContent className="text-sm text-muted-foreground">Nenhum evento registrado.</CardContent>
            ) : (
              <CardContent>
                <ol className="relative ml-1 border-l border-border pl-4">
                  {(eventos ?? []).map((evento) => (
                    <EventoTimeline key={evento.id} evento={evento} />
                  ))}
                </ol>
              </CardContent>
            )}
          </Card>
        </div>
      </div>

      <Modal
        open={confirmar}
        onOpenChange={setConfirmar}
        title="Excluir caso (exclusão lógica)"
        description={`${caso.protocol} — ${caso.citizen?.full_name ?? ''}`}
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirmar(false)}>Cancelar</Button>
            <Button
              variant="destructive"
              carregando={excluir.isPending}
              onClick={() => {
                excluir.mutate(
                  { id: caso.id, reason: motivo.trim() || null },
                  {
                    onSuccess: () => {
                      setConfirmar(false);
                      navegar('/casos');
                    },
                  },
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
        <label className="field-label mt-4" htmlFor="motivo-detalhe">Motivo (opcional)</label>
        <Textarea id="motivo-detalhe" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
      </Modal>
    </>
  );
}
