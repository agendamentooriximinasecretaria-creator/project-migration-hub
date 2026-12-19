export type BillingCycle = 'monthly' | 'annual' | 'exempt';

export type OrganizationBillingStatus = {
  kind: 'exempt' | 'annual' | 'unknown' | 'current' | 'dueSoon' | 'overdue';
  rotulo: string;
  classe: string;
  explicacao: string;
  daysUntilDue?: number;
};

export type MasterCommercialFilter =
  | 'all'
  | 'paying-current'
  | 'exempt'
  | 'due-soon'
  | 'overdue'
  | 'suspended';

export type MasterBillingOrganization = {
  id: string;
  status: 'active' | 'suspended' | null | undefined;
  billing_cycle: BillingCycle | null | undefined;
  monthly_fee: number | null | undefined;
  due_day: number | null | undefined;
  max_users: number | null | undefined;
};

export type MasterCommercialMetrics = {
  mrr: number;
  arr: number;
  payingOrganizations: number;
  exemptOrganizations: number;
  activeOperators: number;
  contractedOperators: number;
};

export function isOrganizationExempt(
  billingCycle: BillingCycle | string | null | undefined,
  fee: number | null | undefined,
): boolean {
  return billingCycle === 'exempt' || Number(fee ?? 0) <= 0;
}

export function statusVencimentoOrganizacao(
  dueDay: number,
  billingCycle: BillingCycle,
  fee: number,
  now = new Date(),
): OrganizationBillingStatus {
  if (isOrganizationExempt(billingCycle, fee)) {
    return {
      kind: 'exempt',
      rotulo: 'Isento / Parceria',
      classe: 'bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300',
      explicacao: 'Contrato isento de cobrança. O acesso aos operadores é permanentemente liberado e nunca é bloqueado por vencimento.',
    };
  }

  if (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31) {
    return {
      kind: 'unknown',
      rotulo: 'Sem vencimento',
      classe: 'bg-muted text-muted-foreground',
      explicacao: 'O contrato não possui dia de vencimento válido.',
    };
  }

  if (billingCycle === 'annual') {
    return {
      kind: 'annual',
      rotulo: `Anual · dia ${dueDay}`,
      classe: 'bg-sky-50 text-sky-800 ring-sky-200',
      explicacao: 'O mês de aniversário do contrato não está armazenado; não é possível prever a data anual apenas com due_day.',
    };
  }

  const year = now.getFullYear();
  const month = now.getMonth();
  const today = now.getDate();
  const lastDayOfMonth = new Date(year, month + 1, 0).getDate();
  const effectiveDueDay = Math.min(dueDay, lastDayOfMonth);
  const daysUntilDue = Math.round(
    (Date.UTC(year, month, effectiveDueDay) - Date.UTC(year, month, today)) / 86_400_000,
  );

  if (daysUntilDue < 0) {
    return {
      kind: 'overdue',
      rotulo: `Vencida há ${-daysUntilDue} dia(s)`,
      classe: 'bg-rose-50 text-rose-800 ring-rose-200',
      explicacao: 'O dia de vencimento deste mês já passou. Esta régua não confirma se o pagamento foi recebido.',
      daysUntilDue,
    };
  }

  if (daysUntilDue <= 7) {
    return {
      kind: 'dueSoon',
      rotulo: daysUntilDue === 0 ? 'Vence hoje' : `Vence em ${daysUntilDue} dia(s)`,
      classe: 'bg-amber-50 text-amber-800 ring-amber-200',
      explicacao: 'Vencimento próximo conforme o contrato; recebimentos não são conciliados automaticamente.',
      daysUntilDue,
    };
  }

  return {
    kind: 'current',
    rotulo: 'Em dia',
    classe: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
    explicacao: 'A data contratual deste mês ainda não chegou. O status é por calendário, não por confirmação de pagamento.',
    daysUntilDue,
  };
}

export function calcularMetricasComerciaisMaster(
  organizations: readonly MasterBillingOrganization[],
  activeUsersByOrganization: ReadonlyMap<string, number>,
): MasterCommercialMetrics {
  const activeOrganizations = organizations.filter((item) => item.status === 'active');

  const mrr = activeOrganizations.reduce((total, item) => {
    if (item.billing_cycle !== 'monthly' || isOrganizationExempt(item.billing_cycle, item.monthly_fee)) {
      return total;
    }
    return total + Number(item.monthly_fee ?? 0);
  }, 0);

  const annualContractValue = activeOrganizations.reduce((total, item) => {
    if (item.billing_cycle !== 'annual' || isOrganizationExempt(item.billing_cycle, item.monthly_fee)) {
      return total;
    }
    return total + Number(item.monthly_fee ?? 0);
  }, 0);

  const payingOrganizations = organizations.filter(
    (item) => !isOrganizationExempt(item.billing_cycle, item.monthly_fee),
  ).length;
  const exemptOrganizations = organizations.length - payingOrganizations;

  const contractedOperators = activeOrganizations.reduce(
    (total, item) => total + Math.max(0, Number(item.max_users ?? 0)),
    0,
  );
  const activeOperators = activeOrganizations.reduce(
    (total, item) => total + Math.max(0, Number(activeUsersByOrganization.get(item.id) ?? 0)),
    0,
  );

  return {
    mrr,
    arr: mrr * 12 + annualContractValue,
    payingOrganizations,
    exemptOrganizations,
    activeOperators,
    contractedOperators,
  };
}

export function correspondeAoFiltroComercial(
  organization: MasterBillingOrganization,
  filter: MasterCommercialFilter,
  now = new Date(),
): boolean {
  if (filter === 'all') return true;
  if (filter === 'suspended') return organization.status === 'suspended';
  if (filter === 'exempt') {
    return isOrganizationExempt(organization.billing_cycle, organization.monthly_fee);
  }

  if (organization.status !== 'active') return false;

  const billing = statusVencimentoOrganizacao(
    Number(organization.due_day ?? 0),
    organization.billing_cycle ?? 'monthly',
    Number(organization.monthly_fee ?? 0),
    now,
  );

  switch (filter) {
    case 'paying-current':
      return billing.kind === 'current' || billing.kind === 'annual';
    case 'due-soon':
      return billing.kind === 'dueSoon';
    case 'overdue':
      return billing.kind === 'overdue';
    default:
      return false;
  }
}
