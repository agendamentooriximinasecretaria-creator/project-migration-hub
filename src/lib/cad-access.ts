import type { AppRole } from '@/cad/lib/types';
export function accessForRole(role: AppRole | null, active = true) {
  // A conta global não herda permissões operacionais de nenhum município.
  return {
    canWrite: active && !!role && ['admin', 'coordenador', 'recepcao', 'entrevistador'].includes(role),
    canManage: active && !!role && ['admin', 'coordenador'].includes(role),
    isAdmin: active && role === 'admin',
    canAudit: active && !!role && ['admin', 'auditor'].includes(role),
  };
}
