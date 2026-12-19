import { describe, expect, it } from 'vitest';
import { tenantSlugFromHostname } from './tenant-domain';

describe('subdomínio institucional', () => {
  it('extrai o slug do município', () => expect(tenantSlugFromHostname('oriximina.cadvisita.app')).toBe('oriximina'));
  it('ignora domínio principal e subdomínios reservados', () => {
    expect(tenantSlugFromHostname('cadvisita.app')).toBeNull();
    expect(tenantSlugFromHostname('www.cadvisita.app')).toBeNull();
    expect(tenantSlugFromHostname('app.cadvisita.app')).toBeNull();
  });
  it('ignora domínio externo e slug inválido', () => {
    expect(tenantSlugFromHostname('oriximina.example.com')).toBeNull();
    expect(tenantSlugFromHostname('foo.bar.cadvisita.app')).toBeNull();
  });
});
