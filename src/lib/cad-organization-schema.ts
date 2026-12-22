import { z } from 'zod';
import { isSafeOrganizationLogoUrl } from '@/cad/lib/organization-logo';

const logoUrlSchema = z.string().trim().url('Informe uma URL válida (https://...)')
  .refine(isSafeOrganizationLogoUrl, 'Use uma URL HTTPS ou uma imagem raster Data URL válida de até 150 KB.');

const cadCommercialFields = {
  organization_type: z.enum(['public', 'private']),
  plan_id: z.uuid().nullable(),
  plan_name: z.string().trim().min(2).max(60),
  monthly_fee: z.coerce.number().finite().min(0).max(99_999_999.99),
  billing_cycle: z.enum(['monthly', 'annual', 'exempt']),
  due_day: z.coerce.number().int().min(1).max(31),
  max_users: z.coerce.number().int().min(1).max(1_000_000),
  contract_notes: z.string().trim().max(4000).nullable(),
};

export const cadOrganizationSchema = z.object({
  name: z.string().trim().min(3).max(160),
  slug: z.string().trim().min(3).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  acronym: z.string().trim().max(24).optional(),
  city: z.string().trim().max(120).optional(),
  state: z.string().trim().length(2).transform((value) => value.toUpperCase()),
  organization_type: z.enum(['public', 'private']).default('public'),
  plan_id: z.uuid().nullable().optional().default(null),
  plan_name: z.string().trim().min(2).max(60).default('Padrão'),
  monthly_fee: z.coerce.number().finite().min(0).max(99_999_999.99).default(0),
  billing_cycle: z.enum(['monthly', 'annual', 'exempt']).default('monthly'),
  due_day: z.coerce.number().int().min(1).max(31).default(10),
  max_users: z.coerce.number().int().min(1).max(1_000_000).default(10),
  contract_notes: z.string().trim().max(4000).nullable().optional(),
  logo_url: logoUrlSchema.nullable().optional(),
  prefeitura_cnpj: z.string().trim().max(24).optional().transform((value) => {
    const digits = (value ?? '').replace(/\D/g, '');
    return digits || null;
  }).refine((value) => value === null || value.length === 14, 'Informe um CNPJ válido com 14 dígitos.'),
  seed_default_neighborhoods: z.boolean().optional(),
  idempotency_key: z.uuid(),
  admin_full_name: z.string().trim().min(3).max(160),
  admin_email: z.email().trim().toLowerCase(),
  admin_password: z.string().min(12).max(128),
});

export type CadOrganizationInput = z.infer<typeof cadOrganizationSchema>;

export const cadOrganizationStatusSchema = z.object({
  id: z.uuid(),
  status: z.enum(['active', 'suspended']),
});

export type CadOrganizationStatusInput = z.infer<typeof cadOrganizationStatusSchema>;

export const cadOrganizationUpdateSchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(3).max(160),
  acronym: z.string().trim().max(24).nullable(),
  city: z.string().trim().max(120).nullable(),
  state: z.string().trim().length(2).transform((value) => value.toUpperCase()).nullable(),
  logo_url: logoUrlSchema.nullable().optional(),
  ...cadCommercialFields,
});

export type CadOrganizationUpdateInput = z.infer<typeof cadOrganizationUpdateSchema>;

export const cadOrganizationAdminSchema = z.object({
  organization_id: z.uuid(),
  admin_full_name: z.string().trim().min(3).max(160),
  admin_email: z.email().trim().toLowerCase(),
  admin_password: z.string().min(12).max(128),
});

export type CadOrganizationAdminInput = z.infer<typeof cadOrganizationAdminSchema>;

export const cadOrganizationAdminsListSchema = z.object({
  organization_id: z.uuid(),
});
export type CadOrganizationAdminsListInput = z.infer<typeof cadOrganizationAdminsListSchema>;

export const cadOrganizationAdminUpdateSchema = z.object({
  organization_id: z.uuid(),
  admin_id: z.uuid(),
  full_name: z.string().trim().min(3, 'O nome deve ter no mínimo 3 caracteres').max(160).optional(),
  email: z.string().trim().email('E-mail inválido').toLowerCase().optional(),
  phone: z.string().trim().max(30).nullable().optional(),
  active: z.boolean().optional(),
  new_password: z.string().trim()
    .min(12, 'A nova senha deve ter no mínimo 12 caracteres')
    .max(128, 'A nova senha deve ter no máximo 128 caracteres')
    .optional(),
}).refine(
  (value) =>
    value.active !== undefined ||
    value.new_password !== undefined ||
    value.full_name !== undefined ||
    value.email !== undefined ||
    value.phone !== undefined,
  {
    message: 'Informe ao menos um campo para atualização (nome, e-mail, telefone, status ou nova senha).',
  },
);
export type CadOrganizationAdminUpdateInput = z.infer<typeof cadOrganizationAdminUpdateSchema>;


const cadOrganizationPlanFields = {
  organization_type: z.enum(['public', 'private']),
  name: z.string().trim().min(2).max(60),
  monthly_fee: z.coerce.number().finite().min(0).max(99_999_999.99),
  billing_cycle: z.enum(['monthly', 'annual', 'exempt']),
  due_day: z.coerce.number().int().min(1).max(31),
  max_users: z.coerce.number().int().min(1).max(1_000_000),
  description: z.string().trim().max(1200).nullable().optional(),
  is_active: z.boolean().default(true),
};

export const cadOrganizationPlanCreateSchema = z.object(cadOrganizationPlanFields);
export type CadOrganizationPlanCreateInput = z.infer<typeof cadOrganizationPlanCreateSchema>;

export const cadOrganizationPlanUpdateSchema = z.object({
  id: z.uuid(),
  ...cadOrganizationPlanFields,
});
export type CadOrganizationPlanUpdateInput = z.infer<typeof cadOrganizationPlanUpdateSchema>;

export const cadMasterPixSettingsSchema = z.object({
  recipient_name: z.string().trim().max(160).nullable(),
  recipient_document: z.string().trim().max(24).nullable(),
  pix_key: z.string().trim().max(160).nullable(),
  bank_name: z.string().trim().max(100).nullable(),
  bank_branch: z.string().trim().max(32).nullable(),
  bank_account: z.string().trim().max(32).nullable(),
  billing_contact: z.string().trim().max(160).nullable(),
});
export type CadMasterPixSettingsInput = z.infer<typeof cadMasterPixSettingsSchema>;

export const cadOrganizationModulesSchema=z.object({
 organization_id:z.uuid(),
 module_igd_pbf:z.boolean(),
 module_field_gps:z.boolean(),
 module_cecad_import:z.boolean(),
});
export const cadOrganizationOnboardingSchema=z.object({
 organization_id:z.uuid(),
 notes:z.string().trim().max(4000),
 complete:z.boolean().default(false),
});
