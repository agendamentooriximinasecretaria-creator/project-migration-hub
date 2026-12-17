export type Tema = 'claro' | 'escuro';

const CHAVE = 'cad-visita-tema';

function preferenciaSistema(): Tema {
  if (typeof window === 'undefined') return 'claro';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro';
}

export function obterTema(): Tema {
  if (typeof localStorage === 'undefined') return 'claro';
  const salvo = localStorage.getItem(CHAVE);
  return salvo === 'claro' || salvo === 'escuro' ? salvo : preferenciaSistema();
}

export function aplicarTema(tema: Tema): void {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('dark', tema === 'escuro');
}

export function definirTema(tema: Tema): void {
  localStorage.setItem(CHAVE, tema);
  aplicarTema(tema);
  window.dispatchEvent(new Event('cad-tema-alterado'));
}

export function alternarTema(): Tema {
  const proximo: Tema = obterTema() === 'escuro' ? 'claro' : 'escuro';
  definirTema(proximo);
  return proximo;
}

aplicarTema(obterTema());
