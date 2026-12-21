import {
  parseCadFormDraftPayload,
  type CadFormDraftType,
} from '@/cad/lib/form-drafts';

const DB_NAME = 'cad-visita-form-drafts';
const DB_VERSION = 1;
const STORE_NAME = 'drafts';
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

type PersistedCadLocalFormDraft = CadLocalFormDraft & { version: 1 };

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
      reject(new Error('O armazenamento local seguro não está disponível neste navegador.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME);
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
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const database = await openDatabase();
  return new Promise<T>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, mode);
    const request = action(transaction.objectStore(STORE_NAME));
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
      else reject(new Error('A gravação local terminou sem confirmação.'));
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

export async function loadCadLocalFormDraft(
  organizationId: string,
  userId: string,
  formType: CadFormDraftType,
  draftKey: string,
): Promise<CadLocalFormDraft | null> {
  const storageKey = cadLocalFormDraftStorageKey(organizationId, userId, formType, draftKey);
  const stored = await execute<unknown>('readonly', (store) => store.get(storageKey));
  if (!stored || typeof stored !== 'object') return null;

  const candidate = stored as Partial<PersistedCadLocalFormDraft>;
  const identityMatches = candidate.version === 1
    && candidate.organizationId === organizationId
    && candidate.userId === userId
    && candidate.formType === formType
    && candidate.draftKey === draftKey;

  const expiresAt = typeof candidate.expiresAt === 'string' ? Date.parse(candidate.expiresAt) : Number.NaN;
  const updatedAt = typeof candidate.updatedAt === 'string' ? Date.parse(candidate.updatedAt) : Number.NaN;
  const payload = parseCadFormDraftPayload(formType, candidate.payload);

  if (
    !identityMatches
    || !Number.isFinite(expiresAt)
    || expiresAt <= Date.now()
    || !Number.isFinite(updatedAt)
    || !payload
    || typeof candidate.pending !== 'boolean'
    || !(candidate.revision === null || typeof candidate.revision === 'string')
  ) {
    await execute('readwrite', (store) => store.delete(storageKey));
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
}

export async function saveCadLocalFormDraft(
  input: Omit<CadLocalFormDraft, 'updatedAt' | 'expiresAt'> & {
    updatedAt?: string;
  },
): Promise<void> {
  const payload = parseCadFormDraftPayload(input.formType, input.payload);
  if (!payload) throw new Error('O rascunho local não passou pela validação de segurança.');

  const updatedAt = input.updatedAt ?? new Date().toISOString();
  const storageKey = cadLocalFormDraftStorageKey(
    input.organizationId,
    input.userId,
    input.formType,
    input.draftKey,
  );
  const record: PersistedCadLocalFormDraft = {
    version: 1,
    organizationId: input.organizationId,
    userId: input.userId,
    formType: input.formType,
    draftKey: input.draftKey,
    payload,
    updatedAt,
    expiresAt: new Date(Date.now() + RETENTION_MS).toISOString(),
    revision: input.revision,
    pending: input.pending,
  };

  await execute('readwrite', (store) => store.put(record, storageKey));
}

export async function deleteCadLocalFormDraft(
  organizationId: string,
  userId: string,
  formType: CadFormDraftType,
  draftKey: string,
): Promise<void> {
  const storageKey = cadLocalFormDraftStorageKey(organizationId, userId, formType, draftKey);
  await execute('readwrite', (store) => store.delete(storageKey));
}
