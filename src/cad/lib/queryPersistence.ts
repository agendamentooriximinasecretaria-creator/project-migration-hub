/* Armazenamento assíncrono em IndexedDB para persistir o cache do TanStack Query. */

const DB_NAME = 'cad-visita-cache';
const DB_VERSION = 2;
const STORE = 'kv';
const KEY_STORE = 'keys';
const CACHE_KEY_NAME = 'CAD_VISITA_QUERY_CACHE_AES_GCM_KEY_V1';

type RegistroCacheCriptografado = {
  version: 1;
  iv: ArrayBuffer;
  encryptedPayload: ArrayBuffer;
};

function obterSubtleCrypto(): SubtleCrypto | null {
  if (typeof globalThis.crypto === 'undefined' || !globalThis.crypto.subtle) return null;
  return globalThis.crypto.subtle;
}

function ehChaveAESGCM(valor: unknown): valor is CryptoKey {
  if (!valor || typeof valor !== 'object') return false;
  const chave = valor as CryptoKey;
  return chave.type === 'secret'
    && chave.extractable === false
    && chave.algorithm?.name === 'AES-GCM'
    && chave.usages.includes('encrypt')
    && chave.usages.includes('decrypt');
}

function abrirBanco(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB indisponível.'));
      return;
    }

    const requisicao = indexedDB.open(DB_NAME, DB_VERSION);
    requisicao.onupgradeneeded = () => {
      if (!requisicao.result.objectStoreNames.contains(STORE)) {
        requisicao.result.createObjectStore(STORE);
      }
      if (!requisicao.result.objectStoreNames.contains(KEY_STORE)) {
        requisicao.result.createObjectStore(KEY_STORE);
      }
    };
    requisicao.onsuccess = () => {
      const banco = requisicao.result;
      banco.onversionchange = () => banco.close();
      resolve(banco);
    };
    requisicao.onerror = () => reject(requisicao.error ?? new Error('Falha ao abrir IndexedDB.'));
    requisicao.onblocked = () => reject(new Error('O armazenamento do cache está ocupado por outra aba.'));
  });
}

async function comStore<T>(
  nomeStore: string,
  modo: IDBTransactionMode,
  acao: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const banco = await abrirBanco();
  return new Promise<T>((resolve, reject) => {
    let transacao: IDBTransaction;
    let requisicao: IDBRequest<T>;

    try {
      transacao = banco.transaction(nomeStore, modo);
      requisicao = acao(transacao.objectStore(nomeStore));
    } catch (erro) {
      banco.close();
      reject(erro);
      return;
    }

    let resultado: T;
    let requisicaoConcluida = false;
    let finalizada = false;

    const fechar = () => {
      if (finalizada) return;
      finalizada = true;
      banco.close();
    };

    requisicao.onsuccess = () => {
      resultado = requisicao.result;
      requisicaoConcluida = true;
    };
    requisicao.onerror = () => {
      fechar();
      reject(requisicao.error ?? new Error('Falha no IndexedDB.'));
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

async function lerChaveCache(): Promise<CryptoKey | null> {
  const valor = await comStore<unknown>(KEY_STORE, 'readonly', (store) => store.get(CACHE_KEY_NAME));
  return ehChaveAESGCM(valor) ? valor : null;
}

async function obterOuCriarChaveCache(): Promise<CryptoKey | null> {
  const subtle = obterSubtleCrypto();
  if (!subtle) return null;

  const existente = await lerChaveCache();
  if (existente) return existente;

  const gerada = await subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );

  try {
    // add() é atômico para a chave fixa: duas abas concorrentes não sobrescrevem
    // uma à outra com chaves diferentes.
    await comStore(KEY_STORE, 'readwrite', (store) => store.add(gerada, CACHE_KEY_NAME));
    return gerada;
  } catch {
    // Outra aba pode ter criado a chave entre a leitura e o add().
    const criadaEmOutraAba = await lerChaveCache();
    if (criadaEmOutraAba) return criadaEmOutraAba;
    throw new Error('Não foi possível criar a chave de criptografia do cache.');
  }
}

function ehArrayBuffer(valor: unknown): valor is ArrayBuffer {
  // ArrayBuffers podem atravessar realms (por exemplo, Web Crypto em ambientes de teste).
  return Object.prototype.toString.call(valor) === '[object ArrayBuffer]'
    && typeof (valor as ArrayBuffer).byteLength === 'number';
}

function ehRegistroCriptografado(valor: unknown): valor is RegistroCacheCriptografado {
  if (!valor || typeof valor !== 'object') return false;
  const registro = valor as Partial<RegistroCacheCriptografado>;
  return registro.version === 1
    && ehArrayBuffer(registro.iv)
    && registro.iv.byteLength === 12
    && ehArrayBuffer(registro.encryptedPayload)
    && registro.encryptedPayload.byteLength >= 16;
}

export const idbStorage = {
  async getItem(chave: string): Promise<string | null> {
    try {
      if (typeof indexedDB === 'undefined') return null;
      const valor = await comStore<unknown>(STORE, 'readonly', (store) => store.get(chave));

      // Compatibilidade com cache legado em texto puro. O persister poderá
      // regravar o conteúdo cifrado no próximo ciclo de persistência.
      if (typeof valor === 'string') return valor;
      if (!ehRegistroCriptografado(valor)) return null;

      const subtle = obterSubtleCrypto();
      if (!subtle) return null;

      const chaveCriptografica = await obterOuCriarChaveCache();
      if (!chaveCriptografica) return null;

      const plaintext = await subtle.decrypt(
        { name: 'AES-GCM', iv: valor.iv },
        chaveCriptografica,
        valor.encryptedPayload,
      );
      return new TextDecoder().decode(plaintext);
    } catch {
      // Cache corrompido, chave inválida ou ambiente sem Web Crypto não bloqueia o boot.
      return null;
    }
  },

  async setItem(chave: string, valor: string): Promise<void> {
    try {
      if (typeof indexedDB === 'undefined') return;
      const subtle = obterSubtleCrypto();
      // Sem Web Crypto, não voltamos a gravar dados pessoais em texto puro.
      if (!subtle) return;

      const chaveCriptografica = await obterOuCriarChaveCache();
      if (!chaveCriptografica) return;

      const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
      const encryptedPayload = await subtle.encrypt(
        { name: 'AES-GCM', iv },
        chaveCriptografica,
        new TextEncoder().encode(valor),
      );
      const registro: RegistroCacheCriptografado = {
        version: 1,
        iv: iv.buffer as ArrayBuffer,
        encryptedPayload,
      };
      await comStore(STORE, 'readwrite', (store) => store.put(registro, chave));
    } catch {
      // Sem IndexedDB/Web Crypto disponível: cache persistente desativado com segurança.
    }
  },

  async removeItem(chave: string): Promise<void> {
    try {
      if (typeof indexedDB === 'undefined') return;
      await comStore(STORE, 'readwrite', (store) => store.delete(chave));
    } catch {
      // ignora
    }
  },

  async clear(): Promise<void> {
    if (typeof indexedDB === 'undefined') return;
    // A chave criptográfica permanece no store separado; somente o cache é removido.
    await comStore(STORE, 'readwrite', (store) => store.clear());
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
