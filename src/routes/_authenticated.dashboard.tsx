import { createFileRoute } from '@tanstack/react-router';
import { DashboardPage } from '@/cad/features/dashboard/DashboardPage';
import { useAuth } from '@/cad/features/auth/AuthProvider';
import { ClientOnly, Navigate } from '@tanstack/react-router';
import { LoginPage } from '@/cad/features/auth/LoginPage';
import { AppShell } from '@/cad/components/AppShell';
export const Route = createFileRoute('/_authenticated/dashboard')({
 ssr: false,
 validateSearch: (search: Record<string, unknown>): { q?: string; tipo?: string } => ({ ...(typeof search['q'] === 'string' ? {q: search['q']} : {}), ...(typeof search['tipo'] === 'string' ? {tipo: search['tipo']} : {}) }),
 head: () => ({ meta: [{ title: 'Visão geral · CADvisita.app' }, { name: 'description', content: 'Visão geral no CADvisita.app, sistema de gestão de visitas domiciliares de sua organização.' }, { property: 'og:title', content: 'Visão geral · CADvisita.app' }, { property: 'og:description', content: 'Visão geral no CADvisita.app, sistema de gestão de visitas domiciliares de sua organização.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] }),
 component: () => <DashboardPage />,
});
