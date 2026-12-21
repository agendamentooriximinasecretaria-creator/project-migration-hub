import { describe, expect, it } from 'vitest';
import { getCitizenAddressChange, normalizeCitizenAddress, shouldArchiveCitizenAddress } from './citizen-address';

describe('persistência dos campos do endereço do cidadão', () => {
  it('considera tipo de logradouro suficiente para gravar um endereço', () => {
    const normalized = normalizeCitizenAddress({ street_type: ' rua ' });

    expect(normalized.street_type).toBe('RUA');
    expect(getCitizenAddressChange(null, { street_type: 'RUA' })).toBe('save');
  });

  it('normaliza todos os campos textuais do endereço em caixa alta', () => {
    expect(normalizeCitizenAddress({
      neighborhood: 'zona rural',
      street_type: 'travessa',
      street: 'do comércio',
      number: 's/n',
      complement: 'casa azul',
    })).toEqual({
      neighborhood: 'ZONA RURAL',
      street_type: 'TRAVESSA',
      street: 'DO COMÉRCIO',
      number: 'S/N',
      complement: 'CASA AZUL',
    });
  });

  it('considera complemento suficiente para gravar um endereço', () => {
    expect(getCitizenAddressChange(null, { complement: 'Casa ao lado da escola' })).toBe('save');
  });

  it('grava uma alteração isolada no tipo de logradouro mesmo que os demais campos estejam vazios', () => {
    expect(
      getCitizenAddressChange(
        { street_type: 'RUA', street: null, number: null, neighborhood: null, complement: null },
        { street_type: 'AVENIDA', street: '', number: '', neighborhood: '', complement: '' },
      ),
    ).toBe('save');
  });

  it('não cria uma nova versão quando os dados normalizados não mudaram', () => {
    expect(
      getCitizenAddressChange(
        { street_type: 'RUA', neighborhood: 'CENTRO', street: 'COMÉRCIO', number: '10', complement: null },
        { street_type: ' rua ', neighborhood: ' centro ', street: 'COMÉRCIO ', number: '10', complement: '' },
      ),
    ).toBe('unchanged');
  });

  it('identifica a limpeza total de um endereço atual para que ele seja arquivado', () => {
    expect(
      getCitizenAddressChange(
        { street_type: 'RUA', neighborhood: 'CENTRO', street: 'COMÉRCIO', number: '10', complement: null },
        { street_type: '', neighborhood: '', street: '', number: '', complement: '' },
      ),
    ).toBe('clear');
  });

  it('não cria nem limpa um endereço quando todos os campos estão vazios e não existe endereço atual', () => {
    expect(getCitizenAddressChange(null, {})).toBe('unchanged');
  });
});

describe('limpeza segura do endereço', () => {
  it('não arquiva o endereço atual quando a rotina é chamada por um formulário de atendimento', () => {
    expect(shouldArchiveCitizenAddress('clear', false)).toBe(false);
  });

  it('permite arquivar o endereço quando o usuário limpa os campos na edição da ficha', () => {
    expect(shouldArchiveCitizenAddress('clear', true)).toBe(true);
  });
});
