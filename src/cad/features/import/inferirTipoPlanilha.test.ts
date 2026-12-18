import { describe, expect, it } from 'vitest';
import { inferirTipoPlanilha } from './inferirTipoPlanilha';

describe('inferirTipoPlanilha', () => {
  it('identifica abas Excel', () => {
    expect(inferirTipoPlanilha('Inclusao 2026')).toBe('inclusao');
    expect(inferirTipoPlanilha('Atualizacao')).toBe('atualizacao');
  });
  it('identifica CSV pelo nome do arquivo', () => {
    expect(inferirTipoPlanilha('Sheet1', 'INCLUSAO_TEMPLATE.csv')).toBe('inclusao');
    expect(inferirTipoPlanilha('Sheet1', 'Atualizacao_2026.csv')).toBe('atualizacao');
  });
  it('não classifica CSV sem tipo explícito', () => {
    expect(inferirTipoPlanilha('Sheet1', 'exportacao.csv')).toBeNull();
  });
  it('não usa nome de arquivo Excel como nome de aba', () => {
    expect(inferirTipoPlanilha('Sheet1', 'INCLUSAO.xlsx')).toBeNull();
  });
});
