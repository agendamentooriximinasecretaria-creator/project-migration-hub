/**
 * Mantém os textos cadastrais de cidadãos em caixa alta, respeitando
 * caracteres acentuados do português brasileiro.
 */
export function uppercaseCitizenText(value: string | null | undefined): string {
  return (value ?? '').toLocaleUpperCase('pt-BR');
}
