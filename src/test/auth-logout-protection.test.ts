import { describe, expect, it, vi } from 'vitest';
import {
  deveEncerrarSessaoPorTenantMismatch,
  encerrarSessaoLocal,
  executarLogoutComConfirmacao,
} from '@/cad/features/auth/logoutProtection';

describe('bloqueio de sessão por município', () => {
  it('identifica quando a organização autenticada não corresponde ao subdomínio', () => {
    expect(deveEncerrarSessaoPorTenantMismatch('oriximina', 'terra-santa')).toBe(true);
  });

  it('não bloqueia quando o município corresponde ou não há subdomínio de tenant', () => {
    expect(deveEncerrarSessaoPorTenantMismatch('oriximina', 'oriximina')).toBe(false);
    expect(deveEncerrarSessaoPorTenantMismatch(null, 'oriximina')).toBe(false);
  });

  it('encerra somente a sessão local no Supabase', async () => {
    const signOut = vi.fn().mockResolvedValue({ error: null });

    await encerrarSessaoLocal({ signOut });

    expect(signOut).toHaveBeenCalledOnce();
    expect(signOut).toHaveBeenCalledWith({ scope: 'local' });
  });
});

describe('proteção do logout com operações offline', () => {
  it('prossegue sem confirmação quando a fila está vazia', async () => {
    const confirmar = vi.fn((_mensagem: string) => false);
    const executarLogout = vi.fn().mockResolvedValue(undefined);

    const resultado = await executarLogoutComConfirmacao(0, confirmar, executarLogout);

    expect(resultado).toBe(true);
    expect(confirmar).not.toHaveBeenCalled();
    expect(executarLogout).toHaveBeenCalledOnce();
  });

  it('informa a quantidade e prossegue quando o usuário confirma', async () => {
    const confirmar = vi.fn((_mensagem: string) => true);
    const executarLogout = vi.fn().mockResolvedValue(undefined);

    const resultado = await executarLogoutComConfirmacao(3, confirmar, executarLogout);

    expect(resultado).toBe(true);
    expect(confirmar).toHaveBeenCalledOnce();
    expect(confirmar.mock.calls[0]?.[0]).toContain('3 operações pendentes');
    expect(confirmar.mock.calls[0]?.[0]).toContain('mesma conta e organização');
    expect(executarLogout).toHaveBeenCalledOnce();
  });

  it('cancela sem executar limpeza ou logout quando o usuário rejeita', async () => {
    const confirmar = vi.fn((_mensagem: string) => false);
    const executarLogout = vi.fn().mockResolvedValue(undefined);

    const resultado = await executarLogoutComConfirmacao(2, confirmar, executarLogout);

    expect(resultado).toBe(false);
    expect(confirmar.mock.calls[0]?.[0]).toContain('2 operações pendentes');
    expect(executarLogout).not.toHaveBeenCalled();
  });
});
