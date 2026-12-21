import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  consultarEnderecoViaCep,
  consultarPopulacaoMunicipalIbge,
  resolverMunicipioIbge,
} from './public-data';

function respostaJson(corpo: unknown): Response {
  return {
    ok: true,
    status: 200,
    json: async () => corpo,
  } as Response;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('integrações públicas de endereço e dados territoriais', () => {
  it('consulta CEP e devolve somente os campos de endereço existentes no CADvisita', async () => {
    const requisicao = vi.fn().mockResolvedValue(respostaJson({
      cep: '68270-000',
      logradouro: 'Rua Exemplo',
      complemento: '',
      unidade: '',
      bairro: 'Centro',
      localidade: 'Oriximiná',
      uf: 'PA',
      estado: 'Pará',
      regiao: 'Norte',
      ibge: '1505304',
    }));
    vi.stubGlobal('fetch', requisicao);

    await expect(consultarEnderecoViaCep('68270-000')).resolves.toEqual({
      logradouro: 'Rua Exemplo',
      bairro: 'Centro',
      localidade: 'Oriximiná',
      uf: 'PA',
    });
    expect(requisicao).toHaveBeenCalledWith(
      'https://viacep.com.br/ws/68270000/json/',
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('rejeita CEP inválido sem chamar o serviço externo', async () => {
    const requisicao = vi.fn();
    vi.stubGlobal('fetch', requisicao);

    await expect(consultarEnderecoViaCep('123')).rejects.toThrow('Informe um CEP com 8 dígitos.');
    expect(requisicao).not.toHaveBeenCalled();
  });

  it('resolve o código IBGE pelo município e UF oficiais', async () => {
    const requisicao = vi.fn()
      .mockResolvedValueOnce(respostaJson([{ id: 15, sigla: 'PA', nome: 'Pará' }]))
      .mockResolvedValueOnce(respostaJson([{ id: 1505304, nome: 'Oriximiná' }]));
    vi.stubGlobal('fetch', requisicao);

    await expect(resolverMunicipioIbge(' Oriximiná ', 'pa')).resolves.toEqual({
      id: '1505304',
      nome: 'Oriximiná',
      uf: 'PA',
    });
    expect(requisicao).toHaveBeenCalledTimes(2);
  });

  it('usa o período mais recente disponível na série populacional SIDRA', async () => {
    const requisicao = vi.fn().mockResolvedValue(respostaJson([{
      id: '9324',
      variavel: 'População residente estimada',
      unidade: 'Pessoas',
      resultados: [{
        classificacoes: [],
        series: [{
          localidade: { id: '1505304', nome: 'Oriximiná', nivel: { id: 'N6', nome: 'Município' } },
          serie: { '2024': '73.000', '2025': '73.301', '2026': '74.125' },
        }],
      }],
    }]));
    vi.stubGlobal('fetch', requisicao);

    await expect(consultarPopulacaoMunicipalIbge('1505304')).resolves.toEqual({
      populacao: 74125,
      ano: 2026,
      municipio: 'Oriximiná',
      codigoIbge: '1505304',
      fonte: 'IBGE/SIDRA',
      tabela: '6579',
    });
    expect(requisicao).toHaveBeenCalledWith(
      expect.stringContaining('/6579/periodos/all/variaveis/9324?localidades=N6%5B1505304%5D'),
      expect.any(Object),
    );
  });
});
