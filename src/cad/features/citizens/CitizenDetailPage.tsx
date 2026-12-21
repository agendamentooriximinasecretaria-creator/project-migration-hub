import { useState } from 'react';
import { Link, useParams } from '@/lib/cad-navigation';
import { CalendarDays, Download, Edit3, FileText, History, MapPin, Phone, Plus, UserRound, UsersRound, Trash2 } from 'lucide-react';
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
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/cad/components/ui';
import { PageHeader } from '@/cad/components/PageHeader';
import { AbrirMapaLink, AvisarAgendamentoLink } from '@/cad/components/QuickActions';
import { TempoEsperaBadge, VisitStatusBadge } from '@/cad/components/StatusBadges';
import { useAuth } from '@/cad/features/auth/AuthProvider';
import { useCitizen360, useUpdateCitizen, useSaveCitizenDependent, useDeleteCitizenDependent } from '@/cad/features/hooks';
import { CASE_EVENT_LABEL, CASE_TYPE_LABEL, RESULT_LABEL } from '@/cad/lib/constants';
import { exportarPdf } from '@/cad/lib/export';
import { formatarCpf, formatarData, formatarDataHora, formatarTelefone, idade, iniciais, valorOuTraco } from '@/cad/lib/utils';
import { cadUnicoValidityStatus, cadUnicoDueDate, cadUnicoDueWithinDays } from '@/cad/lib/cadunico-validity';
import type { CitizenDependent } from '@/cad/lib/types';
import { CitizenForm } from './CitizenForm';

