import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'sonner';

const storage = vi.hoisted(() => ({
  rows: [] as { scope: { userId: string; organizationId: string }; id: string; payload: any }[],
  save: vi.fn(),
  load: vi.fn(),
  remove: vi.fn(),
  clear: vi.fn(),
  createTeamMember: vi.fn(),
}));

vi.mock('@/cad/features/api', () => ({
  createTeamMember: storage.createTeamMember,
}));

vi.mock('@/cad/lib/supabase', () => ({
  modoDemo: false,
}));

vi.mock('@/cad/lib/cad-offline-queue-storage', () => ({
  saveCadOfflineQueueOperation: storage.save,
  loadCadOfflineQueueOperations: storage.load,
  deleteCadOfflineQueueOperations: storage.remove,
  clearCadOfflineQueueScope: storage.clear,
}));

import {
  definirContextoOffline,
  enfileirar,
  executarOffline,
  lerFila,
  sincronizarFila,
} from '@/cad/features/offline';

const scope = { userId: 'usuario-teste', organizationId: 'organizacao-teste' };

class MockBroadcastChannel {
  static channels: MockBroadcastChannel[] = [];
  onmessage: ((event: MessageEvent<unknown>) => void) | null = null;
  readonly messages: unknown[] = [];
  readonly postMessage = vi.fn((message: unknown) => {
    this.messages.push(message);
  });
  readonly close = vi.fn(() => {
    MockBroadcastChannel.channels = MockBroadcastChannel.channels.filter((channel) => channel !== this);
  });

  constructor(readonly name: string) {
    MockBroadcastChannel.channels.push(this);
  }

  dispatch(message: unknown): void {
    this.onmessage?.({ data: message } as MessageEvent<unknown>);
  }
}

beforeEach(async () => {
  storage.rows = [];
  storage.createTeamMember.mockReset();
  storage.save.mockReset().mockImplementation(async (currentScope, id, payload) => {
    const index = storage.rows.findIndex((row) => row.id === id
      && row.scope.userId === currentScope.userId
      && row.scope.organizationId === currentScope.organizationId);
    const row = { scope: currentScope, id, payload: structuredClone(payload) };
    if (index >= 0) storage.rows[index] = row;
    else storage.rows.push(row);
  });
  storage.load.mockReset().mockImplementation(async (currentScope) => storage.rows
    .filter((row) => row.scope.userId === currentScope.userId && row.scope.organizationId === currentScope.organizationId)
    .map((row) => structuredClone(row.payload)));
  storage.remove.mockReset().mockImplementation(async (currentScope, ids) => {
    storage.rows = storage.rows.filter((row) => !(ids.includes(row.id)
      && row.scope.userId === currentScope.userId
      && row.scope.organizationId === currentScope.organizationId));
  });
  storage.clear.mockReset().mockImplementation(async (currentScope) => {
    storage.rows = storage.rows.filter((row) => !(row.scope.userId === currentScope.userId && row.scope.organizationId === currentScope.organizationId));
  });
  localStorage.removeItem('cad-visita-fila-offline-v1');
  localStorage.removeItem('cad-visita-fila-offline-v1:count');
  localStorage.removeItem(`cad-visita-fila-offline-count:${scope.organizationId}:${scope.userId}`);
  MockBroadcastChannel.channels = [];
  vi.stubGlobal('BroadcastChannel', MockBroadcastChannel);
  vi.stubGlobal('navigator', { onLine: true });
  definirContextoOffline(scope.userId, scope.organizationId);
  await Promise.resolve();
  await Promise.resolve();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  definirContextoOffline(null, null);
  localStorage.removeItem('cad-visita-fila-offline-v1');
  localStorage.removeItem('cad-visita-fila-offline-v1:count');
  localStorage.removeItem(`cad-visita-fila-offline-count:${scope.organizationId}:${scope.userId}`);
});

