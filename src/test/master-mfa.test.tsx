import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const { mfa, auth } = vi.hoisted(() => {
  const mfa = {
    getAuthenticatorAssuranceLevel: vi.fn(),
    listFactors: vi.fn(),
    enroll: vi.fn(),
    challengeAndVerify: vi.fn(),
    unenroll: vi.fn(),
  };
  const auth = { mfa, getSession: vi.fn() };
  return { mfa, auth };
});

vi.mock('@/cad/lib/supabase', () => ({ supabase: { auth } }));

import { MasterMfaGate } from '@/cad/features/auth/MasterMfaGate';

describe('proteção MFA do Painel Master', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mfa.getAuthenticatorAssuranceLevel.mockResolvedValue({
      data: { currentLevel: 'aal1', nextLevel: 'aal2' }, error: null,
    });
    mfa.listFactors.mockResolvedValue({ data: { all: [], totp: [], phone: [] }, error: null });
    mfa.enroll.mockResolvedValue({
      data: { id: 'factor-1', totp: { qr_code: '<svg></svg>', secret: 'ABC123' } }, error: null,
    });
    mfa.challengeAndVerify.mockResolvedValue({ data: {}, error: null });
    auth.getSession.mockResolvedValue({ data: { session: { access_token: 'token-aal2' } }, error: null });
  });

  it('obriga o primeiro acesso Master a cadastrar e confirmar um TOTP', async () => {
    render(<MasterMfaGate><div>Conteúdo protegido</div></MasterMfaGate>);
    expect(await screen.findByRole('button', { name: /configurar segundo fator/i })).toBeTruthy();
    expect(screen.queryByText('Conteúdo protegido')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /configurar segundo fator/i }));
    expect(await screen.findByLabelText(/código do autenticador/i)).toBeTruthy();
    expect(screen.getByAltText(/qr code/i)).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/código do autenticador/i), { target: { value: '123456' } });
    mfa.getAuthenticatorAssuranceLevel.mockResolvedValue({
      data: { currentLevel: 'aal2', nextLevel: 'aal2' }, error: null,
    });
    fireEvent.click(screen.getByRole('button', { name: /confirmar e liberar o master/i }));

    await waitFor(() => expect(screen.getByText('Conteúdo protegido')).toBeTruthy());
    expect(mfa.enroll).toHaveBeenCalledWith({ factorType: 'totp', friendlyName: 'CADvisita Master' });
    expect(mfa.challengeAndVerify).toHaveBeenCalledWith({ factorId: 'factor-1', code: '123456' });
  });

  it('exige o código do autenticador nas sessões Master seguintes', async () => {
    mfa.listFactors.mockResolvedValue({
      data: {
        all: [{ id: 'factor-1', status: 'verified' }],
        totp: [{ id: 'factor-1', status: 'verified' }],
        phone: [],
      },
      error: null,
    });
    render(<MasterMfaGate><div>Conteúdo protegido</div></MasterMfaGate>);
    expect(await screen.findByRole('button', { name: /verificar e continuar/i })).toBeTruthy();
    expect(screen.queryByText('Conteúdo protegido')).toBeNull();
  });

  it('libera somente uma sessão já confirmada em AAL2', async () => {
    mfa.getAuthenticatorAssuranceLevel.mockResolvedValue({
      data: { currentLevel: 'aal2', nextLevel: 'aal2' }, error: null,
    });
    render(<MasterMfaGate><div>Conteúdo protegido</div></MasterMfaGate>);
    expect(await screen.findByText('Conteúdo protegido')).toBeTruthy();
    expect(mfa.listFactors).not.toHaveBeenCalled();
  });
});
