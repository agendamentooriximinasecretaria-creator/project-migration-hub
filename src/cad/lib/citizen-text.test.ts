import { describe, expect, it } from 'vitest';
import { uppercaseCitizenText } from './citizen-text';

describe('padronização dos textos cadastrais em caixa alta', () => {
  it('converte textos em português preservando acentos', () => {
    expect(uppercaseCitizenText('João da Silva — São José')).toBe('JOÃO DA SILVA — SÃO JOSÉ');
  });

  it('trata valores nulos ou indefinidos sem gerar erro', () => {
    expect(uppercaseCitizenText(null)).toBe('');
    expect(uppercaseCitizenText(undefined)).toBe('');
  });

  it('mantém valores já em caixa alta', () => {
    expect(uppercaseCitizenText('ORIXIMINÁ')).toBe('ORIXIMINÁ');
  });
});
