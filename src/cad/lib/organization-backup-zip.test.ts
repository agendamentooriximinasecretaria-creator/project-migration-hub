import { describe, expect, it } from 'vitest';
import { criarArquivoZip, criarBackupMunicipalZip } from './organization-backup-zip';

describe('backup municipal ZIP', () => {
  it('gera cabeçalhos ZIP válidos e mantém nomes UTF-8', async () => {
    const blob = await criarArquivoZip([{ path: 'metadata/manifest.json', contents: '{"ok":true}' }, { path: 'data/cidadãos/citizens.json', contents: '[]' }]);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const signature = (at: number) => (bytes[at] | bytes[at + 1] << 8 | bytes[at + 2] << 16 | bytes[at + 3] << 24) >>> 0;
    expect(signature(0)).toBe(0x04034b50);
    expect(signature(bytes.length - 22)).toBe(0x06054b50);
    const text = new TextDecoder().decode(bytes);
    expect(text).toContain('metadata/manifest.json');
    expect(text).toContain('data/cidadãos/citizens.json');
  });
  it('separa tabelas em pastas e inclui manifesto com contagens', async () => {
    const result = await criarBackupMunicipalZip({ schema_version: 1, organization: { name: 'Teste' }, data: { citizens: [{ id: '1' }], citizen_addresses: [], citizen_dependents: [], service_cases: [{ id: 'c' }], appointments: [], visits: [], visit_results: [], audit_logs: [] } }, 'backup-cadvisita-teste.json');
    expect(result.filename).toBe('backup-cadvisita-teste.zip');
    const text = new TextDecoder().decode(new Uint8Array(await result.blob.arrayBuffer()));
    expect(text).toContain('data/cases/service_cases.json');
    expect(text).toContain('"citizens": 1');
  });
});
