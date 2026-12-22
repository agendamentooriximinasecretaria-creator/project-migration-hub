import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { webcrypto } from 'node:crypto';
import { idbStorage } from '@/cad/lib/queryPersistence';

type BancoMemoria = {
  version: number;
  stores: Map<string, Map<IDBValidKey, unknown>>;
};

function criarIndexedDBMemoria() {
  const bancos = new Map<string, BancoMemoria>();

  const abrir = (nome: string, versao: number) => {
    const requisicao: Record<string, any> = {
      result: undefined,
      error: null,
      onupgradeneeded: null,
      onsuccess: null,
      onerror: null,
      onblocked: null,
    };

    queueMicrotask(() => {
      let banco = bancos.get(nome);
      if (!banco) {
        banco = { version: 0, stores: new Map() };
        bancos.set(nome, banco);
      }

      const precisaAtualizar = versao > banco.version;
      const instancia: Record<string, any> = {
        objectStoreNames: {
          contains: (storeName: string) => banco!.stores.has(storeName),
        },
        createObjectStore: (storeName: string) => {
          if (banco!.stores.has(storeName)) throw new Error('Object store já existe.');
          banco!.stores.set(storeName, new Map());
          return {};
        },
        transaction: () => {
          const transacao: Record<string, any> = {
            error: null,
            oncomplete: null,
            onerror: null,
            onabort: null,
          };
          transacao['objectStore'] = (nomeStore: string) => {
            const registros = banco!.stores.get(nomeStore);
            if (!registros) throw new Error(`Object store inexistente: ${nomeStore}`);

            const criarRequisicao = (operacao: () => unknown) => {
              const req: Record<string, any> = {
                result: undefined,
                error: null,
                onsuccess: null,
                onerror: null,
              };
              queueMicrotask(() => {
                try {
                  req['result'] = operacao();
                  req['onsuccess']?.({ target: req });
                  queueMicrotask(() => transacao['oncomplete']?.({ target: transacao }));
                } catch (erro) {
                  req['error'] = erro;
                  transacao['error'] = erro;
                  req['onerror']?.({ target: req });
                  queueMicrotask(() => transacao['onerror']?.({ target: transacao }));
                }
              });
              return req;
            };

            return {
              get: (chave: IDBValidKey) => criarRequisicao(() => registros.get(chave)),
              put: (valor: unknown, chave: IDBValidKey) => criarRequisicao(() => {
                registros.set(chave, valor);
                return chave;
              }),
              add: (valor: unknown, chave: IDBValidKey) => criarRequisicao(() => {
                if (registros.has(chave)) throw new Error('ConstraintError: chave duplicada.');
                registros.set(chave, valor);
                return chave;
              }),
              delete: (chave: IDBValidKey) => criarRequisicao(() => {
                registros.delete(chave);
                return undefined;
              }),
              clear: () => criarRequisicao(() => {
                registros.clear();
                return undefined;
              }),
            };
          };
          return transacao;
        },
        close: () => {},
        onversionchange: null,
      };
      requisicao['result'] = instancia;
      if (precisaAtualizar) {
        banco.version = versao;
        requisicao['onupgradeneeded']?.({ target: requisicao });
      }
      requisicao['onsuccess']?.({ target: requisicao });
    });

    return requisicao;
  };

  return {
    factory: { open: abrir } as unknown as IDBFactory,
    store(nomeBanco: string, nomeStore: string): Map<IDBValidKey, unknown> {
      const banco = bancos.get(nomeBanco);
      const store = banco?.stores.get(nomeStore);
      if (!store) throw new Error(`Store não encontrado: ${nomeStore}`);
      return store;
    },
  };
}

const DB_NAME = 'cad-visita-cache';
const CACHE_KEY = 'CAD_VISITA_QUERY_CACHE_V1';
const CRYPTO_KEY_NAME = 'CAD_VISITA_QUERY_CACHE_AES_GCM_KEY_V1';

let indexedDBMemoria: ReturnType<typeof criarIndexedDBMemoria>;

