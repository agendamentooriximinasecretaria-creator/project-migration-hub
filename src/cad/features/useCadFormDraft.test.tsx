import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const draftFns = vi.hoisted(() => ({
  load: vi.fn(),
  save: vi.fn(),
  remove: vi.fn(),
}));
const localFns = vi.hoisted(() => ({
  load: vi.fn(),
  save: vi.fn(),
  remove: vi.fn(),
}));

vi.mock('@tanstack/react-start', () => ({
  useServerFn: (serverFn: unknown) => serverFn,
}));

vi.mock('@/cad/features/auth/AuthProvider', () => ({
  useAuth: () => ({
    sessao: { user: { id: 'user-test-001' } },
    perfil: { organization_id: 'org-test-001' },
  }),
}));

vi.mock('@/lib/cad-form-drafts.functions', () => ({
  loadCadFormDraft: draftFns.load,
  saveCadFormDraft: draftFns.save,
  deleteCadFormDraft: draftFns.remove,
}));

vi.mock('@/cad/lib/cad-form-draft-local', () => ({
  loadCadLocalFormDraft: localFns.load,
  saveCadLocalFormDraft: localFns.save,
  deleteCadLocalFormDraft: localFns.remove,
}));

import { useCadFormDraft } from './useCadFormDraft';

type Payload = { values: { full_name: string; password?: string; signature_base64?: string } };

function useTestDraft(payload: Payload, onRestore = vi.fn((value: Payload) => value)) {
  return useCadFormDraft<Payload>({
    enabled: true,
    formType: 'citizen-create',
    draftKey: 'citizen-create',
    payload,
    hasContent: (value) => Boolean(value.values.full_name.trim()),
    onRestore,
  });
}

const REVISION = '11111111-1111-4111-8111-111111111111';

function definirOnline(online: boolean) {
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: online });
}

