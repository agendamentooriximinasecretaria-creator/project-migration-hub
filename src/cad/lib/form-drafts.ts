import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import type { Database, Json } from '@/integrations/supabase/types';

export const cadFormDraftTypeSchema = z.enum(['case-create', 'citizen-create']);
export type CadFormDraftType = z.infer<typeof cadFormDraftTypeSchema>;

export type CadFormDraftRow = {
  id: string;
  organization_id: string;
  user_id: string;
  form_type: CadFormDraftType;
  draft_key: string;
  payload: NonNullable<Json>;
  revision: string;
  created_at: string;
  updated_at: string;
  expires_at: string;
};

export type CadFormDraftDatabase = Omit<Database, 'public'> & {
  public: Omit<Database['public'], 'Tables'> & {
    Tables: Database['public']['Tables'] & {
      form_drafts: {
        Row: CadFormDraftRow;
        Insert: {
          id?: string;
          organization_id: string;
          user_id: string;
          form_type: CadFormDraftType;
          draft_key: string;
          payload: NonNullable<Json>;
          revision?: string;
          created_at?: string;
          updated_at?: string;
          expires_at?: string;
        };
        Update: Partial<CadFormDraftRow>;
        Relationships: [];
      };
    };
  };
};

export function cadFormDraftClient(client: SupabaseClient<Database>): SupabaseClient<CadFormDraftDatabase> {
  return client as unknown as SupabaseClient<CadFormDraftDatabase>;
}

const textoRascunho = z.string().max(4000).optional();

export const caseFormDraftValuesSchema = z.object({
  case_type: z.enum(['inclusao', 'atualizacao']).optional(),
  reference_year_id: z.string().max(80).optional(),
  full_name: z.string().max(160).optional(),
  cpf: z.string().max(24).optional(),
  nis: z.string().max(24).optional(),
  birth_date: z.string().max(20).optional(),
  mobile: z.string().max(40).optional(),
  phone: z.string().max(40).optional(),
  street_type: z.string().max(40).optional(),
  street: z.string().max(240).optional(),
  number: z.string().max(40).optional(),
  complement: z.string().max(240).optional(),
  neighborhood: z.string().max(160).optional(),
  appointment_date: z.string().max(20).optional(),
  appointment_time: z.string().max(20).optional(),
  situation: z.string().max(80).optional(),
  visit_status: z.enum(['agendado', 'realizado', 'reagendado', 'pendente', 'nao_realizado', 'cancelado']).optional(),
  observation: textoRascunho,
  result: z.string().max(80).optional(),
  result_detail: textoRascunho,
  assigned_to: z.string().max(80).optional(),
  reception_id: z.string().max(80).optional(),
});

export const caseFormDraftPayloadSchema = z.object({
  values: caseFormDraftValuesSchema,
  linkedCitizenId: z.string().uuid().nullable(),
});

export const citizenFormDraftValuesSchema = z.object({
  full_name: z.string().max(160).optional(),
  cpf: z.string().max(24).optional(),
  nis: z.string().max(24).optional(),
  birth_date: z.string().max(20).optional(),
  phone: z.string().max(40).optional(),
  mobile: z.string().max(40).optional(),
  notes: textoRascunho,
  street_type: z.string().max(40).optional(),
  street: z.string().max(240).optional(),
  number: z.string().max(40).optional(),
  complement: z.string().max(240).optional(),
  neighborhood: z.string().max(160).optional(),
  social_benefits: z.array(z.string().max(80)).max(30).optional(),
  cadunico_last_updated_at: z.string().max(20).optional(),
});

export const citizenFormDraftPayloadSchema = z.object({
  values: citizenFormDraftValuesSchema,
});

export type CaseFormDraftPayload = z.infer<typeof caseFormDraftPayloadSchema>;
export type CitizenFormDraftPayload = z.infer<typeof citizenFormDraftPayloadSchema>;

export function parseCadFormDraftPayload(
  formType: CadFormDraftType,
  payload: unknown,
): CaseFormDraftPayload | CitizenFormDraftPayload | null {
  const parsed = formType === 'case-create'
    ? caseFormDraftPayloadSchema.safeParse(payload)
    : citizenFormDraftPayloadSchema.safeParse(payload);
  return parsed.success ? parsed.data : null;
}

export function caseCreateDraftKey(tipo: 'inclusao' | 'atualizacao', citizenId: string | null): string {
  const uuid = citizenId && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(citizenId)
    ? citizenId.toLowerCase()
    : 'manual';
  return 'case-create:' + tipo + ':' + uuid;
}

export function hasMeaningfulCaseDraft(
  values: Partial<z.infer<typeof caseFormDraftValuesSchema>>,
  defaultAppointmentDate: string,
  defaultCaseType: 'inclusao' | 'atualizacao' = 'inclusao',
): boolean {
  return Object.entries(values).some(([key, value]) => {
    if (key === 'case_type') return value !== undefined && value !== defaultCaseType;
    if (key === 'visit_status') return value !== undefined && value !== 'agendado';
    if (key === 'appointment_date') return value !== undefined && value !== defaultAppointmentDate;
    if (typeof value === 'string') return value.trim().length > 0;
    return value !== null && value !== undefined;
  });
}

export function hasMeaningfulCitizenDraft(
  values: Partial<z.infer<typeof citizenFormDraftValuesSchema>>,
): boolean {
  return Object.entries(values).some(([key, value]) => {
    if (key === 'social_benefits') return Array.isArray(value) && value.length > 0;
    return typeof value === 'string' && value.trim().length > 0;
  });
}
