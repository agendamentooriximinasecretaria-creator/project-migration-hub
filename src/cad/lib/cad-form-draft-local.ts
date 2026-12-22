import {
  parseCadFormDraftPayload,
  type CadFormDraftType,
} from '@/cad/lib/form-drafts';

const DB_NAME = 'cad-visita-form-drafts';
const DB_VERSION = 3;
const DRAFT_STORE = 'drafts';
const KEY_STORE = 'keys';
const QUARANTINE_STORE = 'cad_offline_quarantine';
const RETENTION_MS = 14 * 24 * 60 * 60 * 1000;

export type CadLocalFormDraft = {
  organizationId: string;
  userId: string;
  formType: CadFormDraftType;
  draftKey: string;
  payload: unknown;
  updatedAt: string;
  expiresAt: string;
  revision: string | null;
  pending: boolean;
};

type PersistedCadLocalFormDraft = Omit<CadLocalFormDraft, 'payload'> & {
  version: 1;
  iv: ArrayBuffer;
  encryptedPayload: ArrayBuffer;
};

export function cadLocalFormDraftStorageKey(
  organizationId: string,
  userId: string,
  formType: CadFormDraftType,
  draftKey: string,
): string {
  return `cad_draft_${organizationId}_${userId}_${formType}_${encodeURIComponent(draftKey)}`;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('O armazenamento local não está disponível neste navegador.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(DRAFT_STORE)) {
        request.result.createObjectStore(DRAFT_STORE);
      }
      if (!request.result.objectStoreNames.contains(KEY_STORE)) {
        request.result.createObjectStore(KEY_STORE);
      }
      if (!request.result.objectStoreNames.contains('outbox')) {
        request.result.createObjectStore('outbox');
      }
      if (!request.result.objectStoreNames.contains(QUARANTINE_STORE)) {
        request.result.createObjectStore(QUARANTINE_STORE);
      }
    };
    request.onsuccess = () => {
      const database = request.result;
      database.onversionchange = () => database.close();
      resolve(database);
    };
    request.onerror = () => reject(request.error ?? new Error('Não foi possível abrir o armazenamento local.'));
    request.onblocked = () => reject(new Error('O armazenamento local está ocupado por outra aba.'));
  });
}

async function execute<T>(
  storeName: string,
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const database = await openDatabase();
  return new Promise<T>((resolve, reject) => {
    const transaction = database.transaction(storeName, mode);
    const request = action(transaction.objectStore(storeName));
    let result: T;
    let requestCompleted = false;
    let settled = false;

    const close = () => {
      if (settled) return;
      settled = true;
      database.close();
    };

    request.onsuccess = () => {
      result = request.result;
      requestCompleted = true;
    };
    request.onerror = () => {
      close();
      reject(request.error ?? new Error('Falha ao acessar o rascunho local.'));
    };
    transaction.oncomplete = () => {
      close();
      if (requestCompleted) resolve(result!);
      else reject(new Error('A transação local terminou sem confirmação.'));
    };
    transaction.onerror = () => {
      close();
      reject(transaction.error ?? new Error('Falha na transação do rascunho local.'));
    };
    transaction.onabort = () => {
      close();
      reject(transaction.error ?? new Error('A transação do rascunho local foi cancelada.'));
    };
  });
}

function keyName(organizationId: string, userId: string): string {
  return `cad_draft_key_${organizationId}_${userId}`;
}

async function obterChaveExistente(organizationId: string, userId: string): Promise<CryptoKey | null> {
  const key = await execute<unknown>(KEY_STORE, 'readonly', (store) => store.get(keyName(organizationId, userId)));
  return typeof CryptoKey !== 'undefined' && key instanceof CryptoKey ? key : null;
}

export async function getOrCreateCadLocalEncryptionKey(organizationId: string, userId: string): Promise<CryptoKey> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('Este navegador não oferece criptografia local segura para rascunhos.');
  }

  const existing = await obterChaveExistente(organizationId, userId);
  if (existing) return existing;

  const generated = await crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );

  try {
    await execute(KEY_STORE, 'readwrite', (store) => store.add(generated, keyName(organizationId, userId)));
    return generated;
  } catch {
    // Outra aba pode ter criado a mesma chave simultaneamente.
    const createdByOtherTab = await obterChaveExistente(organizationId, userId);
    if (createdByOtherTab) return createdByOtherTab;
    throw new Error('Não foi possível proteger o rascunho com criptografia local.');
  }
}

