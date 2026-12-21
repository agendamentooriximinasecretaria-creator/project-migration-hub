/**
 * Integrações públicas de apoio ao CADvisita.app.
 *
 * As consultas são somente leitura e não enviam dados pessoais do cidadão,
 * exceto o CEP digitado pelo operador quando ele solicita expressamente
 * a consulta ao ViaCEP.
 */

const VIACEP_BASE_URL = 'https://viacep.com.br/ws';
const IBGE_LOCALIDADES_BASE_URL = 'https://servicodados.ibge.gov.br/api/v1/localidades';
const IBGE_AGREGADOS_BASE_URL = 'https://servicodados.ibge.gov.br/api/v3/agregados';

export interface EnderecoViaCep {
  logradouro: string;
  bairro: string;
  localidade: string;
  uf: string;
}

interface RespostaViaCep extends EnderecoViaCep {
  erro?: boolean;
}

interface EstadoIbge {
  id: number;
  sigla: string;
  nome: string;
}

interface MunicipioIbgeApi {
  id: number;
  nome: string;
}

export interface MunicipioIbge {
  id: string;
  nome: string;
  uf: string;
}

interface SerieSidra {
  localidade?: { id?: string; nome?: string };
  serie?: Record<string, string>;
}

interface ResultadoSidra {
  series?: SerieSidra[];
}

interface VariavelSidra {
  resultados?: ResultadoSidra[];
}

export interface EstimativaPopulacaoMunicipal {
  populacao: number;
  ano: number;
  municipio: string;
  codigoIbge: string;
  fonte: 'IBGE/SIDRA';
  tabela: '6579';
}

/** Normaliza grafias para comparar município/UF sem diferenças de acentos ou caixa. */
function normalizarLocalidade(valor: string): string {
  return valor
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleUpperCase('pt-BR');
}

async function requisitarJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      ...(signal ? { signal } : {}),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new Error('Não foi possível conectar ao serviço público de dados.');
  }

  if (!response.ok) {
    throw new Error(`O serviço público respondeu com erro HTTP ${response.status}.`);
  }

  try {
    return await response.json() as T;
  } catch {
    throw new Error('O serviço público retornou uma resposta inválida.');
  }
}

/**
 * Consulta o CEP no ViaCEP. O CEP só é enviado ao serviço quando o operador
 * aciona a consulta no formulário; ele não é salvo no cadastro.
 */
export async function consultarEnderecoViaCep(
  cepInformado: string,
  signal?: AbortSignal,
): Promise<EnderecoViaCep> {
  const cep = cepInformado.replace(/\D/g, '');
  if (cep.length !== 8) throw new Error('Informe um CEP com 8 dígitos.');

  const resposta = await requisitarJson<RespostaViaCep>(`${VIACEP_BASE_URL}/${cep}/json/`, signal);
  if (resposta.erro) throw new Error('CEP não encontrado no ViaCEP.');

  return {
    logradouro: resposta.logradouro?.trim() ?? '',
    bairro: resposta.bairro?.trim() ?? '',
    localidade: resposta.localidade?.trim() ?? '',
    uf: resposta.uf?.trim().toUpperCase() ?? '',
  };
}

/**
 * Resolve o código oficial IBGE a partir do município/UF já cadastrados
 * na organização. Não altera a identificação do tenant.
 */
export async function resolverMunicipioIbge(
  cidade: string,
  uf: string,
  signal?: AbortSignal,
): Promise<MunicipioIbge | null> {
  const cidadeNormalizada = normalizarLocalidade(cidade);
  const ufNormalizada = normalizarLocalidade(uf);
  if (!cidadeNormalizada || !ufNormalizada) return null;

  const estados = await requisitarJson<EstadoIbge[]>(
    `${IBGE_LOCALIDADES_BASE_URL}/estados?orderBy=nome`,
    signal,
  );
  const estado = estados.find((item) =>
    normalizarLocalidade(item.sigla) === ufNormalizada
    || normalizarLocalidade(item.nome) === ufNormalizada,
  );
  if (!estado) return null;

  const municipios = await requisitarJson<MunicipioIbgeApi[]>(
    `${IBGE_LOCALIDADES_BASE_URL}/estados/${estado.id}/municipios?orderBy=nome`,
    signal,
  );
  const municipio = municipios.find((item) => normalizarLocalidade(item.nome) === cidadeNormalizada);
  if (!municipio) return null;

  return {
    id: String(municipio.id),
    nome: municipio.nome,
    uf: estado.sigla,
  };
}

/**
 * Tabela SIDRA 6579, variável 9324: população residente estimada.
 * A consulta retorna a série histórica do município e seleciona o período
 * mais recente efetivamente disponibilizado pela API.
 */
export async function consultarPopulacaoMunicipalIbge(
  codigoMunicipio: string,
  signal?: AbortSignal,
): Promise<EstimativaPopulacaoMunicipal> {
  const codigo = codigoMunicipio.replace(/\D/g, '');
  if (!/^\d{7}$/.test(codigo)) throw new Error('Código IBGE municipal inválido.');

  const url = `${IBGE_AGREGADOS_BASE_URL}/6579/periodos/all/variaveis/9324?localidades=N6%5B${codigo}%5D`;
  const resposta = await requisitarJson<VariavelSidra[]>(url, signal);
  const series = resposta
    .flatMap((variavel) => variavel.resultados ?? [])
    .flatMap((resultado) => resultado.series ?? []);
  const serieMunicipal = series.find((item) => String(item.localidade?.id ?? '') === codigo);
  if (!serieMunicipal?.serie) {
    throw new Error('O SIDRA não disponibilizou estimativa para este município.');
  }

  const valores = Object.entries(serieMunicipal.serie)
    .filter(([periodo, valor]) => /^\d{4}$/.test(periodo) && /^\d[\d.\s]*$/.test(String(valor).trim()))
    .sort(([anoA], [anoB]) => Number(anoB) - Number(anoA));
  const maisRecente = valores[0];
  if (!maisRecente) throw new Error('Não há estimativa populacional válida para este município.');

  const populacao = Number(maisRecente[1].replace(/\D/g, ''));
  const ano = Number(maisRecente[0]);
  if (!Number.isSafeInteger(populacao) || populacao <= 0 || !Number.isInteger(ano)) {
    throw new Error('O SIDRA retornou um valor populacional inválido.');
  }

  return {
    populacao,
    ano,
    municipio: serieMunicipal.localidade?.nome ?? '',
    codigoIbge: codigo,
    fonte: 'IBGE/SIDRA',
    tabela: '6579',
  };
}
