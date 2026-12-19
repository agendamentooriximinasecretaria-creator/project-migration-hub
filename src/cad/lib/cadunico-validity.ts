export type CadUnicoValidityStatus = 'unknown' | 'updated' | 'review' | 'expired';

function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  if (!year || !month || !day) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date : null;
}

export function addCadUnicoMonths(value: Date, months: number): Date {
  const first = new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth() + months, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), Math.min(value.getUTCDate(), last)));
}

export function cadUnicoValidityStatus(value: string | null | undefined, now = new Date()): CadUnicoValidityStatus {
  const updated = parseDate(value);
  if (!updated) return 'unknown';
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  if (today < addCadUnicoMonths(updated, 18)) return 'updated';
  if (today < addCadUnicoMonths(updated, 24)) return 'review';
  return 'expired';
}

export function cadUnicoDueWithinDays(value: string | null | undefined, days = 60, now = new Date()): boolean {
  const updated = parseDate(value);
  if (!updated) return false;
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const due = addCadUnicoMonths(updated, 24);
  const latest = new Date(today.getTime() + Math.max(0, days) * 86_400_000);
  return due >= today && due <= latest;
}

export function cadUnicoDueDate(value: string | null | undefined): string | null {
  const updated = parseDate(value);
  return updated ? addCadUnicoMonths(updated, 24).toISOString().slice(0, 10) : null;
}
