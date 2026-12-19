import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const { auth } = vi.hoisted(() => ({
  auth: {
    onAuthStateChange: vi.fn(),
    getSession: vi.fn(),
    verifyOtp: vi.fn(),
    updateUser: vi.fn(),
    signOut: vi.fn(),
  },
}));

vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth } }));

import { ResetPassword } from '@/routes/reset-password';
import {
  getPasswordRecoveryIntent,
  validateNewPassword,
} from '@/cad/features/auth/passwordRecovery';

describe('recuperação de senha', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.history.replaceState({}, '', '/reset-password?flow=recovery');
    auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
    auth.getSession.mockResolvedValue({ data: { session: { access_token: 'recovery-token' } }, error: null });
    auth.verifyOtp.mockResolvedValue({ data: { session: { access_token: 'verified-token' } }, error: null });
    auth.updateUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
    auth.signOut.mockResolvedValue({ error: null });
  });

  it('exibe retorno explícito para a tela de login', async () => {
    render(<ResetPassword />);
    expect(await screen.findByRole('link', { name: /voltar para o login/i })).toHaveAttribute('href', '/login');
  });

  it('reconhece callback PKCE na query string', () => {
    expect(getPasswordRecoveryIntent('?code=abc', '').flow).toBe('recovery');
  });

  it('reconhece o marcador persistente quando o código PKCE já foi removido pelo Auth', () => {
    expect(getPasswordRecoveryIntent('?flow=recovery', '').flow).toBe('recovery');
  });

  it('reconhece token_hash e tipo recovery', () => {
    expect(getPasswordRecoveryIntent('?token_hash=abc&type=recovery', '').flow).toBe('recovery');
  });

  it('reconhece fluxo recovery no fragmento', () => {
    expect(getPasswordRecoveryIntent('', '#access_token=abc&type=recovery').flow).toBe('recovery');
  });

  it('valida tamanho e confirmação da senha', () => {
    expect(validateNewPassword('curta', 'curta')).toContain('12 caracteres');
    expect(validateNewPassword('senha-super-segura', 'outra-senha-segura')).toContain('confirmação');
    expect(validateNewPassword('senha-nova-segura-2026', 'senha-nova-segura-2026')).toBeNull();
  });

  it('libera o formulário no retorno PKCE e salva a senha', async () => {
    render(<ResetPassword />);
    fireEvent.change(await screen.findByLabelText('Nova senha'), { target: { value: 'senha-nova-segura-2026' } });
    fireEvent.change(screen.getByLabelText('Confirmar nova senha'), { target: { value: 'senha-nova-segura-2026' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar nova senha' }));

    await waitFor(() => expect(auth.updateUser).toHaveBeenCalledWith({ password: 'senha-nova-segura-2026' }));
    expect(await screen.findByText(/senha alterada com sucesso/i)).toBeTruthy();
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
  });

  it('não libera alteração com sessão comum sem link de recuperação', async () => {
    window.history.replaceState({}, '', '/reset-password');
    render(<ResetPassword />);
    expect(await screen.findByRole('alert')).toHaveTextContent(/não foi possível validar/i);
    expect(screen.queryByLabelText('Nova senha')).toBeNull();
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it('valida token_hash via verifyOtp antes de liberar a troca', async () => {
    window.history.replaceState({}, '', '/reset-password?token_hash=hash123&type=recovery');
    auth.getSession.mockResolvedValue({ data: { session: null }, error: null });
    render(<ResetPassword />);
    await waitFor(() => expect(auth.verifyOtp).toHaveBeenCalledWith({ token_hash: 'hash123', type: 'recovery' }));
    expect(await screen.findByLabelText('Nova senha')).toBeTruthy();
  });

  it('informa quando o link expirou ou foi invalidado', async () => {
    window.history.replaceState({}, '', '/reset-password?error=access_denied&error_code=otp_expired');
    render(<ResetPassword />);
    expect(await screen.findByRole('alert')).toHaveTextContent(/expirou/i);
  });

  it('mostra erro do Supabase e preserva a senha digitada', async () => {
    auth.updateUser.mockResolvedValue({
      data: { user: null },
      error: { message: 'Password should be different from the old password' },
    });
    render(<ResetPassword />);
    const input = await screen.findByLabelText('Nova senha');
    fireEvent.change(input, { target: { value: 'senha-nova-segura-2026' } });
    fireEvent.change(screen.getByLabelText('Confirmar nova senha'), { target: { value: 'senha-nova-segura-2026' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar nova senha' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/diferente da senha atual/i);
    expect(input).toHaveValue('senha-nova-segura-2026');
  });
});
