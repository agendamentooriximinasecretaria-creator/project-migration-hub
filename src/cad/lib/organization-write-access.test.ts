import { describe, expect, it } from 'vitest';
import { applySuspendedOrganizationWriteGate } from './organization-write-access';

describe('bloqueio de escrita de organização suspensa', () => {
  it('nega escrita quando a organização está suspensa', () => expect(applySuspendedOrganizationWriteGate('suspended', true)).toBe(false));
  it('preserva escrita em organização ativa', () => expect(applySuspendedOrganizationWriteGate('active', true)).toBe(true));
  it('não concede escrita a quem não tem permissão de papel', () => expect(applySuspendedOrganizationWriteGate('active', false)).toBe(false));
  it('preserva comportamento quando o status ainda não foi carregado', () => expect(applySuspendedOrganizationWriteGate(null, true)).toBe(true));
});
