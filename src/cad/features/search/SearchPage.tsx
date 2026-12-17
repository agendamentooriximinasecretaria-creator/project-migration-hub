import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from '@/lib/cad-navigation';
import { Search } from 'lucide-react';
import { Badge, Button, Card, CardContent, EmptyState, Input } from '@/cad/components/ui';
import { PageHeader } from '@/cad/components/PageHeader';
import { VisitStatusBadge } from '@/cad/components/StatusBadges';
import { useGlobalSearch } from '@/cad/features/hooks';
import { CASE_TYPE_LABEL } from '@/cad/lib/constants';
import { formatarCpf, formatarData, iniciais } from '@/cad/lib/utils';

export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const termoUrl = params.get('q') ?? '';
  const [texto, setTexto] = useState(termoUrl);
  const { data, isLoading } = useGlobalSearch(termoUrl);

  function buscar(e: FormEvent) {
    e.preventDefault();
    setParams({ q: texto.trim() });
  }

  return (
    <>
      <PageHeader titulo="Busca global" descricao="Pesquisa cidadãos, CPF, NIS, protocolo e casos em todos os anos." />
      <Card className="mb-4">
        <CardContent className="p-4">
          <form onSubmit={buscar} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Nome, CPF, NIS ou protocolo…" className="pl-9" aria-label="Termo de busca" />
            </div>
            <Button type="submit">Buscar</Button>
          </form>
        </CardContent>
      </Card>

      {!termoUrl ? (
        <Card><EmptyState titulo="Informe um termo para buscar" /></Card>
      ) : isLoading ? (
        <Card><CardContent className="p-6 text-sm text-muted-foreground">Buscando…</CardContent></Card>
      ) : (data?.citizens?.length ?? 0) + (data?.cases?.length ?? 0) === 0 ? (
        <Card><EmptyState titulo={`Nenhum resultado para “${termoUrl}”`} /></Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <CardContent className="p-0">
              <p className="border-b border-border p-4 text-sm font-semibold">Cidadãos ({data?.citizens?.length ?? 0})</p>
              <ul className="divide-y divide-border">
                {(data?.citizens ?? []).map((c) => (
                  <li key={c.id}>
                    <Link to={`/cidadaos/${c.id}`} className="flex items-center gap-3 p-4 hover:bg-muted/40">
                      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-700 dark:bg-slate-800 dark:text-brand-300">
                        {iniciais(c.full_name)}
                      </span>
                      <span>
                        <span className="block font-semibold">{c.full_name}</span>
                        <span className="block text-xs text-muted-foreground">CPF {formatarCpf(c.cpf)} {c.nis ? `· NIS ${c.nis}` : ''}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-0">
              <p className="border-b border-border p-4 text-sm font-semibold">Atendimentos ({data?.cases?.length ?? 0})</p>
              <ul className="divide-y divide-border">
                {(data?.cases ?? []).map((c) => (
                  <li key={c.id}>
                    <Link to={`/casos/${c.id}`} className="block p-4 hover:bg-muted/40">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">{c.citizen?.full_name ?? 'Cidadão'}</span>
                        <VisitStatusBadge status={c.visit_status} />
                      </span>
                      <span className="mt-1 block text-xs text-muted-foreground">
                        {c.protocol} · {CASE_TYPE_LABEL[c.case_type]} · {formatarData(c.appointment_date)}
                      </span>
                      {c.address?.neighborhood ? <Badge className="mt-1">{c.address.neighborhood}</Badge> : null}
                    </Link>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>
      )}
    </>
  );
}
