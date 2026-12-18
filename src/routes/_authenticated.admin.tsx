import { createFileRoute } from '@tanstack/react-router';
import { AuthGate } from '@/cad/components/AuthGate';
import { MasterPage } from '@/cad/features/master/MasterPage';

export const Route = createFileRoute('/_authenticated/admin')({
  ssr: false,
  head: () => ({
    meta: [
      { title: 'Painel Master · CADvisita.app' },
      { name: 'description', content: 'Administração global das organizações CADvisita.app.' },
    ],
  }),
  component: () => <AuthGate master><MasterPage /></AuthGate>,
});
