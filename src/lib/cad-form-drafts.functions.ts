import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import {
  cadFormDraftClient,
  cadFormDraftTypeSchema,
  parseCadFormDraftPayload,
} from '@/cad/lib/form-drafts';

const draftKeySchema = z.string().trim().min(1).max(120).regex(/^[a-z0-9:-]+$/);

const draftLocatorSchema = z.object({
  formType: cadFormDraftTypeSchema,
  draftKey: draftKeySchema,
});

const saveDraftSchema = draftLocatorSchema.extend({
  payload: z.unknown(),
  expectedRevision: z.string().uuid().nullable(),
});

const deleteDraftSchema = draftLocatorSchema.extend({
  expectedRevision: z.string().uuid().nullable(),
});

function chaveCompativel(formType: z.infer<typeof cadFormDraftTypeSchema>, draftKey: string): boolean {
  if (formType === 'citizen-create') return draftKey === 'citizen-create';
  return /^case-create:(inclusao|atualizacao):(manual|[0-9a-f-]{36})$/.test(draftKey);
}

async function obterOrganizacao(client: Parameters<typeof cadFormDraftClient>[0]): Promise<string> {
  const { data, error } = await client.rpc('fn_current_org');
  if (error || !data) {
    throw new Error('Não foi possível identificar a organização autenticada para salvar o rascunho.');
  }
  return data;
}

export const loadCadFormDraft = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .inputValidator(draftLocatorSchema)
  .handler(async ({ data, context }) => {
    if (!chaveCompativel(data.formType, data.draftKey)) {
      throw new Error('Identificador de rascunho inválido.');
    }

    const organizationId = await obterOrganizacao(context.supabase);
    const drafts = cadFormDraftClient(context.supabase);
    const { data: draft, error } = await drafts
      .from('form_drafts')
      .select('id, payload, updated_at, expires_at, revision')
      .eq('organization_id', organizationId)
      .eq('user_id', context.userId)
      .eq('form_type', data.formType)
      .eq('draft_key', data.draftKey)
      .maybeSingle();

    if (error) throw new Error('Não foi possível consultar o rascunho salvo.');
    if (!draft) return null;

    if (new Date(draft.expires_at).getTime() <= Date.now()) {
      await drafts.from('form_drafts').delete().eq('id', draft.id).eq('revision', draft.revision);
      return null;
    }

    const payload = parseCadFormDraftPayload(data.formType, draft.payload);
    if (!payload) {
      await drafts.from('form_drafts').delete().eq('id', draft.id).eq('revision', draft.revision);
      return null;
    }

    return { payload, updatedAt: draft.updated_at, revision: draft.revision };
  });

export const saveCadFormDraft = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(saveDraftSchema)
  .handler(async ({ data, context }) => {
    if (!chaveCompativel(data.formType, data.draftKey)) {
      throw new Error('Identificador de rascunho inválido.');
    }

    const payload = parseCadFormDraftPayload(data.formType, data.payload);
    if (!payload) throw new Error('Os dados do rascunho não passaram pela validação de segurança.');

    if (new TextEncoder().encode(JSON.stringify(payload)).length > 120 * 1024) {
      throw new Error('O rascunho excedeu o limite seguro de tamanho.');
    }

    const organizationId = await obterOrganizacao(context.supabase);
    const drafts = cadFormDraftClient(context.supabase);
    const now = new Date();
    const updatedAt = now.toISOString();
    const expiresAt = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000).toISOString();

    if (data.expectedRevision === null) {
      const { data: inserted, error } = await drafts
        .from('form_drafts')
        .insert({
          organization_id: organizationId,
          user_id: context.userId,
          form_type: data.formType,
          draft_key: data.draftKey,
          payload: payload as NonNullable<import('@/integrations/supabase/types').Json>,
          updated_at: updatedAt,
          expires_at: expiresAt,
        })
        .select('updated_at, revision')
        .single();

      if (error?.code === '23505') {
        throw new Error('RASCUNHO_CONFLICT: este formulário foi alterado em outra aba. Recarregue a tela para carregar a versão mais recente.');
      }
      if (error || !inserted) throw new Error('Não foi possível confirmar o salvamento automático.');
      return { updatedAt: inserted.updated_at, revision: inserted.revision };
    }

    const nextRevision = crypto.randomUUID();
    const { data: updated, error } = await drafts
      .from('form_drafts')
      .update({
        payload: payload as NonNullable<import('@/integrations/supabase/types').Json>,
        updated_at: updatedAt,
        expires_at: expiresAt,
        revision: nextRevision,
      })
      .eq('organization_id', organizationId)
      .eq('user_id', context.userId)
      .eq('form_type', data.formType)
      .eq('draft_key', data.draftKey)
      .eq('revision', data.expectedRevision)
      .select('updated_at, revision')
      .maybeSingle();

    if (error) throw new Error('Não foi possível confirmar o salvamento automático.');
    if (!updated) {
      throw new Error('RASCUNHO_CONFLICT: este formulário foi alterado em outra aba. Recarregue a tela para carregar a versão mais recente.');
    }

    return { updatedAt: updated.updated_at, revision: updated.revision };
  });

export const deleteCadFormDraft = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(deleteDraftSchema)
  .handler(async ({ data, context }) => {
    if (!chaveCompativel(data.formType, data.draftKey)) {
      throw new Error('Identificador de rascunho inválido.');
    }

    if (!data.expectedRevision) return { deleted: true };

    const organizationId = await obterOrganizacao(context.supabase);
    const drafts = cadFormDraftClient(context.supabase);
    const { data: deleted, error } = await drafts
      .from('form_drafts')
      .delete()
      .eq('organization_id', organizationId)
      .eq('user_id', context.userId)
      .eq('form_type', data.formType)
      .eq('draft_key', data.draftKey)
      .eq('revision', data.expectedRevision)
      .select('id')
      .maybeSingle();

    if (error) throw new Error('Não foi possível remover o rascunho após a gravação definitiva.');

    if (!deleted) {
      const { data: stillExists, error: lookupError } = await drafts
        .from('form_drafts')
        .select('id')
        .eq('organization_id', organizationId)
        .eq('user_id', context.userId)
        .eq('form_type', data.formType)
        .eq('draft_key', data.draftKey)
        .maybeSingle();
      if (lookupError) throw new Error('Não foi possível confirmar a remoção do rascunho.');
      return { deleted: !stillExists };
    }

    return { deleted: true };
  });
