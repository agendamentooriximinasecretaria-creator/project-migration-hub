import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const draftFns = vi.hoisted(() => ({
  load: vi.fn(),
  save: vi.fn(),
  remove: vi.fn(),
}));

vi.mock('@tanstack/react-start', () => ({
  useServerFn: (serverFn: unknown) => serverFn,
}));

vi.mock('@/lib/cad-form-drafts.functions', () => ({
  loadCadFormDraft: draftFns.load,
  saveCadFormDraft: draftFns.save,
  deleteCadFormDraft: draftFns.remove,
}));

import { useCadFormDraft } from './useCadFormDraft';

type Payload = { values: { full_name: string } };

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

describe('useCadFormDraft', () => {
  beforeEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
    draftFns.load.mockResolvedValue(null);
    draftFns.save.mockResolvedValue({
      updatedAt: '2026-12-21T12:00:00.000Z',
      revision: '11111111-1111-4111-8111-111111111111',
    });
    draftFns.remove.mockResolvedValue({ deleted: true });
  });

  it('termina a leitura como idle quando ainda não existe rascunho', async () => {
    const { result } = renderHook(() => useTestDraft({ values: { full_name: '' } }));

    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.status).toBe('idle');
    expect(result.current.restored).toBe(false);
  });

  it('salva o último valor após a pausa de digitação', async () => {
    const { result, rerender } = renderHook(
      ({ payload }: { payload: Payload }) => useTestDraft(payload),
      { initialProps: { payload: { values: { full_name: '' } } } },
    );

    await waitFor(() => expect(result.current.ready).toBe(true));
    vi.useFakeTimers();

    const preenchido = { values: { full_name: 'Maria da Silva' } };
    rerender({ payload: preenchido });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_000);
    });

    expect(draftFns.save).toHaveBeenCalledTimes(1);
    expect(draftFns.save.mock.calls[0]?.[0]).toMatchObject({
      data: {
        formType: 'citizen-create',
        draftKey: 'citizen-create',
        payload: preenchido,
        expectedRevision: null,
      },
    });
    expect(result.current.status).toBe('saved');
  });

  it('recupera rascunho sem disparar outra gravação idêntica', async () => {
    draftFns.load.mockResolvedValue({
      payload: { values: { full_name: 'Maria da Silva' } },
      updatedAt: '2026-12-21T11:00:00.000Z',
      revision: '22222222-2222-4222-8222-222222222222',
    });

    const onRestore = vi.fn((value: Payload) => value);
    const { result } = renderHook(() => useTestDraft({ values: { full_name: '' } }, onRestore));

    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.restored).toBe(true);
    expect(onRestore).toHaveBeenCalledOnce();
    expect(draftFns.save).not.toHaveBeenCalled();
    expect(result.current.revision).toBe('22222222-2222-4222-8222-222222222222');
  });

  it('não sobrescreve dados de uma aba que começou a preencher antes da leitura terminar', async () => {
    let finishLoad: ((value: null) => void) | undefined;
    draftFns.load.mockReturnValue(new Promise((resolve) => {
      finishLoad = resolve as (value: null) => void;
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
      } as never);
    });

    await waitFor(() => expect(result.current.status).toBe('conflict'));
    expect(onRestore).not.toHaveBeenCalled();
  });
});
