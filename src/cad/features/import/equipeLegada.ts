export type PapelEquipeLegada = 'entrevistador' | 'recepcao';

export interface PessoaEquipeLegada {
  nome: string;
  chave: string;
  papel: PapelEquipeLegada;
  qualificacao: string | null;
}

const rotuloPapel: Record<PapelEquipeLegada, string> = {
  entrevistador: 'Entrevistador(a)',
  recepcao: 'Recepção',
};

export function normalizarChaveEquipeLegada(nome: string): string {
  return nome
    .normalize('NFD')
    .replace(/[\\u0300-\\u036f]/g, '')
    .toLocaleUpperCase('pt-BR')
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim()
    .replace(/\\s+/g, ' ');
}

function pareceObservacao(texto: string): boolean {
  return texto.length > 80 ||
    /\\b(realizado|realizada|visita domiciliar|cadastro|atualiza[cç][aã]o|conforme|usu[aá]rio informou|usu[aá]ria informou|diante do exposto|parecer favor[aá]vel)\\b/i.test(texto);
}

/**
 * Converte os nomes livres do sistema antigo em pessoas individuais.
 * Prefixos funcionais e unidades são preservados como qualificação do cargo,
 * nunca como parte do nome do membro da equipe.
 */
export function extrairPessoasEquipeLegada(
  valor: string | null | undefined,
  papel: PapelEquipeLegada,
): PessoaEquipeLegada[] {
  const original = String(valor ?? '').trim();
  if (!original || pareceObservacao(original)) return [];

  let texto = original;
  let qualificacao: string | null = null;
  if (/^ASS\\s*:/i.test(texto)) {
    qualificacao = 'Assistente Social';
    texto = texto.replace(/^ASS\\s*:\\s*/i, '');
  } else if (/^COOR\\s*:/i.test(texto)) {
    qualificacao = 'Coordenação';
    texto = texto.replace(/^COOR\\s*:\\s*/i, '');
  } else if (/^TECNICA\\b/i.test(texto)) {
    qualificacao = 'Técnica';
    texto = texto.replace(/^TECNICA\\b\\s*/i, '');
  }

  texto = texto
    .replace(/\\s*-\\s*CRAS\\b.*$/i, '')
    .replace(/\\s+CRAS\\b.*$/i, '')
    .trim();

  if (normalizarChaveEquipeLegada(texto) === 'NILDA ISADORA') {
    texto = 'NILDA E ISADORA';
  }

  const partes = texto
    .split(/\\s*(?:\\bE\\b|\\/|\\+|;|,)\\s*/i)
    .map((parte) => parte.trim().replace(/^[-:]+|[-:]+$/g, '').trim())
    .filter((parte) => parte.length >= 2 && parte.length <= 60);

  const vistos = new Set<string>();
  return partes.flatMap((nome) => {
    const chave = normalizarChaveEquipeLegada(nome);
    if (!chave || vistos.has(chave)) return [];
    vistos.add(chave);
    return [{
      nome: nome.replace(/\\s+/g, ' ').toLocaleUpperCase('pt-BR'),
      chave,
      papel,
      qualificacao,
    }];
  });
}

export function tituloCargoEquipeLegada(
  papeis: Iterable<PapelEquipeLegada>,
  qualificacoes: Iterable<string>,
): string {
  const titulos = new Set<string>();
  for (const papel of papeis) titulos.add(rotuloPapel[papel]);
  for (const qualificacao of qualificacoes) titulos.add(qualificacao);
  return Array.from(titulos).join(' / ');
}
