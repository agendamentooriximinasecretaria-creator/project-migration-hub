import { createFileRoute } from '@tanstack/react-router';
import { DashboardPage } from '@/cad/features/dashboard/DashboardPage';
import { AuthGate } from '@/cad/components/AuthGate';
import { AppShell } from '@/cad/components/AppShell';
export const Route = createFileRoute('/')({
 ssr: false,
 validateSearch: (search: Record<string, unknown>): { q?: string; tipo?: string } => ({ ...(typeof search['q'] === 'string' ? {q: search['q']} : {}), ...(typeof search['tipo'] === 'string' ? {tipo: search['tipo']} : {}) }),
 head: () => ({ meta: [{ title: 'Visão geral · CAD Visita' }, { name: 'description', content: 'Visão geral no CAD Visita, sistema de gestão de visitas domiciliares de Terra Santa/PA.' }, { property: 'og:title', content: 'Visão geral · CAD Visita' }, { property: 'og:description', content: 'Visão geral no CAD Visita, sistema de gestão de visitas domiciliares de Terra Santa/PA.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] }),
 component: () => <AuthGate><AppShell><DashboardPage /></AppShell></AuthGate>,
});