export function CitizenDetailPage() {
  const { id } = useParams();
  const { canWrite } = useAuth();
  const { data, isLoading, isError, error } = useCitizen360(id);
  const atualizar = useUpdateCitizen();
  const salvarDependente = useSaveCitizenDependent();
  const removerDependente = useDeleteCitizenDependent();
  const [editarAberto, setEditarAberto] = useState(false);
  const [dependenteAberto, setDependenteAberto] = useState(false);
  const [dependenteId, setDependenteId] = useState<string | null>(null);
  const [dependente, setDependente] = useState({ full_name: '', kinship: 'filho(a)', cpf: '', nis: '', birth_date: '', is_pcd: false, is_pregnant: false });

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

  const { citizen, addresses, cases, events, visits = [] } = data;
  const dependents: CitizenDependent[] = 'dependents' in data ? data.dependents : [];
  const enderecoAtual = addresses.find((a) => a.is_current) ?? null;
  const enderecosAnteriores = addresses.filter((a) => a.id !== enderecoAtual?.id);
  const validadeCad = cadUnicoValidityStatus(citizen.cadunico_last_updated_at);
  const dependentesOrdenados = [...dependents].sort((a, b) => a.full_name.localeCompare(b.full_name, 'pt-BR'));
  const abrirNovoDependente = () => {
    setDependenteId(null);
    setDependente({ full_name: '', kinship: 'filho(a)', cpf: '', nis: '', birth_date: '', is_pcd: false, is_pregnant: false });
    setDependenteAberto(true);
  };
  const editarDependente = (item: CitizenDependent) => {
    setDependenteId(item.id);
    setDependente({ full_name: item.full_name, kinship: item.kinship, cpf: item.cpf ?? '', nis: item.nis ?? '', birth_date: item.birth_date ?? '', is_pcd: item.is_pcd, is_pregnant: item.is_pregnant });
    setDependenteAberto(true);
  };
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
              <Button className="border border-brand-700 text-white" asChild>
                <Link to={`/casos/novo?cidadaoId=${encodeURIComponent(citizen.id)}&tipo=atualizacao`}>
                  <Plus className="h-4 w-4" /> Agendar Visita / Atendimento
                </Link>
              </Button>
            ) : null}
            <Button variant="outline" className="border-brand-300 text-brand-700 hover:bg-brand-50 dark:border-brand-700 dark:text-brand-200 dark:hover:bg-slate-800" onClick={exportarFicha}>
              <Download className="h-4 w-4" /> Exportar PDF
            </Button>
            {canWrite ? (
              <Button size="default" className="text-white shadow-sm ring-2 ring-brand-500/20" onClick={() => setEditarAberto(true)}>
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
          <TabsTrigger value="familia"><UsersRound className="mr-1 h-4 w-4" /> Família ({dependents.length})</TabsTrigger>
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
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle>Dados cadastrais</CardTitle>
                <p className="mt-1 text-xs text-muted-foreground">Informações pessoais e de identificação do cidadão.</p>
              </div>
              {canWrite ? (
                <Button size="sm" onClick={() => setEditarAberto(true)}>
                  <Edit3 className="h-4 w-4" /> Editar dados pessoais
                </Button>
              ) : (
                <p className="text-xs text-muted-foreground">Modo somente leitura · Edição permitida apenas para operadores municipais</p>
              )}
            </CardHeader>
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
              <div className="sm:col-span-2 rounded-xl border border-border p-3">
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Situação de atualização do CadÚnico</p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <Badge className={validadeCad === 'expired' ? 'border-red-300 bg-red-50 text-red-800' : validadeCad === 'review' ? 'border-amber-300 bg-amber-50 text-amber-800' : 'border-emerald-300 bg-emerald-50 text-emerald-800'}>{validadeCad === 'updated' ? 'Atualizado' : validadeCad === 'review' ? 'Alerta de revisão' : validadeCad === 'expired' ? 'Vencido (24 meses ou mais)' : 'Sem data confirmada'}</Badge>
                  {cadUnicoDueWithinDays(citizen.cadunico_last_updated_at) ? <Badge>Vence em até 60 dias</Badge> : null}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">Última data informada: {citizen.cadunico_last_updated_at ? formatarData(citizen.cadunico_last_updated_at) : 'não informada'} · Vencimento estimado: {cadUnicoDueDate(citizen.cadunico_last_updated_at) ? formatarData(cadUnicoDueDate(citizen.cadunico_last_updated_at)) : 'indisponível'}.</p>
              </div>
              {citizen.social_benefits?.length ? <div className="sm:col-span-2"><p className="text-xs uppercase tracking-wide text-muted-foreground">Benefícios sociais informados</p><div className="mt-2 flex flex-wrap gap-1.5">{citizen.social_benefits.map((benefit) => <Badge key={benefit} className="bg-muted text-foreground">{({ BOLSA_FAMILIA: 'Bolsa Família', BPC_LOAS: 'BPC / LOAS', TARIFA_SOCIAL_ENERGIA: 'Tarifa Social de Energia', AUXILIO_GAS: 'Auxílio Gás', BENEFICIO_EVENTUAL: 'Benefício Eventual' } as Record<string, string>)[benefit] ?? benefit}</Badge>)}</div></div> : null}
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

        <TabsContent value="familia">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-3">
              <div><CardTitle>Composição familiar / membros do domicílio</CardTitle><p className="mt-1 text-xs text-muted-foreground">Registre os membros vinculados a esta pessoa de referência.</p></div>
              {canWrite ? <Button size="sm" onClick={abrirNovoDependente}><Plus className="h-4 w-4" /> Adicionar membro</Button> : null}
            </CardHeader>
            <CardContent>
              {dependentesOrdenados.length === 0 ? <EmptyState titulo="Nenhum membro familiar cadastrado" descricao="Adicione cônjuge, filhos, enteados, pais ou outras pessoas que compõem o domicílio." /> : (
                <div className="divide-y divide-border">
                  {dependentesOrdenados.map((item) => (
                    <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="font-semibold">{item.full_name}</p>
                        <p className="text-xs text-muted-foreground">{item.kinship}{item.birth_date ? ` · ${formatarData(item.birth_date)}` : ''}{item.cpf ? ` · CPF ${formatarCpf(item.cpf)}` : ''}</p>
                        <div className="mt-1 flex flex-wrap gap-1.5">{item.is_pcd ? <Badge className="bg-muted text-foreground">PCD</Badge> : null}{item.is_pregnant ? <Badge className="bg-muted text-foreground">Gestante</Badge> : null}</div>
                      </div>
                      {canWrite ? <div className="flex gap-2"><Button size="sm" className="border border-border text-muted-foreground" onClick={() => editarDependente(item)}><Edit3 className="h-3.5 w-3.5" /> Editar</Button><Button size="sm" variant="ghost" onClick={() => { if (window.confirm(`Remover ${item.full_name} da composição familiar?`)) removerDependente.mutate(item.id); }} disabled={removerDependente.isPending}><Trash2 className="h-3.5 w-3.5" /> Remover</Button></div> : null}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="endereco">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
                <CardTitle>Endereço atual</CardTitle>
                {canWrite ? (
                  <Button size="sm" variant="outline" onClick={() => setEditarAberto(true)}>
                    <Edit3 className="h-4 w-4" /> Editar endereço
                  </Button>
                ) : null}
              </CardHeader>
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
              <Button className="border border-border text-muted-foreground" onClick={exportarFicha}>
                <Download className="h-4 w-4" /> Baixar ficha em PDF
              </Button>
              <p className="text-xs">O envio de arquivos digitalizados exigirá configuração do Supabase Storage.</p>
              <div className="space-y-2 border-t border-border pt-3">
                <p className="font-medium text-foreground">Geolocalização das visitas realizadas</p>
                {visits.filter((visit) => visit.result_item?.latitude != null && visit.result_item?.longitude != null).map((visit) => (
                  <a key={visit.id} className="block text-sm text-brand-700 underline" href={`https://www.google.com/maps?q=${visit.result_item?.latitude},${visit.result_item?.longitude}`} target="_blank" rel="noreferrer">Ver local da visita · {formatarData(visit.actual_date ?? visit.scheduled_date)}</a>
                ))}
                {!visits.some((visit) => visit.result_item?.latitude != null && visit.result_item?.longitude != null) ? <p className="text-xs">Nenhuma visita possui coordenadas registradas.</p> : null}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Modal open={dependenteAberto} onOpenChange={setDependenteAberto} title={dependenteId ? 'Editar membro familiar' : 'Adicionar membro familiar'} description={`Composição familiar de ${citizen.full_name}`}>
        <form className="space-y-3" onSubmit={async (event) => {
          event.preventDefault();
          await salvarDependente.mutateAsync({ citizenId: citizen.id, ...(dependenteId ? { dependentId: dependenteId } : {}), values: { ...dependente, cpf: dependente.cpf || null, nis: dependente.nis || null, birth_date: dependente.birth_date || null } });
          setDependenteAberto(false);
        }}>
          <div className="space-y-1"><Label htmlFor="dep-nome">Nome completo *</Label><Input id="dep-nome" value={dependente.full_name} minLength={2} required onChange={(event) => setDependente((old) => ({ ...old, full_name: event.target.value }))} /></div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1"><Label htmlFor="dep-parentesco">Parentesco *</Label><select id="dep-parentesco" value={dependente.kinship} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" onChange={(event) => setDependente((old) => ({ ...old, kinship: event.target.value }))}><option value="cônjuge">Cônjuge</option><option value="filho(a)">Filho(a)</option><option value="enteado(a)">Enteado(a)</option><option value="pai/mãe">Pai/Mãe</option><option value="idoso">Idoso</option><option value="outro">Outro</option></select></div>
            <div className="space-y-1"><Label htmlFor="dep-nascimento">Nascimento</Label><Input id="dep-nascimento" type="date" value={dependente.birth_date} onChange={(event) => setDependente((old) => ({ ...old, birth_date: event.target.value }))} /></div>
            <div className="space-y-1"><Label htmlFor="dep-cpf">CPF</Label><Input id="dep-cpf" value={dependente.cpf} maxLength={14} onChange={(event) => setDependente((old) => ({ ...old, cpf: event.target.value }))} /></div>
            <div className="space-y-1"><Label htmlFor="dep-nis">NIS</Label><Input id="dep-nis" value={dependente.nis} maxLength={15} onChange={(event) => setDependente((old) => ({ ...old, nis: event.target.value }))} /></div>
          </div>
          <div className="flex flex-wrap gap-4"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={dependente.is_pcd} onChange={(event) => setDependente((old) => ({ ...old, is_pcd: event.target.checked }))} /> Pessoa com deficiência (PCD)</label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={dependente.is_pregnant} onChange={(event) => setDependente((old) => ({ ...old, is_pregnant: event.target.checked }))} /> Gestante</label></div>
          <div className="flex justify-end gap-2"><Button type="button" className="border border-border text-muted-foreground" onClick={() => setDependenteAberto(false)}>Cancelar</Button><Button type="submit" carregando={salvarDependente.isPending} disabled={dependente.full_name.trim().length < 2}>Salvar membro</Button></div>
        </form>
      </Modal>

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
