import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from 'react';
import type { BillingCycle, OrganizationType } from '@/cad/lib/types';

export type OrganizationForm = {
  name: string;
  acronym: string;
  city: string;
  prefeitura_cnpj: string;
  state: string;
  organization_type: OrganizationType;
  plan_id: string | null;
  plan_name: string;
  monthly_fee: number;
  billing_cycle: BillingCycle;
  due_day: number;
  max_users: number;
  contract_notes: string;
  logo_url: string;
  admin_full_name: string;
  admin_email: string;
  admin_password: string;
  seed_default_neighborhoods: boolean;
};

function createInitialOrganizationForm(): OrganizationForm {
  return {
    name: '',
    acronym: '',
    city: '',
    prefeitura_cnpj: '',
    state: '',
    organization_type: 'public',
    plan_id: null,
    plan_name: 'Personalizado',
    monthly_fee: 0,
    billing_cycle: 'monthly',
    due_day: 10,
    max_users: 10,
    contract_notes: '',
    logo_url: '',
    admin_full_name: '',
    admin_email: '',
    admin_password: '',
    seed_default_neighborhoods: true,
  };
}

type MasterOrganizationDraftContextValue = {
  form: OrganizationForm;
  setForm: Dispatch<SetStateAction<OrganizationForm>>;
  passoCadastro: 1 | 2 | 3;
  setPassoCadastro: Dispatch<SetStateAction<1 | 2 | 3>>;
  hasDraft: boolean;
  resetOrganizationDraft: () => void;
};

const MasterOrganizationDraftContext = createContext<MasterOrganizationDraftContextValue | null>(null);

export function MasterOrganizationDraftProvider({ children }: { children: ReactNode }) {
  const [form, setForm] = useState<OrganizationForm>(createInitialOrganizationForm);
  const [passoCadastro, setPassoCadastro] = useState<1 | 2 | 3>(1);
  const initialForm = useMemo(createInitialOrganizationForm, []);
  const hasDraft = Object.keys(initialForm).some((key) => (
    form[key as keyof OrganizationForm] !== initialForm[key as keyof OrganizationForm]
  ));

  const resetOrganizationDraft = useCallback(() => {
    setForm(createInitialOrganizationForm());
    setPassoCadastro(1);
  }, []);

  useEffect(() => {
    if (!hasDraft) return;

    const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };

    window.addEventListener('beforeunload', warnBeforeLeaving);
    return () => window.removeEventListener('beforeunload', warnBeforeLeaving);
  }, [hasDraft]);

  // The draft (including the administrator password) stays in memory only.
  // It is intentionally not written to localStorage or sessionStorage.
  const value = useMemo(() => ({
    form,
    setForm,
    passoCadastro,
    setPassoCadastro,
    hasDraft,
    resetOrganizationDraft,
  }), [form, passoCadastro, hasDraft, resetOrganizationDraft]);

  return (
    <MasterOrganizationDraftContext.Provider value={value}>
      {children}
    </MasterOrganizationDraftContext.Provider>
  );
}

export function useMasterOrganizationDraft() {
  const context = useContext(MasterOrganizationDraftContext);
  if (!context) {
    throw new Error('useMasterOrganizationDraft deve ser usado dentro de MasterOrganizationDraftProvider.');
  }
  return context;
}
