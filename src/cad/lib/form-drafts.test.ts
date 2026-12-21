import { describe, expect, it } from 'vitest';
import {
  caseCreateDraftKey,
  caseFormDraftPayloadSchema,
  hasMeaningfulCaseDraft,
  hasMeaningfulCitizenDraft,
  parseCadFormDraftPayload,
} from './form-drafts';

describe('rascunhos de formulários', () => {
  it('separa rascunhos de novo atendimento por tipo e cidadão de origem', () => {
    expect(caseCreateDraftKey('inclusao', null)).toBe('case-create:inclusao:manual');
    expect(caseCreateDraftKey('atualizacao', '11111111-1111-4111-8111-111111111111'))
      .toBe('case-create:atualizacao:11111111-1111-4111-8111-111111111111');
  });

  it('não considera os valores padrão vazios como trabalho preenchido', () => {
    expect(hasMeaningfulCaseDraft({
      case_type: 'inclusao',
      visit_status: 'agendado',
      appointment_date: '2026-12-21',
    }, '2026-12-21')).toBe(false);
  });

  it('detecta conteúdo parcial sem exigir que o formulário esteja válido', () => {
    expect(hasMeaningfulCaseDraft({
      case_type: 'inclusao',
      full_name: 'Maria',
      cpf: '123',
      appointment_date: '2026-12-21',
    }, '2026-12-21')).toBe(true);
  });

  it('não salva um formulário de cidadão totalmente vazio', () => {
    expect(hasMeaningfulCitizenDraft({ full_name: '', cpf: '', social_benefits: [] })).toBe(false);
  });

  it('detecta seleção de benefício social mesmo sem outros campos', () => {
    expect(hasMeaningfulCitizenDraft({ social_benefits: ['BOLSA_FAMILIA'] })).toBe(true);
  });

  it('remove propriedades que não pertencem ao rascunho, inclusive senhas e assinatura', () => {
    const payload = {
      values: { full_name: 'Maria', password: 'nao-deve-ser-salva', signature_base64: 'x' },
      linkedCitizenId: null,
    };
    const parsed = parseCadFormDraftPayload('case-create', payload);
    expect(parsed).not.toBeNull();
    expect(JSON.stringify(parsed)).not.toContain('nao-deve-ser-salva');
    expect(JSON.stringify(parsed)).not.toContain('signature_base64');
  });

  it('rejeita campos de texto acima do limite de segurança', () => {
    const parsed = parseCadFormDraftPayload('citizen-create', {
      values: { full_name: 'M'.repeat(161) },
    });
    expect(parsed).toBeNull();
  });

  it('usa uma chave manual segura quando o identificador do cidadão é inválido', () => {
    expect(caseCreateDraftKey('inclusao', 'nao-e-uuid')).toBe('case-create:inclusao:manual');
  });

  it('recusa identificador inválido de cidadão associado', () => {
    const parsed = caseFormDraftPayloadSchema.safeParse({
      values: { full_name: 'Maria' },
      linkedCitizenId: 'not-a-uuid',
    });
    expect(parsed.success).toBe(false);
  });
});
