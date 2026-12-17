import { useEffect, useState } from 'react';
import { Link } from '@/lib/cad-navigation';
import { History, Search } from 'lucide-react';
import {
  Badge,
  Card,
  CardContent,
  EmptyState,
  Input,
  ListaSkeleton,
  Paginacao,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/cad/components/ui';
import { PageHeader } from '@/cad/components/PageHeader';
import { useAuth } from '@/cad/features/auth/AuthProvider';
import { useAuditLogs, useCaseEventsList } from '@/cad/features/hooks';
import { CASE_EVENT_LABEL, CASE_TYPE_LABEL, FIELD_LABEL } from '@/cad/lib/constants';
import { formatarDataHora } from '@/cad/lib/utils';

function resumoDados(dados: Record<string, unknown> | null): string {
  if (!dados) return '—';
  const chaves = Object.keys(dados).slice(0, 4);
  return chaves.map((k) => `${FIELD_LABEL[k] ?? k}: ${String(dados[k] ?? '—')}`).join(' · ');
}

export function HistoryPage() {
  const { canAudit } = useAuth();
  const [busca, setBusca] = useState('');
  const [buscaAplicada, setBuscaAplicada] = useState('');
  const [pagina, setPagina] = useState(1);
  const { data, isLoading } = useCaseEventsList({ search: buscaAplicada, page: pagina, page_size: 25 });
  const { data: auditoria, isLoading: carregandoAuditoria } = useAuditLogs();

  useEffect(() => {
    const t = window.setTimeout(() => {
      setBuscaAplicada(busca);
      setPagina(1);
    }, 300);
    return () => window.clearTimeout(t);
  }, [busca]);

  const totalPaginas = Math.max(1, Math.ceil((data?.total ?? 0) / 25));

  return (
    <>
      <PageHeader
        titulo="Histórico de atendimentos"
        descricao="Trilha de eventos imutável: quem alterou, quando e o que mudou em cada caso."
      />

      <Tabs defaultValue="eventos">
        <TabsList>
          <TabsTrigger value="eventos">Eventos dos casos</TabsTrigger>
          {canAudit ? <TabsTrigger value="auditoria">Auditoria do sistema</TabsTrigger> : null}
        </TabsList>

        <TabsContent value="eventos">
          <Card className="mb-4">
            <CardContent className="p-4">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por protocolo, cidadão, evento ou autor…" className="pl-9" aria-label="Buscar histórico" />
              </div>
            </CardContent>
          </Card>
          <Card className="overflow-hidden">
            {isLoading ? (
              <ListaSkeleton linhas={7} />
            ) : (data?.items ?? []).length === 0 ? (
              <EmptyState icone={<History className="h-5 w-5" />} titulo="Nenhum evento encontrado" />
            ) : (
              <>
                <ol className="divide-y divide-border">
                  {(data?.items ?? []).map((e) => (
                    <li key={e.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge>{CASE_EVENT_LABEL[e.event_type] ?? e.event_type}</Badge>
                          <Link to={`/casos/${e.case_id}`} className="font-semibold hover:underline">
                            {e.case_item?.citizen?.full_name ?? 'Caso'}
                          </Link>
                          <span className="font-mono text-xs text-muted-foreground">{e.case_item?.protocol}</span>
                          {e.case_item ? <span className="text-xs text-muted-foreground">{CASE_TYPE_LABEL[e.case_item.case_type]}</span> : null}
                        </div>
                        <p className="mt-1 text-sm text-muted-foreground">
                          Por {e.actor_name ?? 'Sistema'} · {formatarDataHora(e.created_at)}
                        </p>
                        {e.changed_fields?.length ? (
                          <p className="mt-1 text-xs text-muted-foreground">
                            Campos: {e.changed_fields.map((c) => FIELD_LABEL[c] ?? c).join(', ')}
                          </p>
                        ) : null}
                      </div>
                      <div className="shrink-0 text-xs text-muted-foreground">
                        {e.new_data ? <p className="max-w-xs break-words">{resumoDados(e.new_data)}</p> : null}
                      </div>
                    </li>
                  ))}
                </ol>
                <Paginacao pagina={pagina} totalPaginas={totalPaginas} total={data?.total ?? 0} aoMudar={setPagina} />
              </>
            )}
          </Card>
        </TabsContent>

        {canAudit ? (
          <TabsContent value="auditoria">
            <Card className="overflow-hidden">
              {carregandoAuditoria ? (
                <ListaSkeleton linhas={7} />
              ) : (auditoria ?? []).length === 0 ? (
                <EmptyState titulo="Sem registros de auditoria" />
              ) : (
                <div className="scroll-thin overflow-x-auto">
                  <table className="w-full min-w-[900px]">
                    <thead className="border-b border-border bg-muted/50">
                      <tr>
                        <th className="table-head">Data/hora</th>
                        <th className="table-head">Tabela</th>
                        <th className="table-head">Ação</th>
                        <th className="table-head">Autor</th>
                        <th className="table-head">Registro</th>
                        <th className="table-head">Dados</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {(auditoria ?? []).map((a) => (
                        <tr key={a.id}>
                          <td className="table-cell whitespace-nowrap text-xs">{formatarDataHora(a.created_at)}</td>
                          <td className="table-cell font-mono text-xs">{a.table_name}</td>
                          <td className="table-cell"><Badge>{a.action}</Badge></td>
                          <td className="table-cell text-xs">{a.actor_name ?? 'Sistema'}</td>
                          <td className="table-cell font-mono text-[10px]">{a.record_id ?? '—'}</td>
                          <td className="table-cell text-xs">{resumoDados(a.new_data ?? a.old_data)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </TabsContent>
        ) : null}
      </Tabs>
    </>
  );
}
