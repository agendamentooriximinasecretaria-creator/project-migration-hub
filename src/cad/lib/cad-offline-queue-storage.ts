import { getOrCreateCadLocalEncryptionKey } from '@/cad/lib/cad-form-draft-local';

const DB_NAME = 'cad-visita-form-drafts';
const DB_VERSION = 3;
const OUTBOX_STORE = 'outbox';
const QUARANTINE_STORE = 'cad_offline_quarantine';

export type CadOfflineQueueScope = {
  userId: string;
  organizationId: string;
};

export type CadOfflineQueueRecord = {
  storageKey: string;
  userId: string;
  organizationId: string;
  operationId: string;
  createdAt: string;
  version: 1;
  iv: ArrayBuffer;
  encryptedPayload: ArrayBuffer;
};

export type CadOfflineQuarantineRecord = {
  storageKey: string;
  userId: string;
  organizationId: string;
  operationId: string;
  failedAt: string;
  version: 1;
  iv: ArrayBuffer;
  encryptedPayload: ArrayBuffer;
};

function storageKey(scope: CadOfflineQueueScope, operationId: string): string {
  return `cad_outbox_${scope.organizationId}_${scope.userId}_${operationId}`;
}

function quarantineStorageKey(scope: CadOfflineQueueScope, operationId: string): string {
  return `cad_offline_quarantine_${scope.organizationId}_${scope.userId}_${operationId}`;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('O armazenamento offline seguro não está disponível neste navegador.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains('drafts')) request.result.createObjectStore('drafts');
      if (!request.result.objectStoreNames.contains('keys')) request.result.createObjectStore('keys');
      if (!request.result.objectStoreNames.contains(OUTBOX_STORE)) request.result.createObjectStore(OUTBOX_STORE);
      if (!request.result.objectStoreNames.contains(QUARANTINE_STORE)) request.result.createObjectStore(QUARANTINE_STORE);
    };
    request.onsuccess = () => {
      const database = request.result;
      database.onversionchange = () => database.close();
      resolve(database);
    };
    request.onerror = () => reject(request.error ?? new Error('Não foi possível abrir a fila offline segura.'));
    request.onblocked = () => reject(new Error('O armazenamento offline está ocupado por outra aba.'));
  });
}

async function execute<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
  storeName: string = OUTBOX_STORE,
): Promise<T> {
  const database = await openDatabase();
  return new Promise<T>((resolve, reject) => {
    const transaction = database.transaction(storeName, mode);
    const request = action(transaction.objectStore(OUTBOX_STORE));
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
      reject(request.error ?? new Error('Falha ao acessar a fila offline criptografada.'));
    };
    transaction.oncomplete = () => {
      close();
      if (requestCompleted) resolve(result!);
      else reject(new Error('A transação da fila offline terminou sem confirmação.'));
    };
    transaction.onerror = () => {
      close();
      reject(transaction.error ?? new Error('Falha na transação da fila offline.'));
    };
    transaction.onabort = () => {
      close();
      reject(transaction.error ?? new Error('A transação da fila offline foi cancelada.'));
    };
  });
}

export async function encryptCadOfflineQueuePayloadWithKey(
  key: CryptoKey,
  aad: string,
  payload: unknown,
): Promise<{ iv: ArrayBuffer; encryptedPayload: ArrayBuffer }> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('Este navegador não oferece criptografia local segura para a fila offline.');
  }
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encryptedPayload = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(aad) },
    key,
    new TextEncoder().encode(JSON.stringify(payload)),
  );
  return { iv: iv.buffer as ArrayBuffer, encryptedPayload };
}

export async function decryptCadOfflineQueuePayloadWithKey(
  key: CryptoKey,
  aad: string,
  iv: ArrayBuffer,
  encryptedPayload: ArrayBuffer,
): Promise<unknown> {
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(aad) },
    key,
    encryptedPayload,
  );
  return JSON.parse(new TextDecoder().decode(plaintext)) as unknown;
}

export async function encryptCadOfflineQueuePayload(
  scope: CadOfflineQueueScope,
  operationId: string,
  payload: unknown,
): Promise<CadOfflineQueueRecord> {
  if (!operationId.trim()) throw new Error('A operação offline precisa de um identificador.');
  const key = await getOrCreateCadLocalEncryptionKey(scope.organizationId, scope.userId);
  const keyForRecord = storageKey(scope, operationId);
  const encrypted = await encryptCadOfflineQueuePayloadWithKey(key, keyForRecord, payload);
  return {
    storageKey: keyForRecord,
    userId: scope.userId,
    organizationId: scope.organizationId,
    operationId,
    createdAt: new Date().toISOString(),
    version: 1,
    ...encrypted,
  };
}

export async function decryptCadOfflineQueueRecord(record: CadOfflineQueueRecord): Promise<unknown> {
  if (
    record.version !== 1
    || !(record.iv instanceof ArrayBuffer)
    || !(record.encryptedPayload instanceof ArrayBuffer)
    || record.storageKey !== storageKey(
      { userId: record.userId, organizationId: record.organizationId },
      record.operationId,
    )
  ) {
    throw new Error('Registro da fila offline inválido ou com escopo inconsistente.');
  }
  const key = await getOrCreateCadLocalEncryptionKey(record.organizationId, record.userId);
  return decryptCadOfflineQueuePayloadWithKey(key, record.storageKey, record.iv, record.encryptedPayload);
}

