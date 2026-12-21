import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'sonner';

const { createTeamMemberMock } = vi.hoisted(() => ({
  createTeamMemberMock: vi.fn(),
}));

vi.mock('@/cad/features/api', () => ({
  createTeamMember: createTeamMemberMock,
}));

vi.mock('@/cad/lib/supabase', () => ({
  modoDemo: false,
}));

import {
  definirContextoOffline,
  enfileirar,
  executarOffline,
  lerFila,
  sincronizarFila,
} from '@/cad/features/offline';

const CHAVE_FILA = 'cad-visita-fila-offline-v1';
const CHAVE_CONTAGEM = `${CHAVE_FILA}:count`;

beforeEach(() => {
  createTeamMemberMock.mockReset();
  localStorage.removeItem(CHAVE_FILA);
  localStorage.removeItem(CHAVE_CONTAGEM);
  definirContextoOffline('usuario-teste', 'organizacao-teste');
  vi.stubGlobal('navigator', { onLine: true });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.removeItem(CHAVE_FILA);
  localStorage.removeItem(CHAVE_CONTAGEM);
  definirContextoOffline(null, null);
});

describe('fila offline: concorrência e persistência', () => {
  it('preserva uma nova operação enfileirada enquanto outra está sendo sincronizada', async () => {
    let concluirEnvio!: () => void;
    const envioPendente = new Promise<void>((resolve) => {
      concluirEnvio = resolve;
    });
    createTeamMemberMock.mockImplementationOnce(() => envioPendente);

    enfileirar('createTeamMember', { full_name: 'Servidor inicial' });
    const sincronizacao = sincronizarFila();

    // A primeira operação já começou a ser transmitida, mas ainda não terminou.
    expect(createTeamMemberMock).toHaveBeenCalledOnce();

    enfileirar('createTeamMember', { full_name: 'Servidor incluído durante a sincronização' });
    concluirEnvio();

    const resultado = await sincronizacao;
    const filaFinal = lerFila();

    expect(resultado).toEqual({ ok: 1, erros: 1 });
    expect(filaFinal).toHaveLength(1);
    expect(filaFinal[0]?.payload).toEqual({
      full_name: 'Servidor incluído durante a sincronização',
    });
  });

  it('lança erro e alerta quando o armazenamento não consegue gravar a fila', () => {
    const gravacaoOriginal = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(
      function (this: Storage, key: string, value: string) {
        if (key === CHAVE_FILA) {
          throw new DOMException('Quota excedida', 'QuotaExceededError');
        }
        return gravacaoOriginal.call(this, key, value);
      },
    );
    const alerta = vi.spyOn(toast, 'error').mockImplementation(() => 'toast-test');

    expect(() => enfileirar('createTeamMember', { full_name: 'Servidor sem espaço' }))
      .toThrow('Falha ao persistir operação offline no dispositivo');
    expect(alerta).toHaveBeenCalledWith(expect.stringContaining('Não há espaço no armazenamento'));
    expect(lerFila()).toEqual([]);
  });

  it('não executa o fallback se a operação não puder ser persistida offline', async () => {
    vi.stubGlobal('navigator', { onLine: false });
    const gravacaoOriginal = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(
      function (this: Storage, key: string, value: string) {
        if (key === CHAVE_FILA) throw new DOMException('Quota excedida', 'QuotaExceededError');
        return gravacaoOriginal.call(this, key, value);
      },
    );
    const fallback = vi.fn(() => ({ id: 'pendente-falso' }));
    const alerta = vi.spyOn(toast, 'error').mockImplementation(() => 'toast-test');

    await expect(
      executarOffline(
        'createTeamMember',
        { full_name: 'Servidor sem espaço' },
        async () => ({ id: 'não-usado' }),
        fallback,
      ),
    ).rejects.toThrow('Falha ao persistir operação offline no dispositivo');

    expect(fallback).not.toHaveBeenCalled();
    expect(alerta).toHaveBeenCalledOnce();
  });

  it('não sobrescreve a fila quando a leitura do armazenamento falha ao enfileirar', () => {
    const leituraOriginal = Storage.prototype.getItem;
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(
      function (this: Storage, key: string) {
        if (key === CHAVE_FILA) throw new DOMException('Acesso negado', 'SecurityError');
        return leituraOriginal.call(this, key);
      },
    );
    const alerta = vi.spyOn(toast, 'error').mockImplementation(() => 'toast-test');

    expect(() => enfileirar('createTeamMember', { full_name: 'Servidor' }))
      .toThrow('Falha ao ler a fila offline');
    expect(alerta).toHaveBeenCalledOnce();
  });
});
