const ADDRESS_FIELDS = ['neighborhood', 'street_type', 'street', 'number', 'complement'] as const;

type AddressField = (typeof ADDRESS_FIELDS)[number];
export type CitizenAddressValues = Partial<Record<AddressField, string | null | undefined>>;
export type NormalizedCitizenAddress = Record<AddressField, string | null>;

export type CitizenAddressChange = 'unchanged' | 'save' | 'clear';

/**
 * Normaliza os campos exatamente como o fluxo de persistência do endereço espera.
 * A comparação também usa essa normalização para não criar versões por diferenças
 * irrelevantes de espaços ou caixa nos campos padronizados.
 */
export function normalizeCitizenAddress(values: CitizenAddressValues): NormalizedCitizenAddress {
  return {
    neighborhood: values.neighborhood?.trim().toLocaleUpperCase('pt-BR') || null,
    street_type: values.street_type?.trim().toLocaleUpperCase('pt-BR') || null,
    street: values.street?.trim().toLocaleUpperCase('pt-BR') || null,
    number: values.number?.trim().toLocaleUpperCase('pt-BR') || null,
    complement: values.complement?.trim().toLocaleUpperCase('pt-BR') || null,
  };
}

/**
 * Define a operação considerando todos os campos do endereço.
 * Campos como tipo de logradouro e complemento também podem ser os únicos dados
 * informados e, nesse caso, precisam gerar uma nova versão do endereço.
 */
export function getCitizenAddressChange(
  current: CitizenAddressValues | null | undefined,
  next: CitizenAddressValues,
): CitizenAddressChange {
  const normalizedNext = normalizeCitizenAddress(next);
  const normalizedCurrent = current ? normalizeCitizenAddress(current) : null;

  if (
    normalizedCurrent &&
    ADDRESS_FIELDS.every((field) => normalizedCurrent[field] === normalizedNext[field])
  ) {
    return 'unchanged';
  }

  if (ADDRESS_FIELDS.some((field) => normalizedNext[field] !== null)) {
    return 'save';
  }

  return normalizedCurrent ? 'clear' : 'unchanged';
}

/**
 * A rotina de persistência também atende formulários de atendimento.
 * Somente a edição explícita da ficha do cidadão pode limpar o endereço.
 */
export function shouldArchiveCitizenAddress(
  change: CitizenAddressChange,
  editingCitizen: boolean,
): boolean {
  return change === 'clear' && editingCitizen;
}
