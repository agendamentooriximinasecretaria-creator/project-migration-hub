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
import { useAssignCase, useCases, useCreateTeamMember, useTeam, useUpdateTeamMember } from '@/cad/features/hooks';
import { CASE_TYPE_LABEL } from '@/cad/lib/constants';
import { formatarData } from '@/cad/lib/utils';

export function TeamPage() {
  const { canManage, canWrite } = useAuth();
  const { data: equipe, isLoading } = useTeam();
  const { data: casos } = useCases({ page_size: 200, visit_status: 'todos' });
  const criar = useCreateTeamMember();
  const atualizar = useUpdateTeamMember();
  const atribuir = useAssignCase();
  const [novoAberto, setNovoAberto] = useState(false);
  const [nome, setNome] = useState('');
  const [cargo, setCargo] = useState('Entrevistador(a)');

  const pendentes = useMemo(
    () => (casos?.items ?? []).filter((c) => !c.deleted_at && ['agendado', 'pendente', 'reagendado', 'nao_realizado'].includes(c.visit_status)),
    [casos],
  );

  const carga = useMemo(() => {
    const mapa = new Map<string, number>();
    (casos?.items ?? []).forEach((c) => {
      if (c.assigned_to && !c.deleted_at && c.visit_status !== 'realizado') {
        mapa.set(c.assigned_to, (mapa.get(c.assigned_to) ?? 0) + 1);
      }
    });
    return mapa;
  }, [casos]);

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
                  <li key={m.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{m.full_name}</p>
                      <p className="text-xs text-muted-foreground">
                        {m.role_title ?? 'Servidor(a)'} · {carga.get(m.id) ?? 0} pendência(s)
                      </p>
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
            {pendentes.length === 0 ? (
              <EmptyState titulo="Nenhuma visita pendente para distribuir" />
            ) : (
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
                    {pendentes.slice(0, 100).map((c) => (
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
                          {canWrite ? (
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
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><UserCheck className="h-4 w-4" /> Carga por servidor</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          {(equipe ?? []).map((m) => (
            <div key={m.id} className="rounded-xl border border-border p-3">
              <p className="truncate text-xs font-semibold text-muted-foreground">{m.full_name}</p>
              <p className="mt-1 text-2xl font-bold tabular-nums">{carga.get(m.id) ?? 0}</p>
              <p className="text-[11px] text-muted-foreground">visitas em aberto</p>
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