beforeEach(() => {
  indexedDBMemoria = criarIndexedDBMemoria();
  vi.stubGlobal('indexedDB', indexedDBMemoria.factory);
  vi.stubGlobal('crypto', webcrypto as unknown as Crypto);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('cache persistente com AES-GCM', () => {
  it('armazena o payload cifrado e não deixa dados pessoais em texto puro', async () => {
    const payload = JSON.stringify({
      queries: [{ queryKey: ['cidadaos'], state: { data: [{ cpf: '12345678901', nis: '98765432100' }] } }],
    });

    await idbStorage.setItem(CACHE_KEY, payload);

    const registro = indexedDBMemoria.store(DB_NAME, 'kv').get(CACHE_KEY) as {
      version: number;
      iv: ArrayBuffer;
      encryptedPayload: ArrayBuffer;
    };
    expect(registro.version).toBe(1);
    expect(Object.prototype.toString.call(registro.iv)).toBe('[object ArrayBuffer]');
    expect(registro.iv.byteLength).toBe(12);
    expect(Object.prototype.toString.call(registro.encryptedPayload)).toBe('[object ArrayBuffer]');
    expect(JSON.stringify(registro)).not.toContain('12345678901');
    expect(JSON.stringify(registro)).not.toContain('98765432100');
    expect(indexedDBMemoria.store(DB_NAME, 'keys').get(CRYPTO_KEY_NAME)).toBeDefined();
  });

  it('decifra e devolve o JSON original sem alterações', async () => {
    const payload = JSON.stringify({
      queries: [{ queryKey: ['atendimentos'], state: { data: [{ id: 'caso-123', nome: 'Cidadão de teste' }] } }],
    });

    await idbStorage.setItem(CACHE_KEY, payload);

    await expect(idbStorage.getItem(CACHE_KEY)).resolves.toBe(payload);
  });

  it('lê cache legado em texto puro durante a migração suave', async () => {
    await idbStorage.setItem(CACHE_KEY, 'cache inicial cifrado');
    const legado = JSON.stringify({ queries: [], timestamp: 1797960000000 });
    indexedDBMemoria.store(DB_NAME, 'kv').set(CACHE_KEY, legado);

    await expect(idbStorage.getItem(CACHE_KEY)).resolves.toBe(legado);
  });

  it('retorna null para IV inválido ou chave adulterada sem interromper a aplicação', async () => {
    await idbStorage.setItem(CACHE_KEY, JSON.stringify({ dados: 'sensíveis' }));
    const registros = indexedDBMemoria.store(DB_NAME, 'kv');
    const original = registros.get(CACHE_KEY) as {
      version: number;
      iv: ArrayBuffer;
      encryptedPayload: ArrayBuffer;
    };

    registros.set(CACHE_KEY, {
      ...original,
      iv: new ArrayBuffer(4),
    });
    await expect(idbStorage.getItem(CACHE_KEY)).resolves.toBeNull();

    registros.set(CACHE_KEY, original);
    const chaveAdulterada = await webcrypto.subtle.generateKey(
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt'],
    );
    indexedDBMemoria.store(DB_NAME, 'keys').set(CRYPTO_KEY_NAME, chaveAdulterada);

    await expect(idbStorage.getItem(CACHE_KEY)).resolves.toBeNull();
  });

  it('não grava texto puro quando Web Crypto não está disponível', async () => {
    // Inicializa o IndexedDB com o Web Crypto antes de simular um ambiente limitado.
    await idbStorage.setItem(CACHE_KEY, 'cache inicial cifrado');
    indexedDBMemoria.store(DB_NAME, 'kv').delete(CACHE_KEY);

    vi.stubGlobal('crypto', { subtle: undefined });
    await idbStorage.setItem(CACHE_KEY, JSON.stringify({ cpf: '12345678901' }));

    expect(indexedDBMemoria.store(DB_NAME, 'kv').has(CACHE_KEY)).toBe(false);
  });
});