describe('fila offline criptografada: concorrência e persistência', () => {
  it('preserva uma nova operação enfileirada enquanto outra está sendo sincronizada', async () => {
    let concluirEnvio!: () => void;
    const envioPendente = new Promise<void>((resolve) => { concluirEnvio = resolve; });
    storage.createTeamMember.mockImplementationOnce(() => envioPendente);

    await enfileirar('createTeamMember', { full_name: 'Servidor inicial' });
    const sincronizacao = sincronizarFila();
    await vi.waitFor(() => expect(storage.createTeamMember).toHaveBeenCalledOnce());
    await enfileirar('createTeamMember', { full_name: 'Servidor incluído durante a sincronização' });
    concluirEnvio();

    const resultado = await sincronizacao;
    expect(resultado).toEqual({ ok: 1, erros: 1 });
    expect(lerFila()).toHaveLength(1);
    expect(lerFila()[0]?.payload).toEqual({ full_name: 'Servidor incluído durante a sincronização' });
  });

  it('usa Web Locks e ignora uma aba quando o lock está ocupado', async () => {
    const request = vi.fn(async (
      _name: string,
      _options: LockOptions,
      callback: (lock: Lock | null) => Promise<{ ok: number; erros: number }>,
    ) => callback(null));

    await enfileirar('createTeamMember', { full_name: 'Servidor aguardando lock' });
    vi.stubGlobal('navigator', { onLine: true, locks: { request } });

    await expect(sincronizarFila()).resolves.toEqual({ ok: 0, erros: 0 });
    expect(request).toHaveBeenCalledWith(
      'cadvisita_offline_sync_lock',
      { ifAvailable: true },
      expect.any(Function),
    );
    expect(storage.createTeamMember).not.toHaveBeenCalled();
    expect(lerFila()).toHaveLength(1);
  });

  it('processa dentro do Web Lock quando a trava é concedida e avisa outras abas ao remover itens', async () => {
    const request = vi.fn(async (
      _name: string,
      _options: LockOptions,
      callback: (lock: Lock | null) => Promise<{ ok: number; erros: number }>,
    ) => callback({ name: 'cadvisita_offline_sync_lock', mode: 'exclusive' } as Lock));

    await enfileirar('createTeamMember', { full_name: 'Servidor com lock' });
    vi.stubGlobal('navigator', { onLine: true, locks: { request } });

    await expect(sincronizarFila()).resolves.toEqual({ ok: 1, erros: 0 });
    expect(storage.createTeamMember).toHaveBeenCalledOnce();
    expect(lerFila()).toEqual([]);
    expect(MockBroadcastChannel.channels[0]?.postMessage).toHaveBeenCalledWith({ tipo: 'fila_alterada' });
  });

  it('usa o fallback sem Web Locks e mantém a proteção sincronizando dentro da aba', async () => {
    let concluirEnvio!: () => void;
    const envioPendente = new Promise<void>((resolve) => { concluirEnvio = resolve; });
    storage.createTeamMember.mockImplementationOnce(() => envioPendente);

    await enfileirar('createTeamMember', { full_name: 'Servidor no fallback' });
    vi.stubGlobal('navigator', { onLine: true });

    const primeira = sincronizarFila();
    await vi.waitFor(() => expect(storage.createTeamMember).toHaveBeenCalledOnce());
    await expect(sincronizarFila()).resolves.toEqual({ ok: 0, erros: 0 });

    concluirEnvio();
    await expect(primeira).resolves.toEqual({ ok: 1, erros: 0 });
    expect(storage.createTeamMember).toHaveBeenCalledOnce();
  });

  it('recarrega a fila e dispara o evento local ao receber alteração de outra aba', async () => {
    const alteracao = {
      id: 'operacao-de-outra-aba',
      tipo: 'createTeamMember' as const,
      payload: { full_name: 'Servidor incluído em outra aba' },
      criadaEm: '2026-12-22T10:00:00.000Z',
      ...scope,
    };
    storage.rows.push({ scope, id: alteracao.id, payload: alteracao });
    const evento = vi.fn();
    window.addEventListener('cad-fila-alterada', evento);

    MockBroadcastChannel.channels[0]?.dispatch({ tipo: 'fila_alterada' });

    await vi.waitFor(() => expect(lerFila()).toEqual([alteracao]));
    expect(storage.load).toHaveBeenCalledTimes(2);
    expect(evento).toHaveBeenCalled();
    window.removeEventListener('cad-fila-alterada', evento);
  });

  it('não executa fallback se o armazenamento criptografado falhar', async () => {
    vi.stubGlobal('navigator', { onLine: false });
    storage.save.mockRejectedValueOnce(new DOMException('Quota excedida', 'QuotaExceededError'));
    const fallback = vi.fn(() => ({ id: 'pendente-falso' }));
    const alerta = vi.spyOn(toast, 'error').mockImplementation(() => 'toast-test');

    await expect(executarOffline(
      'createTeamMember',
      { full_name: 'Servidor sem espaço' },
      async () => ({ id: 'não-usado' }),
      fallback,
    )).rejects.toThrow();

    expect(fallback).not.toHaveBeenCalled();
    expect(alerta).toHaveBeenCalled();
    expect(lerFila()).toEqual([]);
  });

  it('não enfileira nem substitui pendências se a leitura falhar', async () => {
    storage.load.mockRejectedValue(new Error('Falha ao descriptografar'));
    definirContextoOffline(scope.userId, scope.organizationId);
    await Promise.resolve();
    await expect(enfileirar('createTeamMember', { full_name: 'Servidor' })).rejects.toThrow();
    expect(storage.save).not.toHaveBeenCalled();
  });

  it('não mistura a fila entre usuários ou prefeituras', async () => {
    await enfileirar('createTeamMember', { full_name: 'Servidor do município A' });
    const otherScope = { userId: 'outro-usuario', organizationId: 'outra-prefeitura' };
    storage.rows.push({
      scope: otherScope,
      id: 'operacao-de-outro-tenant',
      payload: { id: 'operacao-de-outro-tenant', tipo: 'createTeamMember', payload: { full_name: 'Outro' }, criadaEm: '2026-12-21T00:00:00.000Z', ...otherScope },
    });
    expect(lerFila()).toHaveLength(1);
  });
});
