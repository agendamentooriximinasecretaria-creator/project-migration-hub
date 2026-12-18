import { describe, expect, it } from 'vitest';
import { cpfValido, normalizarDataPlanilha } from '@/cad/features/import/validacaoImportacao';

describe('validação de importação', () => {
  it('confere os dois dígitos verificadores do CPF', () => {
    expect(cpfValido('529.982.247-25')).toBe(true);
    expect(cpfValido('111.111.111-11')).toBe(false);
    expect(cpfValido('529.982.247-24')).toBe(false);
    expect(cpfValido('123')).toBe(false);
  });

  it('normaliza datas ISO e brasileiras sem aceitar datas inexistentes', () => {
    expect(normalizarDataPlanilha('2026-12-18')).toBe('2026-12-18');
    expect(normalizarDataPlanilha('18/12/2026')).toBe('2026-12-18');
    expect(normalizarDataPlanilha('29/02/2024')).toBe('2024-02-29');
    expect(normalizarDataPlanilha('29/02/2025')).toBe('');
    expect(normalizarDataPlanilha('31/04/2026')).toBe('');
  });
});
