export type PorteMunicipal = 'small-i' | 'small-ii' | 'medium' | 'large';

export type PropostaComercialIgd = {
  repasseMensalInformado: number;
  valorMinimoMensal: number;
  valorRecomendadoMensal: number;
  valorMaximoMensal: number;
  limiteRecomendadoOperadores: number;
};

const LIMITE_OPERADORES: Record<PorteMunicipal, number> = {
  'small-i': 10,
  'small-ii': 25,
  medium: 40,
  large: 60,
};

/** Regra interna de precificação CADvisita; não é percentual oficial do MDS. */
export function calcularPropostaComercialIgd(
  porte: PorteMunicipal,
  repasseMensalInformado: number,
): PropostaComercialIgd {
  const repasse = Number.isFinite(repasseMensalInformado)
    ? Math.max(0, repasseMensalInformado)
    : 0;
  const arredondar = (value: number) =>
    Math.round((value + Number.EPSILON) * 100) / 100;

  return {
    repasseMensalInformado: repasse,
    valorMinimoMensal: arredondar(repasse * 0.10),
    valorRecomendadoMensal: arredondar(repasse * 0.125),
    valorMaximoMensal: arredondar(repasse * 0.15),
    limiteRecomendadoOperadores: LIMITE_OPERADORES[porte],
  };
}
