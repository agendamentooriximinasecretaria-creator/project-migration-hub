/* Armazenamento assíncrono em IndexedDB para persistir o cache do TanStack Query. */

const DB_NAME = 'cad-visita-cache';
const STORE = 'kv';

function abrirBanco(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB indisponível.'));
      return;
    }
    const requisicao = indexedDB.open(DB_NAME, 1);
    requisicao.onupgradeneeded = () => {
      if (!requisicao.result.objectStoreNames.contains(STORE)) {
        requisicao.result.createObjectStore(STORE);
      }
    };
    requisicao.onsuccess = () => resolve(requisicao.result);
    requisicao.onerror = () => reject(requisicao.error ?? new Error('Falha ao abrir IndexedDB.'));
  });
}

async function comStore<T>(modo: IDBTransactionMode, acao: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const banco = await abrirBanco();
  return new Promise<T>((resolve, reject) => {
    const transacao = banco.transaction(STORE, modo);
    const req = acao(transacao.objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Falha no IndexedDB.'));
    transacao.oncomplete = () => banco.close();
  });
}

export const idbStorage = {
  async getItem(chave: string): Promise<string | null> {
    try {
      if (typeof indexedDB === 'undefined') return null;
      const valor = await comStore<unknown>('readonly', (store) => store.get(chave));
      return typeof valor === 'string' ? valor : null;
    } catch {
      return null;
    }
  },
  async setItem(chave: string, valor: string): Promise<void> {
    try {
      if (typeof indexedDB === 'undefined') return;
      await comStore('readwrite', (store) => store.put(valor, chave));
    } catch {
      // sem IndexedDB (modo privado restrito): funciona só em memória
    }
  },
  async removeItem(chave: string): Promise<void> {
    try {
      if (typeof indexedDB === 'undefined') return;
      await comStore('readwrite', (store) => store.delete(chave));
    } catch {
      // ignora
    }
  },
  async clear(): Promise<void> {
    if (typeof indexedDB === 'undefined') return;
    await comStore('readwrite', (store) => store.clear());
  },
};
