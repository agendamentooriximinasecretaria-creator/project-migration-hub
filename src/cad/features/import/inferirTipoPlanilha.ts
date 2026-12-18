import type { CaseType } from '@/cad/lib/types';

function normalizarNome(valor: string): string {
  return valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toUpperCase();
}

export function inferirTipoPlanilha(nomeAba: string, nomeArquivo = ''): CaseType | null {
  const aba = normalizarNome(nomeAba);
  const csv = nomeArquivo.toLowerCase().endsWith('.csv');
  const abaPadraoCsv = aba === 'SHEET1' || aba === 'PLANILHA1';
  const chave = csv && abaPadraoCsv
    ? normalizarNome(nomeArquivo.replace(/\.csv$/i, '').replace(/[_-]+/g, ' '))
    : aba;
  if (chave.includes('INCLUSAO')) return 'inclusao';
  if (chave.includes('ATUALIZA')) return 'atualizacao';
  return null;
}
