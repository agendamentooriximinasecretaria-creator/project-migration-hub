import { describe, expect, it } from 'vitest';
import { analisarEventoAuth } from '@/cad/features/auth/authTransition';
import { deveMostrarValidacaoInicial } from '@/cad/components/offline-cache-state';

describe('revalidação silenciosa da sessão', () => {
  it('resolve o boot inicial mesmo quando não existe sessão', () => {
    expect(analisarEventoAuth('INITIAL_SESSION', null, null, false)).toEqual({
      limparCache: false,
      mostrarCarregamento: true,
      revalidarPerfil: true,
      silencioso: false,
    });
  });

  it('ignora INITIAL_SESSION tardio depois de resolver o boot', () => {
    expect(analisarEventoAuth('INITIAL_SESSION', null, null, true)).toEqual({
      limparCache: false,
      mostrarCarregamento: false,
      revalidarPerfil: false,
      silencioso: true,
    });
  });

  it('conclui o boot silenciosamente quando um evento chega antes de getSession', () => {
    expect(analisarEventoAuth('TOKEN_REFRESHED', null, null, false)).toEqual({
      limparCache: false,
      mostrarCarregamento: true,
      revalidarPerfil: true,
      silencioso: false,
    });
  });

  it('não limpa cache, não bloqueia a tela nem recarrega perfil na renovação de token', () => {
    expect(analisarEventoAuth('TOKEN_REFRESHED', 'user-1', 'user-1')).toEqual({
      limparCache: false,
      mostrarCarregamento: false,
      revalidarPerfil: false,
      silencioso: true,
    });
  });

  it('atualiza perfil em segundo plano para USER_UPDATED sem desmontar a tela', () => {
    expect(analisarEventoAuth('USER_UPDATED', 'user-1', 'user-1')).toEqual({
      limparCache: false,
      mostrarCarregamento: false,
      revalidarPerfil: true,
      silencioso: true,
    });
  });

  it('limpa cache e mostra carregamento ao trocar realmente de usuário', () => {
    expect(analisarEventoAuth('SIGNED_IN', 'user-1', 'user-2')).toEqual({
      limparCache: true,
      mostrarCarregamento: true,
      revalidarPerfil: true,
      silencioso: false,
    });
  });

  it('limpa cache e permite carregamento no logout explícito', () => {
    expect(analisarEventoAuth('SIGNED_OUT', 'user-1', null)).toEqual({
      limparCache: true,
      mostrarCarregamento: true,
      revalidarPerfil: true,
      silencioso: false,
    });
  });
});

describe('preservação da árvore de formulários', () => {
  it('mostra validação no boot frio inicial', () => {
    expect(deveMostrarValidacaoInicial(true, false)).toBe(true);
  });

  it('mantém a aplicação visível enquanto o primeiro boot termina', () => {
    expect(deveMostrarValidacaoInicial(false, false)).toBe(false);
  });

  it('não desmonta a aplicação durante qualquer revalidação posterior', () => {
    expect(deveMostrarValidacaoInicial(true, true)).toBe(false);
  });
});
