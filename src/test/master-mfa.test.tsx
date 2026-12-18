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

describe('proteção TOTP opcional do Painel Master', () => {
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

  it('permite entrar no Master sem cadastrar TOTP e oferece a opção de ativar', async () => {
    render(<MasterMfaGate><div>Conteúdo protegido</div></MasterMfaGate>);

    expect(await screen.findByText('Conteúdo protegido')).toBeTruthy();
    expect(screen.getByText(/proteção adicional da conta master \(opcional\)/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /agora não/i }));
    expect(screen.getByText('Conteúdo protegido')).toBeTruthy();
    expect(screen.queryByText(/proteção adicional da conta master/i)).toBeNull();
    expect(mfa.enroll).not.toHaveBeenCalled();
  });

  it('permite ativar TOTP voluntariamente sem bloquear o painel durante a configuração', async () => {
    render(<MasterMfaGate><div>Conteúdo protegido</div></MasterMfaGate>);

    fireEvent.click(await screen.findByRole('button', { name: /^ativar totp$/i }));
    expect(await screen.findByAltText(/qr code/i)).toBeTruthy();
    expect(screen.getByText('Conteúdo protegido')).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/código do autenticador/i), {
      target: { value: '123456' },
    });
    mfa.getAuthenticatorAssuranceLevel.mockResolvedValue({
      data: { currentLevel: 'aal2', nextLevel: 'aal2' }, error: null,
    });
    fireEvent.click(screen.getByRole('button', { name: /confirmar ativação/i }));

    await waitFor(() => expect(screen.getByText('Conteúdo protegido')).toBeTruthy());
    expect(mfa.enroll).toHaveBeenCalledWith({
      factorType: 'totp',
      friendlyName: 'CADvisita Master',
    });
    expect(mfa.challengeAndVerify).toHaveBeenCalledWith({
      factorId: 'factor-1',
      code: '123456',
    });
  });

  it('solicita o código somente quando o usuário já ativou um TOTP', async () => {
    mfa.listFactors.mockResolvedValue({
      data: {
        all: [{ id: 'factor-1', factor_type: 'totp', status: 'verified' }],
        totp: [{ id: 'factor-1', status: 'verified' }],
        phone: [],
      },
      error: null,
    });

    render(<MasterMfaGate><div>Conteúdo protegido</div></MasterMfaGate>);
    expect(await screen.findByRole('button', { name: /verificar e continuar/i })).toBeTruthy();
    expect(screen.queryByText('Conteúdo protegido')).toBeNull();
  });

  it('libera diretamente quando o TOTP ativo já foi validado em AAL2', async () => {
    mfa.getAuthenticatorAssuranceLevel.mockResolvedValue({
      data: { currentLevel: 'aal2', nextLevel: 'aal2' }, error: null,
    });
    mfa.listFactors.mockResolvedValue({
      data: {
        all: [{ id: 'factor-1', factor_type: 'totp', status: 'verified' }],
        totp: [{ id: 'factor-1', status: 'verified' }],
        phone: [],
      },
      error: null,
    });

    render(<MasterMfaGate><div>Conteúdo protegido</div></MasterMfaGate>);
    expect(await screen.findByText('Conteúdo protegido')).toBeTruthy();
    expect(screen.queryByText(/proteção adicional da conta master/i)).toBeNull();
  });

  it('só descarta uma inscrição pendente quando o usuário decide reiniciar o cadastro', async () => {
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
    expect(mfa.unenroll).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /reiniciar cadastro totp/i }));
    await waitFor(() => expect(mfa.enroll).toHaveBeenCalled());
    expect(mfa.unenroll).toHaveBeenCalledWith({ factorId: 'pending-factor' });
  });
});
