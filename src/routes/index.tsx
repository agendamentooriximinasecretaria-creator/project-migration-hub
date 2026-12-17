import { createFileRoute } from '@tanstack/react-router';
import { DashboardPage } from '@/cad/features/dashboard/DashboardPage';
import { useAuth } from '@/cad/features/auth/AuthProvider';
import { ClientOnly, Navigate } from '@tanstack/react-router';
import { LoginPage } from '@/cad/features/auth/LoginPage';
import { AppShell } from '@/cad/components/AppShell';
export const Route = createFileRoute('/')({
 ssr: false,
 validateSearch: (search: Record<string, unknown>): { q?: string; tipo?: string } => ({ ...(typeof search['q'] === 'string' ? {q: search['q']} : {}), ...(typeof search['tipo'] === 'string' ? {tipo: search['tipo']} : {}) }),
 head: () => ({ meta: [{ title: 'Visão geral · CAD Visita' }, { name: 'description', content: 'Visão geral no CAD Visita, sistema de gestão de visitas domiciliares de Terra Santa/PA.' }, { property: 'og:title', content: 'Visão geral · CAD Visita' }, { property: 'og:description', content: 'Visão geral no CAD Visita, sistema de gestão de visitas domiciliares de Terra Santa/PA.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] }),
 component: () => <ClientOnly><HomeEntry /></ClientOnly>,
});

function HomeEntry() { const {sessao,carregando}=useAuth(); if(carregando) return <p className="p-6">Carregando…</p>; return sessao ? <Navigate to="/dashboard" replace/> : <LoginPage/>; }
