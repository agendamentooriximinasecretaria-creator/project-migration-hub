import { cadUnicoValidityStatus } from '@/cad/lib/cadunico-validity';

export type CadUnicoStatusFilter = 'review' | 'expired';

export interface CadUnicoValidityDistribution {
  total: number;
  updated: number;
  review: number;
  expired: number;
  unknown: number;
}

export function distributeCadUnicoValidity(
  dates: readonly (string | null | undefined)[],
  now = new Date(),
): CadUnicoValidityDistribution {
  const result: CadUnicoValidityDistribution = {
    total: dates.length,
    updated: 0,
    review: 0,
    expired: 0,
    unknown: 0,
  };

  for (const date of dates) {
    const status = cadUnicoValidityStatus(date, now);
    result[status] += 1;
  }

  return result;
}

export function calculateTacPercent(updatedCount: number, referenceFamilies: number | null | undefined): number | null {
  const denominator = Number(referenceFamilies);
  if (!Number.isFinite(denominator) || denominator <= 0) return null;
  const numerator = Number.isFinite(updatedCount) ? Math.max(0, updatedCount) : 0;
  return Math.round((Math.min(numerator, denominator) / denominator) * 1000) / 10;
}

export function calculateGoalProgress(completed: number, goal: number): number {
  const safeGoal = Number.isFinite(goal) && goal > 0 ? goal : 0;
  const safeCompleted = Number.isFinite(completed) ? Math.max(0, completed) : 0;
  return safeGoal > 0 ? Math.round((safeCompleted / safeGoal) * 100) : 0;
}

export function simulateCadUnicoUpdates(
  updatedCount: number,
  expiredCount: number,
  referenceFamilies: number | null | undefined,
  requestedUpdates: number,
): { additionalUpdates: number; projectedUpdated: number; projectedTac: number | null } {
  const expired = Number.isFinite(expiredCount) ? Math.max(0, Math.trunc(expiredCount)) : 0;
  const requested = Number.isFinite(requestedUpdates) ? Math.max(0, Math.trunc(requestedUpdates)) : 0;
  const additionalUpdates = Math.min(expired, requested);
  const currentUpdated = Number.isFinite(updatedCount) ? Math.max(0, Math.trunc(updatedCount)) : 0;
  const projectedUpdated = currentUpdated + additionalUpdates;

  return {
    additionalUpdates,
    projectedUpdated,
    projectedTac: calculateTacPercent(projectedUpdated, referenceFamilies),
  };
}