describe('useCadFormDraft', () => {
  beforeEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
    definirOnline(true);
    draftFns.load.mockResolvedValue(null);
    draftFns.save.mockResolvedValue({
      updatedAt: '2026-12-21T12:00:00.000Z',
      revision: REVISION,
    });
    draftFns.remove.mockResolvedValue({ deleted: true });
    localFns.load.mockResolvedValue(null);
    localFns.save.mockResolvedValue(undefined);
    localFns.remove.mockResolvedValue(undefined);
  });

  afterEach(() => {
    definirOnline(true);
  });

  it('termina a leitura como idle quando não existe rascunho remoto ou local', async () => {
    const { result } = renderHook(() => useTestDraft({ values: { full_name: '' } }));

    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.status).toBe('idle');
    expect(result.current.restored).toBe(false);
    expect(localFns.load).toHaveBeenCalledWith('org-test-001', 'user-test-001', 'citizen-create', 'citizen-create');
  });

  it('salva no servidor depois da pausa de digitação quando está online', async () => {
    const { result, rerender } = renderHook(
      ({ payload }: { payload: Payload }) => useTestDraft(payload),
      { initialProps: { payload: { values: { full_name: '' } } } },
    );

    await waitFor(() => expect(result.current.ready).toBe(true));
    vi.useFakeTimers();

    const filled = { values: { full_name: 'Maria da Silva' } };
    rerender({ payload: filled });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_000);
    });

    expect(draftFns.save).toHaveBeenCalledTimes(1);
    expect(draftFns.save.mock.calls[0]?.[0]).toMatchObject({
      data: {
        formType: 'citizen-create',
        draftKey: 'citizen-create',
        payload: { values: { full_name: 'Maria da Silva' } },
        expectedRevision: null,
      },
    });
    expect(result.current.status).toBe('saved');
    expect(localFns.save).toHaveBeenCalledWith(expect.objectContaining({
      organizationId: 'org-test-001',
      userId: 'user-test-001',
      pending: false,
    }));
  });

  it('armazena localmente o preenchimento enquanto está offline e filtra campos sensíveis', async () => {
    const { result, rerender } = renderHook(
      ({ payload }: { payload: Payload }) => useTestDraft(payload),
      { initialProps: { payload: { values: { full_name: '' } } as Payload } },
    );

    await waitFor(() => expect(result.current.ready).toBe(true));
    definirOnline(false);
    vi.useFakeTimers();

    rerender({
      payload: {
        values: {
          full_name: 'Maria offline',
          password: 'nao-persistir',
          signature_base64: 'assinatura-nao-persistir',
        },
      },
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_000);
    });

    expect(draftFns.save).not.toHaveBeenCalled();
    expect(localFns.save).toHaveBeenCalledOnce();
    const localPayload = localFns.save.mock.calls[0]?.[0].payload;
    expect(JSON.stringify(localPayload)).not.toContain('nao-persistir');
    expect(JSON.stringify(localPayload)).not.toContain('signature_base64');
    expect(result.current.status).toBe('offline-saved');
  });

  it('usa o cache local quando a gravação no servidor falha por erro de rede', async () => {
    const { result, rerender } = renderHook(
      ({ payload }: { payload: Payload }) => useTestDraft(payload),
      { initialProps: { payload: { values: { full_name: '' } } } },
    );

    await waitFor(() => expect(result.current.ready).toBe(true));
    draftFns.save.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    vi.useFakeTimers();
    rerender({ payload: { values: { full_name: 'Maria após falha de rede' } } });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_000);
    });

    expect(localFns.save).toHaveBeenCalledOnce();
    expect(localFns.save.mock.calls[0]?.[0]).toMatchObject({
      pending: true,
      payload: { values: { full_name: 'Maria após falha de rede' } },
    });
    expect(result.current.status).toBe('offline-saved');
  });

  it('restaura do cache local quando o dispositivo está offline', async () => {
    definirOnline(false);
    localFns.load.mockResolvedValue({
      payload: { values: { full_name: 'Rascunho local' } },
      updatedAt: '2026-12-21T11:00:00.000Z',
      expiresAt: '2026-12-30T11:00:00.000Z',
      revision: null,
      pending: true,
    });
    const onRestore = vi.fn((value: Payload) => value);
    const { result } = renderHook(() => useTestDraft({ values: { full_name: '' } }, onRestore));

    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(draftFns.load).not.toHaveBeenCalled();
    expect(onRestore).toHaveBeenCalledWith({ values: { full_name: 'Rascunho local' } });
    expect(result.current.restored).toBe(true);
    expect(result.current.status).toBe('offline-saved');
  });

  it('sincroniza o cache local pendente quando a conexão retorna', async () => {
    definirOnline(false);
    localFns.load.mockResolvedValue({
      payload: { values: { full_name: 'Rascunho que ficou offline' } },
      updatedAt: '2026-12-21T11:00:00.000Z',
      expiresAt: '2026-12-30T11:00:00.000Z',
      revision: null,
      pending: true,
    });
    const { result } = renderHook(() => useTestDraft({ values: { full_name: '' } }));

    await waitFor(() => expect(result.current.ready).toBe(true));
    definirOnline(true);

    await act(async () => {
      window.dispatchEvent(new Event('online'));
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    await waitFor(() => expect(draftFns.save).toHaveBeenCalledOnce());
    expect(draftFns.load).toHaveBeenCalledOnce();
    expect(draftFns.save.mock.calls[0]?.[0]).toMatchObject({
      data: {
        expectedRevision: null,
        payload: { values: { full_name: 'Rascunho que ficou offline' } },
      },
    });
    expect(localFns.save).toHaveBeenCalledWith(expect.objectContaining({ pending: false, revision: REVISION }));
    expect(result.current.status).toBe('saved');
  });

  it('consulta o servidor primeiro e prefere cache local pendente mais recente', async () => {
    draftFns.load.mockResolvedValue({
      payload: { values: { full_name: 'Versão remota' } },
      updatedAt: '2026-12-21T10:00:00.000Z',
      revision: REVISION,
    });
    localFns.load.mockResolvedValue({
      payload: { values: { full_name: 'Versão local mais nova' } },
      updatedAt: '2026-12-21T11:00:00.000Z',
      expiresAt: '2026-12-30T11:00:00.000Z',
      revision: REVISION,
      pending: true,
    });
    const onRestore = vi.fn((value: Payload) => value);
    renderHook(() => useTestDraft({ values: { full_name: '' } }, onRestore));

    await waitFor(() => expect(onRestore).toHaveBeenCalledWith({ values: { full_name: 'Versão local mais nova' } }));
  });

  it('recupera primeiro o rascunho remoto quando o cache local não é mais recente', async () => {
    draftFns.load.mockResolvedValue({
      payload: { values: { full_name: 'Rascunho do servidor' } },
      updatedAt: '2026-12-21T11:00:00.000Z',
      revision: '22222222-2222-4222-8222-222222222222',
    });
    const onRestore = vi.fn((value: Payload) => value);
    const { result } = renderHook(() => useTestDraft({ values: { full_name: '' } }, onRestore));

    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(onRestore).toHaveBeenCalledWith({ values: { full_name: 'Rascunho do servidor' } });
    expect(result.current.revision).toBe('22222222-2222-4222-8222-222222222222');
    expect(result.current.status).toBe('saved');
    expect(draftFns.save).not.toHaveBeenCalled();
  });

  it('não sobrescreve dados digitados enquanto a consulta remota ainda está carregando', async () => {
    let finishLoad: ((value: unknown) => void) | undefined;
    draftFns.load.mockReturnValue(new Promise((resolve) => {
      finishLoad = resolve;
    }));

    const onRestore = vi.fn((value: Payload) => value);
    const { result, rerender } = renderHook(
      ({ payload }: { payload: Payload }) => useTestDraft(payload, onRestore),
      { initialProps: { payload: { values: { full_name: '' } } } },
    );

    rerender({ payload: { values: { full_name: 'Nome digitado nesta aba' } } });

    await act(async () => {
      finishLoad?.({
        payload: { values: { full_name: 'Rascunho de outra aba' } },
        updatedAt: '2026-12-21T11:00:00.000Z',
        revision: '33333333-3333-4333-8333-333333333333',
      });
    });

    await waitFor(() => expect(result.current.status).toBe('conflict'));
    expect(onRestore).not.toHaveBeenCalled();
  });

  it('limpa o cache local e o rascunho remoto após a conclusão do cadastro', async () => {
    draftFns.load.mockResolvedValue({
      payload: { values: { full_name: 'Maria' } },
      updatedAt: '2026-12-21T11:00:00.000Z',
      revision: REVISION,
    });
    const { result } = renderHook(() => useTestDraft({ values: { full_name: '' } }));

    await waitFor(() => expect(result.current.ready).toBe(true));
    let deleted = false;
    await act(async () => {
      deleted = await result.current.clear();
    });

    expect(deleted).toBe(true);
    expect(draftFns.remove).toHaveBeenCalledWith({
      data: { formType: 'citizen-create', draftKey: 'citizen-create', expectedRevision: REVISION },
    });
    expect(localFns.remove).toHaveBeenCalledWith('org-test-001', 'user-test-001', 'citizen-create', 'citizen-create');
  });
});
