import { describe, expect, it } from 'vitest';
import { cadUnicoDueDate, cadUnicoDueWithinDays, cadUnicoValidityStatus } from './cadunico-validity';

describe('régua de validade do CadÚnico', () => {
  const now = new Date('2026-12-19T12:00:00Z');
  it('retorna desconhecido quando não existe data confirmada', () => expect(cadUnicoValidityStatus(null, now)).toBe('unknown'));
  it('classifica registros com menos de 18 meses como atualizados', () => expect(cadUnicoValidityStatus('2025-07-01', now)).toBe('updated'));
  it('classifica registros entre 18 e 24 meses como alerta de revisão', () => expect(cadUnicoValidityStatus('2025-02-01', now)).toBe('review'));
  it('classifica registros a partir de 24 meses como vencidos', () => expect(cadUnicoValidityStatus('2024-12-19', now)).toBe('expired'));
  it('calcula vencimento e detecta próximos 60 dias', () => {
    expect(cadUnicoDueDate('2025-01-19')).toBe('2027-01-19');
    expect(cadUnicoDueWithinDays('2025-01-19', 60, now)).toBe(true);
  });
  it('não marca data vencida como vencendo', () => expect(cadUnicoDueWithinDays('2024-11-01', 60, now)).toBe(false));
});
