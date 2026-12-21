import { createFileRoute } from '@tanstack/react-router';
import { AuthGate } from '@/cad/components/AuthGate';
import { ModuleAccessGate } from '@/cad/components/ModuleAccessGate';
import { GoalsPage } from '@/cad/features/goals/GoalsPage';

export const Route = createFileRoute('/_authenticated/metas')({
  ssr: false,
  component: () => (
    <AuthGate>
      <ModuleAccessGate module="module_igd_pbf" label="Painel IGD-PBF">
        <GoalsPage />
      </ModuleAccessGate>
    </AuthGate>
  ),
});
