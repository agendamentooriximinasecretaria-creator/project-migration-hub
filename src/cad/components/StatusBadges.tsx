import { cn } from '@/cad/lib/utils';
import {
  ROLE_LABEL,
  ROLE_TONE,
  SITUATION_LABEL,
  SITUATION_TONE,
  VISIT_STATUS_LABEL,
  VISIT_STATUS_TONE,
} from '@/cad/lib/constants';
import type { AppRole, Situation, VisitStatus } from '@/cad/lib/types';

export function VisitStatusBadge({ status, className }: { status: VisitStatus; className?: string  | undefined}) {
  return (
    <span
      className={cn(
        'inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset',
        VISIT_STATUS_TONE[status],
        className,
      )}
    >
      {VISIT_STATUS_LABEL[status]}
    </span>
  );
}

export function SituationBadge({ situation, className }: { situation: Situation; className?: string  | undefined}) {
  return (
    <span
      className={cn(
        'inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset',
        SITUATION_TONE[situation],
        className,
      )}
    >
      {SITUATION_LABEL[situation]}
    </span>
  );
}

export function RoleBadge({ role, className }: { role: AppRole; className?: string  | undefined}) {
  return (
    <span
      className={cn(
        'inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset',
        ROLE_TONE[role],
        className,
      )}
    >
      {ROLE_LABEL[role]}
    </span>
  );
}
