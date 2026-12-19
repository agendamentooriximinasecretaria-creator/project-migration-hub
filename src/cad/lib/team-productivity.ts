export interface InterviewerVisitProductivityInput {
  interviewer_id: string | null;
  status: string;
  result_item?: { result: string } | null | undefined;
}
export interface InterviewerProductivity {
  total: number; success: number; difficulties: number; goal: number;
  progressPercent: number; effectivenessPercent: number;
}
const SUCCESS_RESULTS = new Set(['CADASTRO_FEITO_NA_VISITA','CADASTRO_REALIZADO_NO_CAD','ATUALIZACAO_FEITA_NA_VISITA','ATUALIZACAO_REALIZADA_NO_CAD']);
const DIFFICULTY_RESULTS = new Set(['CASA_FECHADA','ENDERECO_NAO_ENCONTRADO','MUDOU_DE_ENDERECO','VIAJANDO']);

export function calculateInterviewerProductivity(
  visits: readonly InterviewerVisitProductivityInput[],
  interviewerId: string,
  monthlyGoal: number,
): InterviewerProductivity {
  const completed = visits.filter((visit) => visit.interviewer_id === interviewerId && visit.status === 'realizado');
  const success = completed.filter((visit) => SUCCESS_RESULTS.has(visit.result_item?.result ?? '')).length;
  const difficulties = completed.filter((visit) => DIFFICULTY_RESULTS.has(visit.result_item?.result ?? '')).length;
  const total = completed.length;
  const goal = Number.isInteger(monthlyGoal) && monthlyGoal >= 0 ? monthlyGoal : 0;
  return {
    total, success, difficulties, goal,
    progressPercent: goal > 0 ? Math.round((total / goal) * 100) : 0,
    effectivenessPercent: total > 0 ? Math.round((success / total) * 100) : 0,
  };
}
