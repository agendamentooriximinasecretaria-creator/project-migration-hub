import { Badge } from '@/cad/components/ui';
import { cadUnicoDueDate, cadUnicoValidityStatus } from '@/cad/lib/cadunico-validity';
function formatarDataISO(value: string | null) { if (!value) return 'não informada'; const [y,m,d]=value.slice(0,10).split('-'); return y&&m&&d ? d+'/'+m+'/'+y : 'não informada'; }
export function CadUnicoValidityBadge({ lastUpdatedAt }: { lastUpdatedAt?: string | null | undefined }) {
 const status=cadUnicoValidityStatus(lastUpdatedAt), dueDate=cadUnicoDueDate(lastUpdatedAt);
 const config={
  unknown:{label:'Sem data confirmada',className:'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:ring-amber-900'},
  updated:{label:'CadÚnico atualizado',className:'bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:ring-emerald-900'},
  review:{label:'Revisar CadÚnico',className:'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:ring-amber-900'},
  expired:{label:'CadÚnico vencido',className:'bg-rose-50 text-rose-800 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-200 dark:ring-rose-900'},
 }[status];
 const title=lastUpdatedAt
 ? 'Última atualização confirmada: '+formatarDataISO(lastUpdatedAt)+'. Validade de referência: 24 meses; alerta preventivo após 18 meses.'+(dueDate?' Data-limite estimada: '+formatarDataISO(dueDate)+'.':'')
 : 'Nenhuma data de atualização do CadÚnico foi confirmada no cadastro. Verifique com a família antes de alterar essa informação.';
 return <Badge title={title} className={config.className}>{config.label}</Badge>;
}