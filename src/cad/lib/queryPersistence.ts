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
    let resultado: T;
    let requisicaoConcluida = false;
    let finalizada = false;

    const fechar = () => {
      if (finalizada) return;
      finalizada = true;
      banco.close();
    };

    req.onsuccess = () => {
      resultado = req.result;
      requisicaoConcluida = true;
    };
    req.onerror = () => {
      fechar();
      reject(req.error ?? new Error('Falha no IndexedDB.'));
    };
    transacao.oncomplete = () => {
      fechar();
      if (requisicaoConcluida) resolve(resultado!);
      else reject(new Error('A transação do IndexedDB terminou sem concluir a requisição.'));
    };
    transacao.onerror = () => {
      fechar();
      reject(transacao.error ?? new Error('Falha na transação do IndexedDB.'));
    };
    transacao.onabort = () => {
      fechar();
      reject(transacao.error ?? new Error('A transação do IndexedDB foi cancelada.'));
    };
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


export interface ArmazenamentoPersistenciaQuery {
  getItem(chave: string): Promise<string | null>;
  setItem(chave: string, valor: string): Promise<void>;
  removeItem(chave: string): Promise<void>;
}

export interface EstadoPersistenciaQuery {
  epoch: number;
  pausada: boolean;
}

/**
 * Controla gravações persistidas por geração. Uma gravação iniciada por um
 * persister antigo nunca poderá reaparecer depois da limpeza ou de um novo login.
 */
export function criarControlePersistenciaQuery(armazenamento: ArmazenamentoPersistenciaQuery) {
  let estado: EstadoPersistenciaQuery = { epoch: 0, pausada: false };
  let escritasPendentes: Promise<void> = Promise.resolve();
  let pausaEmAndamento: Promise<void> | null = null;
  const ouvintes = new Set<() => void>();

  const publicar = () => {
    for (const ouvinte of ouvintes) ouvinte();
  };

  const ativo = (epoch: number) => !estado.pausada && estado.epoch === epoch;

  const enfileirarEscrita = (epoch: number, operacao: () => Promise<void>): Promise<void> => {
    if (!ativo(epoch)) return Promise.resolve();

    const escrita = escritasPendentes.then(async () => {
      if (!ativo(epoch)) return;
      await operacao();
    });
    escritasPendentes = escrita.catch(() => undefined);
    return escrita;
  };

  return {
    obterEstado(): EstadoPersistenciaQuery {
      return estado;
    },

    assinar(ouvinte: () => void): () => void {
      ouvintes.add(ouvinte);
      return () => ouvintes.delete(ouvinte);
    },

    criarArmazenamento(epoch: number): ArmazenamentoPersistenciaQuery {
      return {
        async getItem(chave) {
          if (!ativo(epoch)) return null;
          const valor = await armazenamento.getItem(chave);
          return ativo(epoch) ? valor : null;
        },
        setItem(chave, valor) {
          return enfileirarEscrita(epoch, () => armazenamento.setItem(chave, valor));
        },
        removeItem(chave) {
          return enfileirarEscrita(epoch, () => armazenamento.removeItem(chave));
        },
      };
    },

    /** Pausa primeiro, aguarda gravações já iniciadas e só então apaga a chave. */
    pausarEExcluir(chave: string, notificar = true): Promise<void> {
      if (pausaEmAndamento) return pausaEmAndamento;

      if (!estado.pausada) {
        estado = { epoch: estado.epoch + 1, pausada: true };
        // No logout completo, não forçamos um render/unmount do provider de cache.
        // O adaptador já bloqueia gravações; o documento será substituído em seguida.
        if (notificar) publicar();
      }

      const exclusao = (async () => {
        await escritasPendentes;
        await armazenamento.removeItem(chave);
      })();
      pausaEmAndamento = exclusao.finally(() => {
        pausaEmAndamento = null;
      });
      return pausaEmAndamento;
    },

    /** Só reativa após a exclusão anterior terminar, evitando apagar cache novo. */
    async retomar(): Promise<void> {
      if (pausaEmAndamento) {
        await pausaEmAndamento.catch(() => undefined);
      }
      // Cada novo SIGNED_IN recebe uma geração própria, mesmo quando não houve
      // pausa anterior. Qualquer gravação pendente da identidade antiga fica obsoleta.
      estado = { epoch: estado.epoch + 1, pausada: false };
      publicar();
    },
  };
}

const CHAVE_CACHE_QUERY = 'CAD_VISITA_QUERY_CACHE_V1';
const controlePersistenciaQuery = criarControlePersistenciaQuery(idbStorage);

export const obterEstadoPersistenciaQuery = () => controlePersistenciaQuery.obterEstado();
export const assinarEstadoPersistenciaQuery = (ouvinte: () => void) =>
  controlePersistenciaQuery.assinar(ouvinte);
export const criarArmazenamentoPersistenciaQuery = (epoch: number) =>
  controlePersistenciaQuery.criarArmazenamento(epoch);
export const pausarPersistenciaQueryEExcluir = (notificar = true) =>
  controlePersistenciaQuery.pausarEExcluir(CHAVE_CACHE_QUERY, notificar);
export const retomarPersistenciaQuery = () => controlePersistenciaQuery.retomar();
