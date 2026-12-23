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

function verifiedFactors() {
  return {
    data: {
      all: [{ id: 'factor-1', factor_type: 'totp', status: 'verified' }],
      totp: [{ id: 'factor-1', status: 'verified' }],
      phone: [],
    },
    error: null,
  };
}

describe('TOTP obrigatório no Painel Master', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mfa.getAuthenticatorAssuranceLevel.mockResolvedValue({
      data: { currentLevel: 'aal1', nextLevel: 'aal1' }, error: null,
    });
    mfa.listFactors.mockResolvedValue({ data: { all: [], totp: [], phone: [] }, error: null });
    mfa.enroll.mockResolvedValue({
      data: { id: 'factor-1', totp: { qr_code: '<svg></svg>', secret: 'ABC123' } }, error: null,
    });
    mfa.challengeAndVerify.mockResolvedValue({ data: {}, error: null });
    mfa.unenroll.mockResolvedValue({ data: {}, error: null });
    auth.getSession.mockResolvedValue({
      data: { session: { access_token: 'token-aal2' } }, error: null,
    });
  });

  it('bloqueia o painel quando não há TOTP verificado e não oferece opção de pular', async () => {
    render(<MasterMfaGate><div>Conteúdo protegido</div></MasterMfaGate>);

    expect(await screen.findByRole('heading', { name: /configuração obrigatória do autenticador/i })).toBeTruthy();
    expect(screen.queryByText('Conteúdo protegido')).toBeNull();
    expect(screen.getByRole('button', { name: /configurar totp obrigatório/i })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /agora não/i })).toBeNull();
    expect(mfa.enroll).not.toHaveBeenCalled();
  });

  it('mantém o painel bloqueado durante o cadastro e só libera depois de TOTP verificado em AAL2', async () => {
    render(<MasterMfaGate><div>Conteúdo protegido</div></MasterMfaGate>);

    fireEvent.click(await screen.findByRole('button', { name: /configurar totp obrigatório/i }));
    expect(await screen.findByAltText(/qr code/i)).toBeTruthy();
    expect(screen.queryByText('Conteúdo protegido')).toBeNull();

    fireEvent.change(screen.getByLabelText(/código do autenticador/i), {
      target: { value: '123456' },
    });
    mfa.getAuthenticatorAssuranceLevel.mockResolvedValue({
      data: { currentLevel: 'aal2', nextLevel: 'aal2' }, error: null,
    });
    mfa.listFactors.mockResolvedValue(verifiedFactors());
    fireEvent.click(screen.getByRole('button', { name: /confirmar e liberar painel master/i }));

    expect(await screen.findByText('Conteúdo protegido')).toBeTruthy();
    expect(mfa.enroll).toHaveBeenCalledWith({ factorType: 'totp', friendlyName: 'CADvisita Master' });
    expect(mfa.challengeAndVerify).toHaveBeenCalledWith({ factorId: 'factor-1', code: '123456' });
    expect(mfa.getAuthenticatorAssuranceLevel).toHaveBeenLastCalledWith('token-aal2');
  });

  it('exige código em toda nova sessão AAL1 mesmo com TOTP já verificado', async () => {
    mfa.listFactors.mockResolvedValue(verifiedFactors());

    render(<MasterMfaGate><div>Conteúdo protegido</div></MasterMfaGate>);
    expect(await screen.findByRole('button', { name: /verificar e continuar/i })).toBeTruthy();
    expect(screen.queryByText('Conteúdo protegido')).toBeNull();

    fireEvent.change(screen.getByLabelText(/código do autenticador/i), {
      target: { value: '654321' },
    });
    mfa.getAuthenticatorAssuranceLevel.mockResolvedValue({
      data: { currentLevel: 'aal2', nextLevel: 'aal2' }, error: null,
    });
    fireEvent.click(screen.getByRole('button', { name: /verificar e continuar/i }));

    expect(await screen.findByText('Conteúdo protegido')).toBeTruthy();
    expect(mfa.challengeAndVerify).toHaveBeenCalledWith({ factorId: 'factor-1', code: '654321' });
  });

  it('libera diretamente quando TOTP já está verificado e a sessão atual está em AAL2', async () => {
    mfa.getAuthenticatorAssuranceLevel.mockResolvedValue({
      data: { currentLevel: 'aal2', nextLevel: 'aal2' }, error: null,
    });
    mfa.listFactors.mockResolvedValue(verifiedFactors());

    render(<MasterMfaGate><div>Conteúdo protegido</div></MasterMfaGate>);
    expect(await screen.findByText('Conteúdo protegido')).toBeTruthy();
  });

  it('só descarta fator pendente quando o usuário decide reiniciar o cadastro', async () => {
    mfa.listFactors.mockResolvedValue({
      data: {
        all: [{ id: 'pending-factor', factor_type: 'totp', status: 'unverified' }],
        totp: [],
        phone: [],
      },
      error: null,
    });

    render(<MasterMfaGate><div>Conteúdo protegido</div></MasterMfaGate>);
    expect(await screen.findByRole('button', { name: /reiniciar cadastro totp/i })).toBeTruthy();
    expect(screen.queryByText('Conteúdo protegido')).toBeNull();
    expect(mfa.unenroll).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /reiniciar cadastro totp/i }));
    expect(await screen.findByAltText(/qr code/i)).toBeTruthy();
    expect(mfa.unenroll).toHaveBeenCalledWith({ factorId: 'pending-factor' });
  });

  it('não aceita AAL2 sem um TOTP verificado', async () => {
    mfa.getAuthenticatorAssuranceLevel.mockResolvedValue({
      data: { currentLevel: 'aal2', nextLevel: 'aal2' }, error: null,
    });

    render(<MasterMfaGate><div>Conteúdo protegido</div></MasterMfaGate>);
    expect(await screen.findByRole('heading', { name: /configuração obrigatória do autenticador/i })).toBeTruthy();
    expect(screen.queryByText('Conteúdo protegido')).toBeNull();
  });
});
