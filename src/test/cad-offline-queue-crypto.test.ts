import { webcrypto } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  decryptCadOfflineQueuePayloadWithKey,
  encryptCadOfflineQueuePayloadWithKey,
} from '@/cad/lib/cad-offline-queue-storage';

describe('criptografia AES-GCM da fila offline', () => {
  it('cifra o conteúdo sensível e restaura o mesmo payload', async () => {
    vi.stubGlobal('crypto', webcrypto);
    const key = await webcrypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    const payload = {
      tipo: 'createCitizen',
      payload: { full_name: 'Pessoa confidencial', cpf: '12345678901', phone: '93999990000' },
    };
    const encrypted = await encryptCadOfflineQueuePayloadWithKey(key, 'tenant:user:operation', payload);
    const ciphertextText = new TextDecoder().decode(encrypted.encryptedPayload);
    expect(ciphertextText).not.toContain('Pessoa confidencial');
    expect(ciphertextText).not.toContain('12345678901');

    const restored = await decryptCadOfflineQueuePayloadWithKey(
      key,
      'tenant:user:operation',
      encrypted.iv,
      encrypted.encryptedPayload,
    );
    expect(restored).toEqual(payload);
    vi.unstubAllGlobals();
  });

  it('não decifra a operação quando o escopo autenticado muda', async () => {
    vi.stubGlobal('crypto', webcrypto);
    const key = await webcrypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    const encrypted = await encryptCadOfflineQueuePayloadWithKey(key, 'tenant-a:user-a:operation', {
      full_name: 'Pessoa do município A',
    });
    await expect(decryptCadOfflineQueuePayloadWithKey(
      key,
      'tenant-b:user-b:operation',
      encrypted.iv,
      encrypted.encryptedPayload,
    )).rejects.toThrow();
    vi.unstubAllGlobals();
  });
});
