import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/cad/lib/utils';
import { Button } from './button';

export function Badge({
  children,
  className,
  ...props
}: HTMLAttributes<HTMLSpanElement> & { children: ReactNode }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-semibold text-foreground ring-1 ring-inset ring-border',
        className,
      )}
      {...props}
    >
      {children}
    </span>
  );
}

export function EmptyState({
  titulo,
  descricao,
  acao,
  icone,
}: {
  titulo: string;
  descricao?: string | undefined;
  acao?: ReactNode | undefined;
  icone?: ReactNode | undefined;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      {icone ? (
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 dark:bg-slate-800">
          {icone}
        </div>
      ) : null}
      <p className="text-sm font-semibold text-foreground">{titulo}</p>
      {descricao ? <p className="mt-1 max-w-sm text-sm text-muted-foreground">{descricao}</p> : null}
      {acao ? <div className="mt-4">{acao}</div> : null}
    </div>
  );
}

export function Skeleton({ className }: { className?: string  | undefined}) {
  return <div className={cn('animate-pulse rounded-lg bg-muted', className)} />;
}

export function ListaSkeleton({ linhas = 6 }: { linhas?: number  | undefined}) {
  return (
    <div className="space-y-2 p-4" role="status" aria-label="Carregando">
      {Array.from({ length: linhas }).map((_, i) => (
        <Skeleton key={i} className="h-14 w-full" />
      ))}
    </div>
  );
}

export function Paginacao({
  pagina,
  totalPaginas,
  total,
  aoMudar,
}: {
  pagina: number;
  totalPaginas: number;
  total: number;
  aoMudar: (pagina: number) => void;
}) {
  if (total === 0) return null;
  return (
    <div className="flex flex-col items-center justify-between gap-3 border-t border-border px-4 py-3 sm:flex-row">
      <p className="text-xs text-muted-foreground" aria-live="polite">
        <strong className="font-semibold text-foreground">{total}</strong> {total === 1 ? 'registro' : 'registros'} · página {pagina} de{' '}
        {Math.max(totalPaginas, 1)}
      </p>
      <div className="flex items-center gap-1">
        <Button variant="outline" size="sm" onClick={() => aoMudar(pagina - 1)} disabled={pagina <= 1}>
          Anterior
        </Button>
        <Button variant="outline" size="sm" onClick={() => aoMudar(pagina + 1)} disabled={pagina >= totalPaginas}>
          Próxima
        </Button>
      </div>
    </div>
  );
}

export function Pagination({
  page,
  totalPages,
  total,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  total: number;
  onPageChange: (page: number) => void;
}) {
  return <Paginacao pagina={page} totalPaginas={totalPages} total={total} aoMudar={onPageChange} />;
}

export function StatCard({
  rotulo,
  valor,
  detalhe,
  icone,
  className,
}: {
  rotulo: string;
  valor: string | number;
  detalhe?: string | undefined;
  icone?: ReactNode | undefined;
  className?: string | undefined;
}) {
  return (
    <div className={cn('rounded-2xl border border-border bg-card p-4 shadow-card', className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{rotulo}</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">{valor}</p>
          {detalhe ? <p className="mt-0.5 text-xs text-muted-foreground">{detalhe}</p> : null}
        </div>
        {icone ? (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-slate-800">
            {icone}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function BarraProgresso({
  valor,
  maximo,
  tom = 'bg-brand-500',
  rotulo,
}: {
  valor: number;
  maximo: number;
  tom?: string | undefined;
  rotulo: string;
}) {
  const percentual = maximo > 0 ? Math.round((valor / maximo) * 100) : 0;
  return (
    <div
      className="h-2 w-full overflow-hidden rounded-full bg-muted"
      role="meter"
      aria-label={rotulo}
      aria-valuenow={valor}
      aria-valuemin={0}
      aria-valuemax={maximo}
    >
      <div className={cn('h-full rounded-full transition-all', tom)} style={{ width: `${percentual}%` }} />
    </div>
  );
}
