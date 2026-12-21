import { describe, expect, it } from 'vitest';
import { cadLocalFormDraftStorageKey } from './cad-form-draft-local';

describe('chave do cache local de rascunhos', () => {
  it('isola os rascunhos por organização, usuário, tipo e identificador de formulário', () => {
    const first = cadLocalFormDraftStorageKey('org-a', 'user-a', 'case-create', 'case-create:inclusao:manual');
    const otherUser = cadLocalFormDraftStorageKey('org-a', 'user-b', 'case-create', 'case-create:inclusao:manual');
    const otherOrg = cadLocalFormDraftStorageKey('org-b', 'user-a', 'case-create', 'case-create:inclusao:manual');
    const otherType = cadLocalFormDraftStorageKey('org-a', 'user-a', 'citizen-create', 'citizen-create');

    expect(first).toBe('cad_draft_org-a_user-a_case-create_case-create%3Ainclusao%3Amanual');
    expect(new Set([first, otherUser, otherOrg, otherType]).size).toBe(4);
  });
});
