import { inflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { criarArquivoZip, criarBackupMunicipalZip } from './organization-backup-zip';

function lerBlob(blob: Blob): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error ?? new Error('Falha ao ler o Blob no teste.'));
    reader.readAsArrayBuffer(blob);
  });
}

function lerEntradasZip(bytes: Uint8Array): Map<string, string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder();
  const entries = new Map<string, string>();
  let offset = 0;
  while (offset + 30 <= bytes.length && view.getUint32(offset, true) === 0x04034b50) {
    const method = view.getUint16(offset + 8, true);
    const compressedSize = view.getUint32(offset + 18, true);
    const nameLength = view.getUint16(offset + 26, true);
    const extraLength = view.getUint16(offset + 28, true);
    const nameStart = offset + 30;
    const dataStart = nameStart + nameLength + extraLength;
    const name = decoder.decode(bytes.slice(nameStart, nameStart + nameLength));
    const compressed = bytes.slice(dataStart, dataStart + compressedSize);
    const data = method === 8
      ? new Uint8Array(inflateRawSync(Buffer.from(compressed)))
      : method === 0
        ? compressed
        : (() => { throw new Error('Método de compressão ZIP não suportado no teste: ' + method); })();
    entries.set(name, decoder.decode(data));
    offset = dataStart + compressedSize;
  }
  return entries;
}

describe('backup municipal ZIP', () => {
  it('gera cabeçalhos ZIP válidos e mantém nomes UTF-8', async () => {
    const blob = await criarArquivoZip([
      { path: 'metadata/manifest.json', contents: '{"ok":true}' },
      { path: 'data/cidadãos/citizens.json', contents: '[]' },
    ]);
    const bytes = await lerBlob(blob);
    const signature = (at: number) => (bytes[at]! | bytes[at + 1]! << 8 | bytes[at + 2]! << 16 | bytes[at + 3]! << 24) >>> 0;
    expect(signature(0)).toBe(0x04034b50);
    expect(signature(bytes.length - 22)).toBe(0x06054b50);
    const entries = lerEntradasZip(bytes);
    expect(entries.get('metadata/manifest.json')).toBe('{"ok":true}');
    expect(entries.get('data/cidadãos/citizens.json')).toBe('[]');
  });

  it('separa tabelas em pastas e inclui manifesto com contagens', async () => {
    const result = await criarBackupMunicipalZip({
      schema_version: 1,
      organization: { name: 'Teste' },
      data: { citizens: [{ id: '1' }], citizen_addresses: [], citizen_dependents: [], service_cases: [{ id: 'c' }], appointments: [], visits: [], visit_results: [], audit_logs: [] },
    }, 'backup-cadvisita-teste.json');
    expect(result.filename).toBe('backup-cadvisita-teste.zip');
    const entries = lerEntradasZip(await lerBlob(result.blob));
    expect(entries.has('data/cases/service_cases.json')).toBe(true);
    expect(entries.get('metadata/manifest.json')).toContain('"citizens": 1');
  });
});
