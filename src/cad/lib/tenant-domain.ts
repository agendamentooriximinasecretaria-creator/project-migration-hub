const DOMINIOS_RESERVADOS = new Set(['app', 'www', 'api', 'admin', 'localhost']);

export function tenantSlugFromHostname(hostname: string, baseDomain = 'cadvisita.app'): string | null {
  const host = hostname.trim().toLowerCase().replace(/\.$/, '');
  const base = baseDomain.trim().toLowerCase();
  const suffix = '.' + base;
  if (!host.endsWith(suffix)) return null;
  const slug = host.slice(0, -suffix.length);
  if (!slug || slug.includes('.') || DOMINIOS_RESERVADOS.has(slug)) return null;
  return /^[a-z0-9](?:[a-z0-9-]{0,60}[a-z0-9])?$/.test(slug) ? slug : null;
}
