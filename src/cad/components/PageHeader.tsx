import type { ReactNode } from 'react';
import { Link } from '@/lib/cad-navigation';
import { ChevronLeft } from 'lucide-react';
import { cn } from '@/cad/lib/utils';

export function PageHeader({
  titulo,
  descricao,
  acoes,
  voltarPara,
  voltarRotulo = 'Voltar',
  className,
}: {
  titulo: string;
  descricao?: string | undefined;
  acoes?: ReactNode | undefined;
  voltarPara?: string | undefined;
  voltarRotulo?: string | undefined;
  className?: string | undefined;
}) {
  return (
    <div className={cn('mb-5', className)}>
      {voltarPara ? (
        <Link
          to={voltarPara}
          className="mb-2 inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-brand-700"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          {voltarRotulo}
        </Link>
      ) : null}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="break-words text-xl font-bold tracking-tight text-foreground [overflow-wrap:anywhere] sm:text-2xl">{titulo}</h1>
          {descricao ? <p className="mt-1 break-words text-sm text-muted-foreground [overflow-wrap:anywhere]">{descricao}</p> : null}
        </div>
        {acoes ? <div className="flex flex-wrap items-center gap-2">{acoes}</div> : null}
      </div>
    </div>
  );
}
