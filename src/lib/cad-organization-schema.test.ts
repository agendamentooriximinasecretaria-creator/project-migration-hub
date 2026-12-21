import { describe, expect, it } from 'vitest';
import {
  cadOrganizationPlanCreateSchema,
  cadOrganizationPlanUpdateSchema,
  cadOrganizationSchema,
  cadOrganizationUpdateSchema,
} from './cad-organization-schema';

const baseOrganization = {
  name: 'Secretaria Municipal de Assistência Social',
  slug: 'secretaria-municipal-de-assistencia-social',
  state: 'pa',
  organization_type: 'public',
  admin_full_name: 'Administrador Municipal',
  admin_email: 'admin@prefeitura.gov.br',
  admin_password: 'Senha-Segura-2026!',
    idempotency_key: '11111111-1111-4111-8111-111111111111',
};

describe('cadOrganizationSchema — plano e licenças', () => {
  it('aplica plano e limite padrão quando os campos comerciais não são informados', () => {
    const parsed = cadOrganizationSchema.safeParse(baseOrganization);

    expect(parsed.success).toBe(true);
    if (!parsed.success) throw parsed.error;

    expect(parsed.data.organization_type).toBe('public');
    expect(parsed.data.plan_id).toBeNull();
    expect(parsed.data.plan_name).toBe('Padrão');
    expect(parsed.data.monthly_fee).toBe(0);
    expect(parsed.data.billing_cycle).toBe('monthly');
    expect(parsed.data.due_day).toBe(10);
    expect(parsed.data.max_users).toBe(10);
  });

  it('converte valor monetário e limite para números e aceita contrato anual', () => {
    const parsed = cadOrganizationSchema.safeParse({
      ...baseOrganization,
      organization_type: 'private',
      plan_name: 'Padrão 15 usuários',
      monthly_fee: '1200.50',
      billing_cycle: 'annual',
      due_day: '15',
      max_users: '15',
      contract_notes: 'Anuidade conforme contrato.',
    });

    expect(parsed.success).toBe(true);
    if (!parsed.success) throw parsed.error;

    expect(parsed.data.organization_type).toBe('private');
    expect(parsed.data.monthly_fee).toBe(1200.5);
    expect(parsed.data.billing_cycle).toBe('annual');
    expect(parsed.data.due_day).toBe(15);
    expect(parsed.data.max_users).toBe(15);
    expect(parsed.data.contract_notes).toBe('Anuidade conforme contrato.');
  });

  it('rejeita tipo de organização fora das opções públicas e privadas', () => {
    const parsed = cadOrganizationSchema.safeParse({
      ...baseOrganization,
      organization_type: 'nonprofit',
    });

    expect(parsed.success).toBe(false);
  });

  it('rejeita valor negativo, ciclo desconhecido e limite não inteiro', () => {
    const parsed = cadOrganizationSchema.safeParse({
      ...baseOrganization,
      monthly_fee: -1,
      billing_cycle: 'quarterly',
      max_users: 2.5,
    });

    expect(parsed.success).toBe(false);
  });

  it('rejeita dia de vencimento fora do intervalo permitido', () => {
    const parsed = cadOrganizationSchema.safeParse({
      ...baseOrganization,
      due_day: 32,
    });

    expect(parsed.success).toBe(false);
  });

  it('aceita isenção/parceria com valor zero e limite positivo', () => {
    const parsed = cadOrganizationSchema.safeParse({
      ...baseOrganization,
      plan_name: 'Parceria institucional',
      monthly_fee: 0,
      billing_cycle: 'exempt',
      max_users: 25,
    });

    expect(parsed.success).toBe(true);
    if (!parsed.success) throw parsed.error;
    expect(parsed.data.billing_cycle).toBe('exempt');
    expect(parsed.data.max_users).toBe(25);
  });
});

describe('cadOrganizationUpdateSchema — edição comercial', () => {
  it('valida a atualização do plano, valor, vencimento e notas', () => {
    const parsed = cadOrganizationUpdateSchema.safeParse({
      id: '8c4a87dd-46f9-48ef-b915-a0e8f96390a2',
      name: 'Secretaria Municipal de Assistência Social',
      acronym: 'SMAS',
      city: 'Terra Santa',
      state: 'pa',
      organization_type: 'public',
      plan_id: null,
      plan_name: 'Básico 20 usuários',
      monthly_fee: 850,
      billing_cycle: 'monthly',
      due_day: 10,
      max_users: 20,
      contract_notes: 'Revisão anual do contrato.',
    });

    expect(parsed.success).toBe(true);
    if (!parsed.success) throw parsed.error;
    expect(parsed.data.state).toBe('PA');
    expect(parsed.data.organization_type).toBe('public');
    expect(parsed.data.max_users).toBe(20);
    expect(parsed.data.contract_notes).toBe('Revisão anual do contrato.');
  });

  it('rejeita limite zero e vencimento inválido durante a edição', () => {
    const parsed = cadOrganizationUpdateSchema.safeParse({
      id: '8c4a87dd-46f9-48ef-b915-a0e8f96390a2',
      name: 'Secretaria Municipal',
      acronym: null,
      city: null,
      state: null,
      organization_type: 'public',
      plan_id: null,
      plan_name: 'Básico',
      monthly_fee: 100,
      billing_cycle: 'monthly',
      due_day: 0,
      max_users: 0,
      contract_notes: null,
    });

    expect(parsed.success).toBe(false);
  });
});


describe('cadOrganizationPlanCreateSchema — catálogo global', () => {
  const basePlan = {
    organization_type: 'public',
    name: 'Público Profissional',
    monthly_fee: '1290.00',
    billing_cycle: 'monthly',
    due_day: '10',
    max_users: '25',
    description: 'Equipe municipal com recursos ampliados.',
  };

  it('converte preços e licenças e cria plano ativo por padrão', () => {
    const parsed = cadOrganizationPlanCreateSchema.safeParse(basePlan);
    expect(parsed.success).toBe(true);
    if (!parsed.success) throw parsed.error;
    expect(parsed.data.monthly_fee).toBe(1290);
    expect(parsed.data.max_users).toBe(25);
    expect(parsed.data.is_active).toBe(true);
  });

  it('aceita planos privados e cobrança anual', () => {
    const parsed = cadOrganizationPlanCreateSchema.safeParse({
      ...basePlan,
      organization_type: 'private',
      name: 'Privado Business',
      billing_cycle: 'annual',
      monthly_fee: 12000,
    });
    expect(parsed.success).toBe(true);
    if (!parsed.success) throw parsed.error;
    expect(parsed.data.organization_type).toBe('private');
    expect(parsed.data.billing_cycle).toBe('annual');
  });

  it('rejeita segmento, ciclo, preço ou limite inválido', () => {
    const parsed = cadOrganizationPlanCreateSchema.safeParse({
      ...basePlan,
      organization_type: 'other',
      billing_cycle: 'quarterly',
      monthly_fee: -1,
      max_users: 0,
    });
    expect(parsed.success).toBe(false);
  });

  it('valida a edição completa e o identificador do plano', () => {
    const parsed = cadOrganizationPlanUpdateSchema.safeParse({
      id: '8c4a87dd-46f9-48ef-b915-a0e8f96390a2',
      ...basePlan,
      monthly_fee: 1500,
      is_active: false,
    });
    expect(parsed.success).toBe(true);
    if (!parsed.success) throw parsed.error;
    expect(parsed.data.is_active).toBe(false);
    expect(parsed.data.monthly_fee).toBe(1500);
  });
});
