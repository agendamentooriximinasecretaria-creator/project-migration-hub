import { createFileRoute } from '@tanstack/react-router';
import { DashboardPage } from '@/cad/features/dashboard/DashboardPage';
import { useAuth } from '@/cad/features/auth/AuthProvider';
import { ClientOnly, Navigate } from '@tanstack/react-router';
import { LoginPage } from '@/cad/features/auth/LoginPage';
import { AppShell } from '@/cad/components/AppShell';
export const Route = createFileRoute('/')({
 ssr: false,
 validateSearch: (search: Record<string, unknown>): { q?: string; tipo?: string } => ({ ...(typeof search['q'] === 'string' ? {q: search['q']} : {}), ...(typeof search['tipo'] === 'string' ? {tipo: search['tipo']} : {}) }),
 head: () => ({ meta: [{ title: 'Visão geral · CADvisita.app' }, { name: 'description', content: 'Plataforma CADvisita.app para gestão de visitas domiciliares.' }, { property: 'og:title', content: 'Visão geral · CADvisita.app' }, { property: 'og:description', content: 'Plataforma CADvisita.app para gestão de visitas domiciliares.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] }),
 component: () => <ClientOnly><HomeEntry /></ClientOnly>,
});

function HomeEntry() { const {sessao,carregando,ehMaster}=useAuth(); if(carregando) return <p className="p-6">Carregando…</p>; return sessao ? <Navigate to={ehMaster ? '/admin' : '/dashboard'} replace/> : <LoginPage/>; }
