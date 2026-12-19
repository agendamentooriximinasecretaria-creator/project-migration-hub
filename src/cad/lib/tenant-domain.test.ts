import { describe, expect, it } from 'vitest';
import { presentationHrefFromHostname, rootEntryViewForHostname, tenantSlugFromHostname } from './tenant-domain';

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

describe('entrada pela rota raiz', () => {
  it('manda o subdomínio municipal para o login institucional', () => {
    expect(rootEntryViewForHostname('oriximina.cadvisita.app', {
      loading: false, authenticated: false, isMaster: false,
    })).toBe('login');
    expect(rootEntryViewForHostname('terrasanta.cadvisita.app', {
      loading: false, authenticated: true, isMaster: false,
    })).toBe('login');
  });
  it('exibe a landing page no domínio principal para visitantes', () => {
    expect(rootEntryViewForHostname('cadvisita.app', {
      loading: false, authenticated: false, isMaster: false,
    })).toBe('landing');
    expect(rootEntryViewForHostname('www.cadvisita.app', {
      loading: false, authenticated: false, isMaster: false,
    })).toBe('landing');
  });
  it('exibe a landing com atalho ao painel para quem já está conectado', () => {
    expect(rootEntryViewForHostname('cadvisita.app', {
      loading: false, authenticated: true, isMaster: false,
    })).toBe('landing-connected');
    expect(rootEntryViewForHostname('cadvisita.app', {
      loading: false, authenticated: true, isMaster: true,
    })).toBe('landing-connected');
    expect(rootEntryViewForHostname('cadvisita.app', {
      loading: true, authenticated: false, isMaster: false,
    })).toBe('loading');
  });
});


describe('retorno da tela de login', () => {
  it('volta à landing no domínio comercial', () => {
    expect(presentationHrefFromHostname('cadvisita.app')).toBe('/');
  });
  it('volta ao domínio comercial quando o login está em um subdomínio municipal', () => {
    expect(presentationHrefFromHostname('oriximina.cadvisita.app')).toBe('https://cadvisita.app');
    expect(presentationHrefFromHostname('terrasanta.cadvisita.app')).toBe('https://cadvisita.app');
  });
});
