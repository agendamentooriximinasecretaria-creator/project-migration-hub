import { useEffect, useState } from 'react';
import { AlertTriangle, Clock } from 'lucide-react';
import { calcularTempoEspera, cn } from '@/cad/lib/utils';
import { useLookups } from '@/cad/features/hooks';
import {
  ROLE_LABEL,
  ROLE_TONE,
  APPOINTMENT_STATUS_LABEL,
  APPOINTMENT_STATUS_TONE,
  SITUATION_LABEL,
  SITUATION_TONE,
  VISIT_STATUS_LABEL,
  VISIT_STATUS_TONE,
} from '@/cad/lib/constants';
import type { AppRole, AppointmentStatus, Situation, VisitStatus } from '@/cad/lib/types';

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

export function AppointmentStatusBadge({ status, className }: { status: AppointmentStatus; className?: string | undefined }) {
  return (
    <span
      className={cn(
        'inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset',
        APPOINTMENT_STATUS_TONE[status],
        className,
      )}
    >
      {APPOINTMENT_STATUS_LABEL[status]}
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

type StatusComTempo = VisitStatus | AppointmentStatus;

function dataAgendadaVencida(data: string | null | undefined, horario: string | null | undefined, agora: number): boolean {
  if (!data) return false;
  const dia = data.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) {
    const instante = new Date(data).getTime();
    return Number.isFinite(instante) && instante < agora;
  }
  if (!horario) {
    const hoje = new Date(agora);
    const hojeLocal = [hoje.getFullYear(), String(hoje.getMonth() + 1).padStart(2, '0'), String(hoje.getDate()).padStart(2, '0')].join('-');
    return dia < hojeLocal;
  }
  const horaValida = /^\d{2}:\d{2}$/.test(horario) ? horario : '00:00';
  const instante = new Date(dia + 'T' + horaValida + ':00').getTime();
  return Number.isFinite(instante) && instante < agora;
}

export function TempoEsperaBadge({ data, visitStatus, situation, dataAgendamento, horarioAgendamento, somenteVencidosOuReagendados = false, className }: {
  data?: string | null | undefined;
  visitStatus?: StatusComTempo | null | undefined;
  situation?: Situation | null | undefined;
  dataAgendamento?: string | null | undefined;
  horarioAgendamento?: string | null | undefined;
  somenteVencidosOuReagendados?: boolean | undefined;
  className?: string | undefined;
}) {
  const [instanteAtual, setInstanteAtual] = useState(() => Date.now());
  const { data: configuracaoPrazos } = useLookups('config_prazos', false);
  const lerPrazo = (chave: string, padrao: number) => {
    const valor = Number(configuracaoPrazos?.find((item) => item.label === chave && item.active)?.value);
    return Number.isInteger(valor) && valor >= 1 && valor <= 365 ? valor : padrao;
  };
  const diasAtencao = lerPrazo('dias_atencao', 7);
  const diasCritico = Math.max(lerPrazo('dias_critico', 15), diasAtencao + 1);
  useEffect(() => {
    const intervalo = window.setInterval(() => setInstanteAtual(Date.now()), 60000);
    return () => window.clearInterval(intervalo);
  }, []);
  if (visitStatus === 'realizado' || visitStatus === 'cancelado') return null;
  const vencido = dataAgendadaVencida(dataAgendamento, horarioAgendamento, instanteAtual);
  if (somenteVencidosOuReagendados && !vencido && visitStatus !== 'reagendado') return null;
  const dataBase = vencido ? dataAgendamento : data;
  if (!dataBase) return null;
  const dataCalculo = vencido && dataAgendamento && horarioAgendamento
    ? dataAgendamento.slice(0, 10) + 'T' + horarioAgendamento + ':00'
    : dataBase;
  const info = calcularTempoEspera(dataCalculo, vencido ? 'atraso' : 'espera', diasAtencao, diasCritico);
  if (info.texto === 'Tempo indisponível' || info.texto === 'Data ainda não alcançada') return null;
  const tons = {
    recente: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:ring-emerald-900',
    atencao: 'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:ring-amber-900',
    critico: 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-200 dark:ring-rose-900',
  };
  const prefixoUrgencia = situation === 'urgente' ? 'Caso urgente. ' : '';
  return (
    <span role='status' title={prefixoUrgencia + info.texto} className={cn('inline-flex max-w-full items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold leading-tight ring-1 ring-inset', tons[info.nivel], className)}>
      {info.nivel === 'critico' ? <AlertTriangle className='h-3 w-3 shrink-0' aria-hidden='true' /> : <Clock className='h-3 w-3 shrink-0' aria-hidden='true' />}
      <span className='break-words'>{info.texto}</span>
    </span>
  );
}