export async function saveCadOfflineQueueOperation(
  scope: CadOfflineQueueScope,
  operationId: string,
  payload: unknown,
): Promise<void> {
  const record = await encryptCadOfflineQueuePayload(scope, operationId, payload);
  await execute('readwrite', (store) => store.put(record, record.storageKey));
}

export async function loadCadOfflineQueueOperations(scope: CadOfflineQueueScope): Promise<unknown[]> {
  const records = await execute<unknown[]>('readonly', (store) => store.getAll());
  if (!Array.isArray(records)) throw new Error('A fila offline criptografada está em formato inválido.');
  const scoped = records.filter((record): record is CadOfflineQueueRecord => (
    Boolean(record)
    && typeof record === 'object'
    && (record as CadOfflineQueueRecord).organizationId === scope.organizationId
    && (record as CadOfflineQueueRecord).userId === scope.userId
  ));
  const operations: unknown[] = [];
  for (const record of scoped) operations.push(await decryptCadOfflineQueueRecord(record));
  return operations;
}

export async function deleteCadOfflineQueueOperations(
  scope: CadOfflineQueueScope,
  operationIds: string[],
): Promise<void> {
  if (operationIds.length === 0) return;
  const database = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(OUTBOX_STORE, 'readwrite');
    const store = transaction.objectStore(OUTBOX_STORE);
    operationIds.forEach((operationId) => store.delete(storageKey(scope, operationId)));
    transaction.oncomplete = () => { database.close(); resolve(); };
    transaction.onerror = () => { database.close(); reject(transaction.error ?? new Error('Não foi possível concluir a limpeza da fila offline.')); };
    transaction.onabort = () => { database.close(); reject(transaction.error ?? new Error('A limpeza da fila offline foi cancelada.')); };
  });
}

export async function clearCadOfflineQueueScope(scope: CadOfflineQueueScope): Promise<void> {
  const database = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(OUTBOX_STORE, 'readwrite');
    const store = transaction.objectStore(OUTBOX_STORE);
    const request = store.getAll();
    request.onsuccess = () => {
      for (const item of request.result as CadOfflineQueueRecord[]) {
        if (item.userId === scope.userId && item.organizationId === scope.organizationId) {
          store.delete(item.storageKey);
        }
      }
    };
    transaction.oncomplete = () => { database.close(); resolve(); };
    transaction.onerror = () => { database.close(); reject(transaction.error ?? new Error('Não foi possível limpar a fila offline desta conta.')); };
    transaction.onabort = () => { database.close(); reject(transaction.error ?? new Error('A limpeza da fila offline foi cancelada.')); };
  });
}

export async function saveCadOfflineQuarantineOperation(
  scope: CadOfflineQueueScope,
  operationId: string,
  payload: unknown,
): Promise<void> {
  if (!operationId.trim()) throw new Error('A operação em quarentena precisa de um identificador.');
  const key = await getOrCreateCadLocalEncryptionKey(scope.organizationId, scope.userId);
  const aad = quarantineStorageKey(scope, operationId);
  const encrypted = await encryptCadOfflineQueuePayloadWithKey(key, aad, payload);
  const record: CadOfflineQuarantineRecord = {
    storageKey: aad,
    userId: scope.userId,
    organizationId: scope.organizationId,
    operationId,
    failedAt: new Date().toISOString(),
    version: 1,
    ...encrypted,
  };
  await execute('readwrite', (store) => store.put(record, record.storageKey), QUARANTINE_STORE);
}

export async function loadCadOfflineQuarantineOperations(scope: CadOfflineQueueScope): Promise<unknown[]> {
  const records = await execute<unknown[]>('readonly', (store) => store.getAll(), QUARANTINE_STORE);
  if (!Array.isArray(records)) throw new Error('A quarentena offline criptografada está em formato inválido.');
  const scoped = records.filter((record): record is CadOfflineQuarantineRecord => (
    Boolean(record)
    && typeof record === 'object'
    && (record as CadOfflineQuarantineRecord).organizationId === scope.organizationId
    && (record as CadOfflineQuarantineRecord).userId === scope.userId
    && (record as CadOfflineQuarantineRecord).version === 1
    && (record as CadOfflineQuarantineRecord).storageKey === quarantineStorageKey(
      scope,
      (record as CadOfflineQuarantineRecord).operationId,
    )
  ));

  const key = await getOrCreateCadLocalEncryptionKey(scope.organizationId, scope.userId);
  const operations: unknown[] = [];
  for (const record of scoped) {
    const plaintext = await decryptCadOfflineQueuePayloadWithKey(
      key,
      record.storageKey,
      record.iv,
      record.encryptedPayload,
    );
    operations.push(plaintext);
  }
  return operations;
}

export async function deleteCadOfflineQuarantineOperations(
  scope: CadOfflineQueueScope,
  operationIds: string[],
): Promise<void> {
  if (operationIds.length === 0) return;
  await execute('readwrite', (store) => {
    operationIds.forEach((operationId) => store.delete(quarantineStorageKey(scope, operationId)));
    return store.getAll();
  }, QUARANTINE_STORE);
}
