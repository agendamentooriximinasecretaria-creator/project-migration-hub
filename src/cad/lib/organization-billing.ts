export type OrganizationBillingStatus={kind:'exempt'|'annual'|'unknown'|'current'|'dueSoon'|'overdue';rotulo:string;classe:string;explicacao:string;daysUntilDue?:number};
export function statusVencimentoOrganizacao(dueDay:number,billingCycle:'monthly'|'annual'|'exempt',fee:number,now=new Date()):OrganizationBillingStatus{
 if(billingCycle==='exempt'||fee<=0)return{kind:'exempt',rotulo:'Isento',classe:'bg-muted text-muted-foreground',explicacao:'Contrato sem cobrança configurada.'};
 if(!Number.isInteger(dueDay)||dueDay<1||dueDay>31)return{kind:'unknown',rotulo:'Sem vencimento',classe:'bg-muted text-muted-foreground',explicacao:'O contrato não possui dia de vencimento válido.'};
 if(billingCycle==='annual')return{kind:'annual',rotulo:`Anual · dia ${dueDay}`,classe:'bg-sky-50 text-sky-800 ring-sky-200',explicacao:'O mês de aniversário do contrato não está armazenado; não é possível prever a data anual apenas com due_day.'};
 const y=now.getFullYear(),m=now.getMonth(),today=now.getDate(),day=Math.min(dueDay,new Date(y,m+1,0).getDate());
 const daysUntilDue=Math.round((Date.UTC(y,m,day)-Date.UTC(y,m,today))/86400000);
 if(daysUntilDue<0)return{kind:'overdue',rotulo:`Vencida há ${-daysUntilDue} dia(s)`,classe:'bg-rose-50 text-rose-800 ring-rose-200',explicacao:'O dia de vencimento deste mês já passou. Esta régua não confirma se o pagamento foi recebido.',daysUntilDue};
 if(daysUntilDue<=7)return{kind:'dueSoon',rotulo:daysUntilDue===0?'Vence hoje':`Vence em ${daysUntilDue} dia(s)`,classe:'bg-amber-50 text-amber-800 ring-amber-200',explicacao:'Vencimento próximo conforme o contrato; recebimentos não são conciliados automaticamente.',daysUntilDue};
 return{kind:'current',rotulo:'Em dia',classe:'bg-emerald-50 text-emerald-800 ring-emerald-200',explicacao:'A data contratual deste mês ainda não chegou. O status é por calendário, não por confirmação de pagamento.',daysUntilDue};
}