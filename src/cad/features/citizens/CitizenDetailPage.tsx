import { useState } from 'react';
import { Link, useParams } from '@/lib/cad-navigation';
import { CalendarDays, Download, Edit3, FileText, History, MapPin, Phone, Plus, UserRound } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  ListaSkeleton,
  Modal,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/cad/components/ui';
import { PageHeader } from '@/cad/components/PageHeader';
import { AbrirMapaLink, AvisarAgendamentoLink } from '@/cad/components/QuickActions';
import { TempoEsperaBadge, VisitStatusBadge } from '@/cad/components/StatusBadges';
import { useAuth } from '@/cad/features/auth/AuthProvider';
import { useCitizen360, useUpdateCitizen } from '@/cad/features/hooks';
import { CASE_EVENT_LABEL, CASE_TYPE_LABEL, RESULT_LABEL } from '@/cad/lib/constants';
import { exportarPdf } from '@/cad/lib/export';
import { formatarCpf, formatarData, formatarDataHora, formatarTelefone, idade, iniciais, valorOuTraco } from '@/cad/lib/utils';
import { CitizenForm } from './CitizenForm';

export function CitizenDetailPage() {
  const { id } = useParams();
  const { canWrite } = useAuth();
  const { data, isLoading, isError, error } = useCitizen360(id);
  const atualizar = useUpdateCitizen();
  const [editarAberto, setEditarAberto] = useState(false);

  if (isLoading) {
    return (
      <>
        <PageHeader titulo="Carregando Ficha 360°…" voltarPara="/cidadaos" />
        <Card><ListaSkeleton linhas={5} /></Card>
      </>
    );
  }
  if (isError || !data) {
    return (
      <>
        <PageHeader titulo="Cidadão não encontrado" voltarPara="/cidadaos" />
        <Card><CardContent className="p-6 text-sm text-rose-700">{(error as Error)?.message ?? 'Registro inexistente.'}</CardContent></Card>
      </>
    );
  }

  const { citizen, addresses, cases, events } = data;
  const enderecoAtual = addresses.find((a) => a.is_current) ?? addresses[0] ?? null;
  const enderecosAnteriores = addresses.filter((a) => a.id !== enderecoAtual?.id);
  const proximo = cases.find((c) => c.appointment_date && c.appointment_date >= new Date().toISOString().slice(0, 10) && c.visit_status === 'agendado');
  function exportarFicha() {
    exportarPdf(
      `ficha-360-${citizen.full_name.replace(/\s+/g, '-').toLowerCase()}.pdf`,
      `Ficha 360° — ${citizen.full_name}`,
      `CPF ${formatarCpf(citizen.cpf)} · NIS ${citizen.nis ?? '—'} · Gerado em ${formatarDataHora(new Date().toISOString())}`,
      ['Ano', 'Tipo', 'Protocolo', 'Agendamento', 'Status / Resultado'],
      cases.map((c) => [
        (c.appointment_date ?? '').slice(0, 4),
        CASE_TYPE_LABEL[c.case_type],
        c.protocol,
        formatarData(c.appointment_date),
        `${c.visit_status}${c.result ? ` · ${RESULT_LABEL[c.result] ?? c.result}` : ''}`,
      ]),
    );
  }

  return (
    <>
      <PageHeader
        voltarPara="/cidadaos"
        titulo={citizen.full_name}
        descricao={`Ficha 360° · CPF ${formatarCpf(citizen.cpf)} · ${cases.length} atendimento(s) em ${new Set(cases.map((c) => (c.appointment_date ?? '').slice(0, 4))).size} ano(s)`}
        acoes={
          <>
            {proximo ? (
              <AvisarAgendamentoLink
                nome={citizen.full_name}
                celular={citizen.mobile}
                data={proximo.appointment_date}
                horario={proximo.appointment_time}
                status={proximo.visit_status}
              />
            ) : null}
            {canWrite ? (
              <Button variant="outline" asChild>
                <Link to={`/casos/novo?cidadaoId=${encodeURIComponent(citizen.id)}&tipo=atualizacao`}>
                  <Plus className="h-4 w-4" /> Agendar Visita / Atendimento
                </Link>
              </Button>
            ) : null}
            <Button variant="outline" onClick={exportarFicha}>
              <Download className="h-4 w-4" /> Exportar PDF
            </Button>
            {canWrite ? (
              <Button onClick={() => setEditarAberto(true)}>
                <Edit3 className="h-4 w-4" /> Editar
              </Button>
            ) : null}
          </>
        }
      />

      <Card className="mb-4">
        <CardContent className="flex flex-wrap items-center gap-4 p-5">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-600 text-lg font-bold text-white">
            {iniciais(citizen.full_name)}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold">{citizen.full_name}</h2>
              <Badge className={citizen.active ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-slate-100 text-slate-700'}>
                {citizen.active ? 'Cadastro ativo' : 'Cadastro inativo'}
              </Badge>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              NIS {valorOuTraco(citizen.nis)} · Nascimento {formatarData(citizen.birth_date)}
              {idade(citizen.birth_date) ? ` (${idade(citizen.birth_date)} anos)` : ''} · {formatarTelefone(citizen.mobile)}
            </p>
          </div>
          {proximo ? (
            <div className="rounded-xl border border-brand-200 bg-brand-50 px-4 py-2 text-sm dark:bg-slate-800">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-700 dark:text-brand-300">Próximo atendimento</p>
              <p className="font-medium">{formatarData(proximo.appointment_date)} · {CASE_TYPE_LABEL[proximo.case_type]}</p>
              <div className="mt-1">
                <TempoEsperaBadge
                  data={proximo.visit_status === 'reagendado' ? proximo.updated_at : proximo.created_at}
                  visitStatus={proximo.visit_status}
                  situation={proximo.situation}
                  dataAgendamento={proximo.appointment_date ? proximo.appointment_date + 'T' + (proximo.appointment_time || '00:00') + ':00' : null}
                  horarioAgendamento={proximo.appointment_time}
                />
              </div>
              <Link to={`/casos/${proximo.id}`} className="text-xs font-semibold text-brand-700 hover:underline dark:text-brand-300">
                Abrir caso {proximo.protocol}
              </Link>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Tabs defaultValue="historico">
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="historico"><History className="mr-1 h-4 w-4" /> Histórico</TabsTrigger>
          <TabsTrigger value="dados"><UserRound className="mr-1 h-4 w-4" /> Dados pessoais</TabsTrigger>
          <TabsTrigger value="endereco"><MapPin className="mr-1 h-4 w-4" /> Endereço</TabsTrigger>
          <TabsTrigger value="documentos"><FileText className="mr-1 h-4 w-4" /> Documentos</TabsTrigger>
        </TabsList>

        <TabsContent value="historico">
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
            <Card className="xl:col-span-2">
              <CardHeader>
                <CardTitle>Histórico de atendimentos</CardTitle>
              </CardHeader>
              <CardContent>
                {cases.length === 0 ? (
                  <EmptyState titulo="Nenhum atendimento registrado" />
                ) : (
                  <ol className="space-y-3">
                    {cases.map((c) => (
                      <li key={c.id}>
                        <Link
                          to={`/casos/${c.id}`}
                          className="block rounded-2xl border border-border bg-card p-4 transition hover:border-brand-200 hover:bg-brand-50/40 dark:hover:bg-slate-800"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <p className="text-sm font-bold">
                                {(c.appointment_date ?? c.created_at).slice(0, 4)} — {CASE_TYPE_LABEL[c.case_type]}
                              </p>
                              <p className="mt-0.5 text-sm text-muted-foreground">
                                {c.result ? RESULT_LABEL[c.result] ?? c.result : 'Resultado em aberto'}
                                {c.assigned_member?.full_name ? ` · ${c.assigned_member.full_name}` : ''}
                              </p>
                              <p className="mt-0.5 text-[11px] font-mono text-muted-foreground">{c.protocol}</p>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <VisitStatusBadge status={c.visit_status} />
                              {c.deleted_at ? <Badge className="bg-rose-50 text-rose-700 ring-rose-200">Excluído</Badge> : null}
                              <TempoEsperaBadge
                                data={c.visit_status === 'reagendado' ? c.updated_at : c.created_at}
                                visitStatus={c.visit_status}
                                situation={c.situation}
                                dataAgendamento={c.appointment_date ? c.appointment_date + 'T' + (c.appointment_time || '00:00') + ':00' : null}
                                horarioAgendamento={c.appointment_time}
                              />
                            </div>
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ol>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Movimentações</CardTitle>
              </CardHeader>
              <CardContent>
                {events.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Sem eventos registrados.</p>
                ) : (
                  <ol className="relative ml-1 max-h-[560px] space-y-0 overflow-y-auto border-l border-border pl-4">
                    {events.slice(0, 80).map((e) => (
                      <li key={e.id} className="relative pb-4">
                        <span className="absolute -left-[21px] top-1.5 h-3 w-3 rounded-full border-2 border-card bg-brand-500" />
                        <p className="text-sm font-semibold">{CASE_EVENT_LABEL[e.event_type] ?? e.event_type}</p>
                        <p className="text-xs text-muted-foreground">
                          {formatarDataHora(e.created_at)} · {e.actor_name ?? 'Sistema'}
                        </p>
                      </li>
                    ))}
                  </ol>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="dados">
          <Card>
            <CardContent className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2">
              <div>
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Nome completo</p>
                <p className="mt-1 text-sm">{citizen.full_name}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-muted-foreground">CPF</p>
                <p className="mt-1 text-sm">{formatarCpf(citizen.cpf)}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-muted-foreground">NIS</p>
                <p className="mt-1 text-sm">{valorOuTraco(citizen.nis)}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Nascimento</p>
                <p className="mt-1 text-sm">
                  {formatarData(citizen.birth_date)}
                  {idade(citizen.birth_date) ? ` (${idade(citizen.birth_date)} anos)` : ''}
                </p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Celular / WhatsApp principal</p>
                <p className="mt-1 flex items-center gap-1.5 text-sm"><Phone className="h-3.5 w-3.5" /> {formatarTelefone(citizen.mobile)}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Telefone de recado / Parente / Vizinho</p>
                <p className="mt-1 text-sm">{formatarTelefone(citizen.phone)}</p>
              </div>
              <div className="sm:col-span-2">
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Observações</p>
                <p className="mt-1 whitespace-pre-line text-sm">{valorOuTraco(citizen.notes)}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Cadastrado em</p>
                <p className="mt-1 text-sm">{formatarDataHora(citizen.created_at)}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Última atualização</p>
                <p className="mt-1 text-sm">{formatarDataHora(citizen.updated_at)}</p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="endereco">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader><CardTitle>Endereço atual</CardTitle></CardHeader>
              <CardContent>
                {enderecoAtual ? (
                  <div className="text-sm">
                    <p className="font-medium">
                      {[enderecoAtual.street_type, enderecoAtual.street, enderecoAtual.number].filter(Boolean).join(', ') || '—'}
                    </p>
                    {enderecoAtual.complement ? <p className="font-semibold text-amber-700 dark:text-amber-300">Ponto de referência: {enderecoAtual.complement}</p> : null}
                    <p className="text-muted-foreground">{enderecoAtual.neighborhood ?? '—'} · {enderecoAtual.city ?? '—'}/{enderecoAtual.state ?? '—'}</p>
                    <p className="mt-2 text-xs text-muted-foreground">Registrado em {formatarDataHora(enderecoAtual.created_at)}</p>
                    <AbrirMapaLink endereco={enderecoAtual} label="Abrir no mapa" />
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">Nenhum endereço cadastrado.</p>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Endereços anteriores ({enderecosAnteriores.length})</CardTitle></CardHeader>
              <CardContent>
                {enderecosAnteriores.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Sem histórico de endereços.</p>
                ) : (
                  <ul className="space-y-3">
                    {enderecosAnteriores.map((a) => (
                      <li key={a.id} className="rounded-xl bg-muted px-3 py-2 text-sm">
                        <p>{[a.street_type, a.street, a.number].filter(Boolean).join(', ')}</p>
                        {a.complement ? <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">Ponto de referência: {a.complement}</p> : null}
                        <p className="text-xs text-muted-foreground">{a.neighborhood ?? '—'} · {formatarDataHora(a.created_at)}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="documentos">
          <Card>
            <CardHeader><CardTitle>Documentos e comprovantes</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-sm text-muted-foreground">
              <p>Registros documentais derivados do cadastro e dos atendimentos:</p>
              <ul className="space-y-2">
                <li className="flex items-center gap-2 rounded-xl bg-muted px-3 py-2 text-foreground">
                  <CalendarDays className="h-4 w-4" /> Ficha consolidada em PDF (CPF, NIS, endereço e histórico)
                </li>
                <li className="flex items-center gap-2 rounded-xl bg-muted px-3 py-2 text-foreground">
                  <FileText className="h-4 w-4" /> {cases.length} protocolo(s) de atendimento vinculados
                </li>
              </ul>
              <Button variant="outline" onClick={exportarFicha}>
                <Download className="h-4 w-4" /> Baixar ficha em PDF
              </Button>
              <p className="text-xs">O envio de arquivos digitalizados exigirá configuração do Supabase Storage.</p>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Modal open={editarAberto} onOpenChange={setEditarAberto} title="Editar cidadão" description={citizen.full_name}>
        <CitizenForm
          citizen={citizen}
          address={enderecoAtual}
          carregando={atualizar.isPending}
          onCancel={() => setEditarAberto(false)}
          onSubmit={async (values) => {
            await atualizar.mutateAsync({ id: citizen.id, values });
            setEditarAberto(false);
          }}
        />
      </Modal>
    </>
  );
}
