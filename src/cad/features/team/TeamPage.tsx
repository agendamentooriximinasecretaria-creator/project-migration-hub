import { useMemo, useState } from 'react';
import { Link } from '@/lib/cad-navigation';
import { Plus, UserCheck, Users } from 'lucide-react';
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
  Select,
  Switch,
} from '@/cad/components/ui';
import { PageHeader } from '@/cad/components/PageHeader';
import { VisitStatusBadge } from '@/cad/components/StatusBadges';
import { useAuth } from '@/cad/features/auth/AuthProvider';
import { useAssignCase, useCases, useCreateTeamMember, useTeam, useTeamOperationalSummary, useUpdateTeamMember, useUpdateMonthlyVisitGoal, useUsers } from '@/cad/features/hooks';
import { CASE_TYPE_LABEL } from '@/cad/lib/constants';
import { formatarData } from '@/cad/lib/utils';
import { BarChart, Bar, CartesianGrid, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from 'recharts';

export function TeamPage() {
  const { canManage } = useAuth();
  const { data: equipe, isLoading } = useTeam();
  const [paginaDistribuicao, setPaginaDistribuicao] = useState(1);
  const tamanhoPaginaDistribuicao = 100;
  const { data: casos, isFetching: carregandoCasos } = useCases({
    page: paginaDistribuicao,
    page_size: tamanhoPaginaDistribuicao,
    include_deleted: false,
    visit_statuses: ['agendado', 'pendente', 'reagendado', 'nao_realizado'],
  });
  const { data: usuarios = [] } = useUsers(canManage);
  const criar = useCreateTeamMember();
  const atualizar = useUpdateTeamMember();
  const atribuir = useAssignCase();
  const salvarMeta = useUpdateMonthlyVisitGoal();
  const hoje = new Date();
  const inicioMes = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-01`;
  const fimMes = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0).getDate()).padStart(2, '0')}`;
  const { data: resumoEquipe = [], isLoading: carregandoResumo, isError: erroResumo } = useTeamOperationalSummary(inicioMes, fimMes);
  const [novoAberto, setNovoAberto] = useState(false);
  const [nome, setNome] = useState('');
  const [cargo, setCargo] = useState('Entrevistador(a)');

  const pendentes = casos?.items ?? [];
  const totalPendentes = casos?.total ?? 0;
  const totalPaginasDistribuicao = Math.max(1, Math.ceil(totalPendentes / tamanhoPaginaDistribuicao));

  const resumoPorMembro = useMemo(
    () => new Map(resumoEquipe.map((item) => [item.team_member_id, item] as const)),
    [resumoEquipe],
  );
  const produtividade = useMemo(() => (equipe ?? []).map((membro) => {
    const resumo = resumoPorMembro.get(membro.id);
    const total = Number(resumo?.completed_visits ?? 0);
    const success = Number(resumo?.success_visits ?? 0);
    const difficulties = Number(resumo?.difficulty_visits ?? 0);
    const goal = Number.isInteger(membro.monthly_visit_goal) && (membro.monthly_visit_goal ?? 0) >= 0
      ? membro.monthly_visit_goal ?? 0
      : 60;
    return {
      membro,
      total,
      success,
      difficulties,
      goal,
      progressPercent: goal > 0 ? Math.round((total / goal) * 100) : 0,
      effectivenessPercent: total > 0 ? Math.round((success / total) * 100) : 0,
    };
  }).sort((a, b) => b.total - a.total || a.membro.full_name.localeCompare(b.membro.full_name, 'pt-BR')), [equipe, resumoPorMembro]);

  const carga = useMemo(
    () => new Map(resumoEquipe.map((item) => [item.team_member_id, Number(item.pending_cases)] as const)),
    [resumoEquipe],
  );

  return (
    <>
      <PageHeader
        titulo="Equipe e servidores"
        descricao="Equipe de campo, recepção e distribuição de visitas entre servidores."
        acoes={
          canManage ? (
            <Button onClick={() => setNovoAberto(true)}>
              <Plus className="h-4 w-4" /> Novo servidor
            </Button>
          ) : null
        }
      />

      {canManage && !usuarios.some((usuario) => usuario.active && usuario.role === 'entrevistador') ? (
        <Card className="mb-4 border-amber-300">
          <CardContent className="p-3 text-sm text-amber-800">
            Ainda não há contas ativas com o perfil Entrevistador. Crie primeiro os acessos na área de Usuários; depois, vincule cada conta ao servidor correspondente nesta tela.
          </CardContent>
        </Card>
      ) : null}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-1">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Users className="h-4 w-4" /> Equipe ({equipe?.length ?? 0})</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <ListaSkeleton linhas={5} />
            ) : (equipe ?? []).length === 0 ? (
              <EmptyState titulo="Nenhum servidor cadastrado" />
            ) : (
              <ul className="divide-y divide-border">
                {(equipe ?? []).map((m) => (
                  <li key={m.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{m.full_name}</p>
                      <p className="text-xs text-muted-foreground">
                        {m.role_title ?? 'Servidor(a)'} · {carga.get(m.id) ?? 0} pendência(s)
                      </p>
                      {canManage ? (
                        <div className="mt-2 max-w-sm space-y-1">
                          <Label className="text-xs">Conta de acesso do entrevistador</Label>
                          <Select
                            value={m.profile_id ?? '__sem_vinculo__'}
                            onValueChange={(profileId) => atualizar.mutate({
                              id: m.id,
                              dados: { profile_id: profileId === '__sem_vinculo__' ? null : profileId },
                            })}
                            options={[
                              { value: '__sem_vinculo__', label: 'Sem vínculo de acesso' },
                              ...(m.profile_id ? usuarios.filter((usuario) => usuario.id === m.profile_id)
                                .map((usuario) => ({ value: usuario.id, label: usuario.full_name + ' · vínculo atual' })) : []),
                              ...usuarios
                                .filter((usuario) => usuario.active && usuario.role === 'entrevistador')
                                .filter((usuario) => !equipe?.some((outro) => outro.id !== m.id && outro.profile_id === usuario.id))
                                .filter((usuario) => usuario.id !== m.profile_id)
                                .map((usuario) => ({ value: usuario.id, label: usuario.full_name + ' · ' + usuario.email })),
                            ]}
                          />
                        </div>
                      ) : null}
                    </div>
                    {canManage ? (
                      <Switch
                        aria-label={`Ativar/desativar ${m.full_name}`}
                        checked={m.active}
                        onCheckedChange={(v) => atualizar.mutate({ id: m.id, dados: { active: v } })}
                      />
                    ) : (
                      <Badge>{m.active ? 'Ativo' : 'Inativo'}</Badge>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Distribuição de visitas</CardTitle>
          </CardHeader>
          <CardContent>
            {carregandoCasos ? (
              <ListaSkeleton linhas={5} />
            ) : totalPendentes === 0 ? (
              <EmptyState titulo="Nenhuma visita pendente para distribuir" />
            ) : (
              <>
                <div className="mb-2 text-xs text-muted-foreground">
                  {totalPendentes} visita(s) pendente(s) · página {paginaDistribuicao} de {totalPaginasDistribuicao} · exibindo {Math.min((paginaDistribuicao - 1) * tamanhoPaginaDistribuicao + 1, totalPendentes)}–{Math.min(paginaDistribuicao * tamanhoPaginaDistribuicao, totalPendentes)}
                </div>
                <div className="scroll-thin max-h-[620px] overflow-y-auto">
                <table className="w-full min-w-[680px]">
                  <thead className="border-b border-border bg-muted/50">
                    <tr>
                      <th className="table-head">Cidadão / protocolo</th>
                      <th className="table-head">Agendamento</th>
                      <th className="table-head">Status</th>
                      <th className="table-head">Responsável</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {pendentes.map((c) => (
                      <tr key={c.id}>
                        <td className="table-cell">
                          <Link to={`/casos/${c.id}`} className="font-semibold hover:underline">
                            {c.citizen?.full_name ?? 'Cidadão'}
                          </Link>
                          <p className="text-xs text-muted-foreground">{c.protocol} · {CASE_TYPE_LABEL[c.case_type]}</p>
                        </td>
                        <td className="table-cell whitespace-nowrap text-xs">{formatarData(c.appointment_date)}</td>
                        <td className="table-cell"><VisitStatusBadge status={c.visit_status} /></td>
                        <td className="table-cell">
                          {canManage ? (
                            <Select
                              aria-label={`Responsável por ${c.protocol}`}
                              value={c.assigned_to ?? ''}
                              onValueChange={(v) => atribuir.mutate({ id: c.id, memberId: v || null })}
                              options={(equipe ?? []).filter((m) => m.active).map((m) => ({ value: m.id, label: m.full_name }))}
                              placeholder="Não atribuído"
                              className="min-w-[150px]"
                            />
                          ) : (
                            <span className="text-xs">{c.assigned_member?.full_name ?? 'Não atribuído'}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
                {totalPaginasDistribuicao > 1 ? (
                  <div className="mt-3 flex items-center justify-center gap-3">
                    <Button variant="outline" disabled={paginaDistribuicao <= 1} onClick={() => setPaginaDistribuicao((pagina) => Math.max(1, pagina - 1))}>
                      Anterior
                    </Button>
                    <span className="text-xs text-muted-foreground">Página {paginaDistribuicao} de {totalPaginasDistribuicao}</span>
                    <Button variant="outline" disabled={paginaDistribuicao >= totalPaginasDistribuicao} onClick={() => setPaginaDistribuicao((pagina) => Math.min(totalPaginasDistribuicao, pagina + 1))}>
                      Próxima
                    </Button>
                  </div>
                ) : null}
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><UserCheck className="h-4 w-4" /> Metas & produtividade — {hoje.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}</CardTitle>
          <p className="text-sm text-muted-foreground">Visitas concluídas no mês, efetividade e progresso em relação à meta individual.</p>
        </CardHeader>
        <CardContent className="space-y-3">
          {carregandoResumo ? <p className="text-sm text-muted-foreground">Calculando produtividade e carga no banco…</p> : null}
          {erroResumo ? <p role="alert" className="text-sm text-destructive">Não foi possível carregar as métricas operacionais da equipe.</p> : null}
          {produtividade.length > 0 ? (
            <div className="h-[280px] w-full" role="img" aria-label="Gráfico de barras horizontais com visitas concluídas por entrevistador">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={produtividade.map((item) => ({ nome: item.membro.full_name, visitas: item.total }))} layout="vertical" margin={{ top: 4, right: 18, bottom: 4, left: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} />
                  <YAxis type="category" dataKey="nome" width={140} tick={{ fontSize: 11 }} />
                  <ChartTooltip />
                  <Bar dataKey="visitas" name="Visitas concluídas" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : null}
          {produtividade.length === 0 ? <EmptyState titulo="Sem entrevistadores cadastrados" /> : produtividade.map((item, index) => (
            <div key={item.membro.id} className="rounded-xl border border-border p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div><p className="text-sm font-semibold">{index + 1}. {item.membro.full_name}</p><p className="text-xs text-muted-foreground">{item.total} visita(s) concluída(s) · {item.success} com sucesso · {item.difficulties} dificuldade(s) de campo</p></div>
                <Badge>{item.effectivenessPercent}% de efetividade</Badge>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <div className="h-2 min-w-[140px] flex-1 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-brand-600" style={{ width: `${Math.min(100, item.progressPercent)}%` }} /></div>
                <span className="text-xs tabular-nums">{item.total}/{item.goal} ({item.progressPercent}%)</span>
                {canManage && item.membro.profile_id ? <label className="flex items-center gap-2 text-xs">Meta mensal <Input type="number" min={0} max={10000} className="h-8 w-24" defaultValue={item.goal} aria-label={`Meta mensal de ${item.membro.full_name}`} onBlur={(event) => { const value = Number(event.target.value); if (Number.isInteger(value) && value >= 0 && value <= 10000 && value !== item.goal && item.membro.profile_id) salvarMeta.mutate({ profileId: item.membro.profile_id, goal: value }); }} /></label> : null}
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground">Em aberto: {carga.get(item.membro.id) ?? 0} · Taxa de sucesso: {item.effectivenessPercent}%</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Modal open={novoAberto} onOpenChange={setNovoAberto} title="Novo servidor" description="Adiciona um membro à equipe para receber visitas.">
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="tm-nome">Nome *</Label>
            <Input id="tm-nome" value={nome} onChange={(e) => setNome(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tm-cargo">Cargo / função</Label>
            <Input id="tm-cargo" value={cargo} onChange={(e) => setCargo(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setNovoAberto(false)}>Cancelar</Button>
            <Button
              carregando={criar.isPending}
              disabled={nome.trim().length < 3}
              onClick={async () => {
                await criar.mutateAsync({ full_name: nome, role_title: cargo });
                setNome('');
                setCargo('Entrevistador(a)');
                setNovoAberto(false);
              }}
            >
              Cadastrar
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
