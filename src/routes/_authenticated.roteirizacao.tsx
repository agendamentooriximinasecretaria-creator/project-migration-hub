import { createFileRoute } from '@tanstack/react-router';
import { AuthGate } from '@/cad/components/AuthGate';
import { ModuleAccessGate } from '@/cad/components/ModuleAccessGate';
import { RoutingPage } from '@/cad/features/routing/RoutingPage';

export const Route = createFileRoute('/_authenticated/roteirizacao')({
  ssr: false,
  component: () => (
    <AuthGate>
      <ModuleAccessGate module="module_field_gps" label="Roteirização e GPS em campo">
        <RoutingPage />
      </ModuleAccessGate>
    </AuthGate>
  ),
});
