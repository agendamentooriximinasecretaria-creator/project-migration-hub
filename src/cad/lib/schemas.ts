import { z } from 'zod';

export const caseFormSchema = z.object({
  case_type: z.enum(['inclusao', 'atualizacao']),
  reference_year_id: z.string().optional(),
  full_name: z.string().trim().min(3, 'Informe o nome completo.'),
  cpf: z
    .string()
    .optional()
    .refine((v) => !v || v.replace(/\D/g, '').length === 11, 'O CPF deve ter 11 dígitos.'),
  nis: z
    .string()
    .optional()
    .refine((v) => !v || v.replace(/\D/g, '').length === 11, 'O NIS deve ter 11 dígitos.'),
  birth_date: z.string().optional(),
  mobile: z.string().optional(),
  phone: z.string().optional(),
  street_type: z.string().optional(),
  street: z.string().optional(),
  number: z.string().optional(),
  complement: z.string().optional(),
  neighborhood: z.string().optional(),
  appointment_date: z.string().optional(),
  appointment_time: z.string().optional(),
  situation: z.string().optional(),
  visit_status: z.enum(['agendado', 'realizado', 'reagendado', 'pendente', 'nao_realizado', 'cancelado']),
  observation: z.string().optional(),
  result: z.string().optional(),
  result_detail: z.string().optional(),
  assigned_to: z.string().optional(),
  reception_id: z.string().optional(),
});

export const citizenFormSchema = z.object({
  full_name: z.string().trim().min(3, 'Informe o nome completo.'),
  cpf: z
    .string()
    .optional()
    .refine((v) => !v || v.replace(/\D/g, '').length === 11, 'O CPF deve ter 11 dígitos.'),
  nis: z
    .string()
    .optional()
    .refine((v) => !v || v.replace(/\D/g, '').length === 11, 'O NIS deve ter 11 dígitos.'),
  birth_date: z.string().optional(),
  phone: z.string().optional(),
  mobile: z.string().optional(),
  notes: z.string().optional(),
  street_type: z.string().optional(),
  street: z.string().optional(),
  number: z.string().optional(),
  complement: z.string().optional(),
  neighborhood: z.string().optional(),
  social_benefits: z.array(z.string()).optional(),
  cadunico_last_updated_at: z.string().optional(),
});

export const userFormSchema = z.object({
  full_name: z.string().trim().min(3, 'Informe o nome.'),
  email: z.string().trim().email('Informe um e-mail válido.'),
  role: z.enum(['admin', 'coordenador', 'recepcao', 'entrevistador', 'consulta', 'auditor']),
  password: z.string()
    .min(12, 'A senha deve ter ao menos 12 caracteres.')
    .max(128, 'A senha deve ter no máximo 128 caracteres.'),
  phone: z.string().optional(),
});

export type CaseFormInput = z.infer<typeof caseFormSchema>;
export type CitizenFormInput = z.infer<typeof citizenFormSchema>;
export type UserFormInput = z.infer<typeof userFormSchema>;
