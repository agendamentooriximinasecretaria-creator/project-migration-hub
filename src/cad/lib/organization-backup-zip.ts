type ZipFileInput = { path: string; contents: string };
type PreparedZipFile = { name: Uint8Array; data: Uint8Array; compressed: Uint8Array; method: number; crc: number; dosTime: number; dosDate: number; offset: number };

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function dosTimestamp(date: Date) {
  const year = Math.min(2107, Math.max(1980, date.getFullYear()));
  return { dosTime: (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2), dosDate: ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate() };
}
function write16(view: DataView, offset: number, value: number) { view.setUint16(offset, value, true); }
function write32(view: DataView, offset: number, value: number) { view.setUint32(offset, value >>> 0, true); }

async function deflateRaw(data: Uint8Array): Promise<{ bytes: Uint8Array; method: number }> {
  if (typeof CompressionStream === 'undefined') return { bytes: data, method: 0 };
  try {
    const stream = new Blob([data.slice().buffer as ArrayBuffer]).stream().pipeThrough(new CompressionStream('deflate-raw' as CompressionFormat));
    const packed = new Uint8Array(await new Response(stream).arrayBuffer());
    return packed.length < data.length ? { bytes: packed, method: 8 } : { bytes: data, method: 0 };
  } catch {
    return { bytes: data, method: 0 };
  }
}

export async function criarArquivoZip(files: ZipFileInput[], timestamp = new Date()): Promise<Blob> {
  if (files.length > 65_535) throw new Error('O backup contém arquivos demais para este formato ZIP.');
  const encoder = new TextEncoder();
  const time = dosTimestamp(timestamp);
  const prepared: PreparedZipFile[] = [];
  for (const file of files) {
    const path = file.path.replace(/^\/+/, '');
    if (!path || path.split('/').some((part) => part === '..')) throw new Error('Caminho inválido no backup.');
    const name = encoder.encode(path);
    const data = encoder.encode(file.contents);
    const packed = await deflateRaw(data);
    prepared.push({ name, data, compressed: packed.bytes, method: packed.method, crc: crc32(data), dosTime: time.dosTime, dosDate: time.dosDate, offset: 0 });
  }

  const localParts: Uint8Array[] = [];
  let offset = 0;
  for (const file of prepared) {
    file.offset = offset;
    const header = new Uint8Array(30 + file.name.length);
    const view = new DataView(header.buffer);
    write32(view, 0, 0x04034b50); write16(view, 4, 20); write16(view, 6, 0x0800);
    write16(view, 8, file.method); write16(view, 10, file.dosTime); write16(view, 12, file.dosDate);
    write32(view, 14, file.crc); write32(view, 18, file.compressed.length); write32(view, 22, file.data.length);
    write16(view, 26, file.name.length); write16(view, 28, 0); header.set(file.name, 30);
    localParts.push(header, file.compressed);
    offset += header.length + file.compressed.length;
  }

  const centralParts: Uint8Array[] = [];
  let centralSize = 0;
  for (const file of prepared) {
    const header = new Uint8Array(46 + file.name.length);
    const view = new DataView(header.buffer);
    write32(view, 0, 0x02014b50); write16(view, 4, 20); write16(view, 6, 20);
    write16(view, 8, 0x0800); write16(view, 10, file.method); write16(view, 12, file.dosTime); write16(view, 14, file.dosDate);
    write32(view, 16, file.crc); write32(view, 20, file.compressed.length); write32(view, 24, file.data.length);
    write16(view, 28, file.name.length); write16(view, 30, 0); write16(view, 32, 0); write16(view, 34, 0); write16(view, 36, 0);
    write32(view, 38, 0); write32(view, 42, file.offset); header.set(file.name, 46);
    centralParts.push(header); centralSize += header.length;
  }

  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);
  write32(endView, 0, 0x06054b50); write16(endView, 4, 0); write16(endView, 6, 0);
  write16(endView, 8, prepared.length); write16(endView, 10, prepared.length);
  write32(endView, 12, centralSize); write32(endView, 16, offset); write16(endView, 20, 0);
  if (offset + centralSize + end.length > 0xffffffff) throw new Error('O backup excedeu 4 GB.');
  const blobParts: BlobPart[] = [...localParts, ...centralParts, end].map((part) => part.slice().buffer as ArrayBuffer);
  return new Blob(blobParts, { type: 'application/zip' });
}

export async function criarBackupMunicipalZip(backup: Record<string, unknown>, jsonFilename: string): Promise<{ filename: string; blob: Blob }> {
  const dataValue = backup['data'];
  const organizationValue = backup['organization'];
  const data = (dataValue && typeof dataValue === 'object' ? dataValue : {}) as Record<string, unknown>;
  const organization = (organizationValue && typeof organizationValue === 'object' ? organizationValue : {}) as Record<string, unknown>;
  const rows = (key: string) => Array.isArray(data[key]) ? data[key] : [];
  const json = (value: unknown) => JSON.stringify(value ?? [], null, 2);
  const manifest = {
    format: 'CADvisita.app municipal backup',
    schema_version: backup['schema_version'] ?? 1,
    generated_at: backup['generated_at'] ?? new Date().toISOString(),
    organization,
    files: ['data/citizens/citizens.json', 'data/citizens/addresses.json', 'data/citizens/dependents.json', 'data/cases/service_cases.json', 'data/visits/appointments.json', 'data/visits/visits.json', 'data/visits/visit_results.json', 'data/audit/audit_logs.json'],
    record_counts: {
      citizens: rows('citizens').length, citizen_addresses: rows('citizen_addresses').length, citizen_dependents: rows('citizen_dependents').length,
      service_cases: rows('service_cases').length, appointments: rows('appointments').length, visits: rows('visits').length,
      visit_results: rows('visit_results').length, audit_logs: rows('audit_logs').length,
    },
  };
  const files: ZipFileInput[] = [
    { path: 'metadata/manifest.json', contents: json(manifest) },
    { path: 'data/citizens/citizens.json', contents: json(rows('citizens')) },
    { path: 'data/citizens/addresses.json', contents: json(rows('citizen_addresses')) },
    { path: 'data/citizens/dependents.json', contents: json(rows('citizen_dependents')) },
    { path: 'data/cases/service_cases.json', contents: json(rows('service_cases')) },
    { path: 'data/visits/appointments.json', contents: json(rows('appointments')) },
    { path: 'data/visits/visits.json', contents: json(rows('visits')) },
    { path: 'data/visits/visit_results.json', contents: json(rows('visit_results')) },
    { path: 'data/audit/audit_logs.json', contents: json(rows('audit_logs')) },
  ];
  const filename = jsonFilename.toLowerCase().endsWith('.json') ? jsonFilename.slice(0, -5) + '.zip' : jsonFilename + '.zip';
  return { filename, blob: await criarArquivoZip(files) };
}
