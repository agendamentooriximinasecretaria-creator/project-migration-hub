import { describe, expect, it } from 'vitest';
import {
  extrairPessoasEquipeLegada,
  normalizarChaveEquipeLegada,
  tituloCargoEquipeLegada,
} from '@/cad/features/import/equipeLegada';

describe('normalização da equipe legada', () => {
  it('remove prefixos de função sem perder a pessoa', () => {
    expect(extrairPessoasEquipeLegada('ASS:NILVANDA', 'entrevistador').map((p) => p.nome))
      .toEqual(['NILVANDA']);
    expect(extrairPessoasEquipeLegada('COOR:JOSUE', 'entrevistador')[0]?.qualificacao)
      .toBe('Coordenação');
    expect(extrairPessoasEquipeLegada('TECNICA AURIJANE LEITE', 'entrevistador')[0]?.nome)
      .toBe('AURIJANE LEITE');
  });

  it('separa equipes conjuntas em pessoas individuais', () => {
    expect(extrairPessoasEquipeLegada('JOCIMARA E ISADORA', 'entrevistador').map((p) => p.nome))
      .toEqual(['JOCIMARA', 'ISADORA']);
    expect(extrairPessoasEquipeLegada('ROSA/NILVANDA', 'recepcao').map((p) => p.nome))
      .toEqual(['ROSA', 'NILVANDA']);
    expect(extrairPessoasEquipeLegada('NILDA ISADORA', 'entrevistador').map((p) => p.nome))
      .toEqual(['NILDA', 'ISADORA']);
  });

  it('remove unidade CRAS do nome e ignora texto narrativo como se fosse pessoa', () => {
    expect(extrairPessoasEquipeLegada('ANA PAULA - CRAS SÃO PEDRO', 'entrevistador').map((p) => p.nome))
      .toEqual(['ANA PAULA']);
    expect(extrairPessoasEquipeLegada('Realizado Visita Domiciliar no dia 18/03/2026 para INCLUSÃO', 'recepcao'))
      .toEqual([]);
  });

  it('normaliza acentos e espaços, mas não aproxima nomes diferentes', () => {
    expect(normalizarChaveEquipeLegada('  Edkelle  ')).toBe(normalizarChaveEquipeLegada('EDKELLE'));
    expect(normalizarChaveEquipeLegada('JAMILLY')).not.toBe(normalizarChaveEquipeLegada('TATY'));
  });

  it('combina funções sem criar novo tipo de usuário', () => {
    expect(tituloCargoEquipeLegada(['entrevistador', 'recepcao'], ['Assistente Social']))
      .toBe('Entrevistador(a) / Recepção / Assistente Social');
  });
});
