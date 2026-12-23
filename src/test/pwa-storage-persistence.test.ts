import { afterEach, describe, expect, it, vi } from 'vitest';

import { registerCadOffline, solicitarPersistenciaStorage } from '@/lib/cad-pwa';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('persistência do armazenamento local do PWA', () => {
  it('retorna false quando navigator.storage não está disponível', async () => {
    vi.stubGlobal('navigator', {});

    await expect(solicitarPersistenciaStorage()).resolves.toBe(false);
  });

  it('retorna false quando navigator.storage.persist não está disponível', async () => {
    vi.stubGlobal('navigator', {
      storage: { persisted: vi.fn().mockResolvedValue(true) },
    });

    await expect(solicitarPersistenciaStorage()).resolves.toBe(false);
  });

  it('retorna true sem solicitar persistência novamente quando já está persistido', async () => {
    const persistida = vi.fn().mockResolvedValue(true);
    const persist = vi.fn().mockResolvedValue(false);
    vi.stubGlobal('navigator', { storage: { persisted: persistida, persist } });

    await expect(solicitarPersistenciaStorage()).resolves.toBe(true);

    expect(persistida).toHaveBeenCalledOnce();
    expect(persist).not.toHaveBeenCalled();
  });

  it.each([true, false])('chama persist() quando persisted() retorna false e devolve %s', async (resultado) => {
    const persistida = vi.fn().mockResolvedValue(false);
    const persist = vi.fn().mockResolvedValue(resultado);
    vi.stubGlobal('navigator', { storage: { persisted: persistida, persist } });

    await expect(solicitarPersistenciaStorage()).resolves.toBe(resultado);

    expect(persistida).toHaveBeenCalledOnce();
    expect(persist).toHaveBeenCalledOnce();
  });

  it('chama persist() quando o navegador não oferece persisted()', async () => {
    const persist = vi.fn().mockResolvedValue(true);
    vi.stubGlobal('navigator', { storage: { persist } });

    await expect(solicitarPersistenciaStorage()).resolves.toBe(true);

    expect(persist).toHaveBeenCalledOnce();
  });

  it('captura exceções lançadas por persisted() e retorna false sem interromper a aplicação', async () => {
    const persistedError = vi.fn().mockRejectedValue(new Error('storage unavailable'));
    const persist = vi.fn().mockResolvedValue(true);
    vi.stubGlobal('navigator', { storage: { persisted: persistedError, persist } });

    await expect(solicitarPersistenciaStorage()).resolves.toBe(false);

    expect(persist).not.toHaveBeenCalled();
  });

  it('captura exceções lançadas por persist() e retorna false', async () => {
    const persisted = vi.fn().mockResolvedValue(false);
    const persist = vi.fn().mockRejectedValue(new Error('permission denied'));
    vi.stubGlobal('navigator', { storage: { persisted, persist } });

    await expect(solicitarPersistenciaStorage()).resolves.toBe(false);

    expect(persist).toHaveBeenCalledOnce();
  });

  it('compartilha uma única solicitação quando a inicialização e o registro do PWA ocorrem juntos', async () => {
    let concluirPersistencia!: (value: boolean) => void;
    const persistenciaPendente = new Promise<boolean>((resolve) => {
      concluirPersistencia = resolve;
    });
    const persisted = vi.fn().mockResolvedValue(false);
    const persist = vi.fn(() => persistenciaPendente);
    vi.stubGlobal('navigator', { storage: { persisted, persist } });

    const primeiraSolicitacao = solicitarPersistenciaStorage();
    const segundaSolicitacao = solicitarPersistenciaStorage();

    expect(persisted).toHaveBeenCalledOnce();
    await Promise.resolve();
    expect(persist).toHaveBeenCalledOnce();

    concluirPersistencia(true);
    await expect(Promise.all([primeiraSolicitacao, segundaSolicitacao])).resolves.toEqual([true, true]);
  });

  it('solicita persistência automaticamente no fluxo de registerCadOffline()', async () => {
    const persisted = vi.fn().mockResolvedValue(false);
    const persist = vi.fn().mockResolvedValue(true);
    vi.stubGlobal('navigator', { storage: { persisted, persist } });

    await registerCadOffline();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(persisted).toHaveBeenCalledOnce();
    expect(persist).toHaveBeenCalledOnce();
  });
});
