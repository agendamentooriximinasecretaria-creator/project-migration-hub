/**
 * Gera uma chave estável por tentativa de gravação. O UUID também será a PK
 * do registro criado para permitir recuperar o mesmo resultado após um timeout.
 */
export function novoIdempotencyKey(): string {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') return cryptoApi.randomUUID();
  const bytes = new Uint8Array(16);
  if (cryptoApi && typeof cryptoApi.getRandomValues === 'function') cryptoApi.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** UUID determinístico para itens persistidos pela fila antes da chave explícita. */
export function idempotencyKeyFromOperationId(operationId: string): string {
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (uuidPattern.test(operationId)) return operationId;
  const hashes = [2166136261, 2246822519, 3266489917, 668265263];
  const multipliers = [16777619, 3266489917, 668265263, 374761393];
  for (let i = 0; i < operationId.length; i += 1) {
    const code = operationId.charCodeAt(i);
    for (let j = 0; j < hashes.length; j += 1) {
      hashes[j] = Math.imul(hashes[j]! ^ (code + i + j * 31), multipliers[j]!);
    }
  }
  const chars = hashes.map((value) => (value >>> 0).toString(16).padStart(8, '0')).join('').split('');
  chars[12] = '5';
  chars[16] = ((parseInt(chars[16]!, 16) & 0x3) | 0x8).toString(16);
  const uuid = chars.join('');
  return `${uuid.slice(0, 8)}-${uuid.slice(8, 12)}-${uuid.slice(12, 16)}-${uuid.slice(16, 20)}-${uuid.slice(20)}`;
}