export async function loadCadLocalFormDraft(
  organizationId: string,
  userId: string,
  formType: CadFormDraftType,
  draftKey: string,
): Promise<CadLocalFormDraft | null> {
  const storageKey = cadLocalFormDraftStorageKey(organizationId, userId, formType, draftKey);
  const stored = await execute<unknown>(DRAFT_STORE, 'readonly', (store) => store.get(storageKey));
  if (!stored || typeof stored !== 'object') return null;

  const candidate = stored as Partial<PersistedCadLocalFormDraft>;
  const identityMatches = candidate.version === 1
    && candidate.organizationId === organizationId
    && candidate.userId === userId
    && candidate.formType === formType
    && candidate.draftKey === draftKey;
  const expiresAt = typeof candidate.expiresAt === 'string' ? Date.parse(candidate.expiresAt) : Number.NaN;
  const updatedAt = typeof candidate.updatedAt === 'string' ? Date.parse(candidate.updatedAt) : Number.NaN;
  const iv = candidate.iv;
  const encryptedPayload = candidate.encryptedPayload;

  if (
    !identityMatches
    || !Number.isFinite(expiresAt)
    || expiresAt <= Date.now()
    || !Number.isFinite(updatedAt)
    || typeof candidate.pending !== 'boolean'
    || !(candidate.revision === null || typeof candidate.revision === 'string')
    || !(iv instanceof ArrayBuffer)
    || !(encryptedPayload instanceof ArrayBuffer)
  ) {
    await execute(DRAFT_STORE, 'readwrite', (store) => store.delete(storageKey));
    return null;
  }

  try {
    const key = await obterChaveExistente(organizationId, userId);
    if (!key || typeof crypto === 'undefined' || !crypto.subtle) {
      await execute(DRAFT_STORE, 'readwrite', (store) => store.delete(storageKey));
      return null;
    }

    const plaintext = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv,
        additionalData: new TextEncoder().encode(storageKey),
      },
      key,
      encryptedPayload,
    );
    const rawPayload: unknown = JSON.parse(new TextDecoder().decode(plaintext));
    const payload = parseCadFormDraftPayload(formType, rawPayload);
    if (!payload) {
      await execute(DRAFT_STORE, 'readwrite', (store) => store.delete(storageKey));
      return null;
    }

    return {
      organizationId,
      userId,
      formType,
      draftKey,
      payload,
      updatedAt: candidate.updatedAt!,
      expiresAt: candidate.expiresAt!,
      revision: candidate.revision!,
      pending: candidate.pending!,
    };
  } catch {
    // Dados corrompidos ou chave inválida não são devolvidos ao formulário.
    await execute(DRAFT_STORE, 'readwrite', (store) => store.delete(storageKey));
    return null;
  }
}

export async function saveCadLocalFormDraft(
  input: Omit<CadLocalFormDraft, 'updatedAt' | 'expiresAt'> & {
    updatedAt?: string;
  },
): Promise<void> {
  const payload = parseCadFormDraftPayload(input.formType, input.payload);
  if (!payload) throw new Error('O rascunho local não passou pela validação de segurança.');

  const key = await getOrCreateCadLocalEncryptionKey(input.organizationId, input.userId);
  const updatedAt = input.updatedAt ?? new Date().toISOString();
  const storageKey = cadLocalFormDraftStorageKey(
    input.organizationId,
    input.userId,
    input.formType,
    input.draftKey,
  );
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encryptedPayload = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv,
      additionalData: new TextEncoder().encode(storageKey),
    },
    key,
    new TextEncoder().encode(JSON.stringify(payload)),
  );

  const record: PersistedCadLocalFormDraft = {
    version: 1,
    organizationId: input.organizationId,
    userId: input.userId,
    formType: input.formType,
    draftKey: input.draftKey,
    updatedAt,
    expiresAt: new Date(Date.now() + RETENTION_MS).toISOString(),
    revision: input.revision,
    pending: input.pending,
    iv: iv.buffer as ArrayBuffer,
    encryptedPayload,
  };

  await execute(DRAFT_STORE, 'readwrite', (store) => store.put(record, storageKey));
}

export async function deleteCadLocalFormDraft(
  organizationId: string,
  userId: string,
  formType: CadFormDraftType,
  draftKey: string,
): Promise<void> {
  const storageKey = cadLocalFormDraftStorageKey(organizationId, userId, formType, draftKey);
  await execute(DRAFT_STORE, 'readwrite', (store) => store.delete(storageKey));
}
