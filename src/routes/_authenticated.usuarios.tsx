import { createFileRoute } from '@tanstack/react-router';
import { UsersPage } from '@/cad/features/users/UsersPage';
import { AuthGate } from '@/cad/components/AuthGate';
export const Route = createFileRoute('/_authenticated/usuarios')({
 ssr: false,
 validateSearch: (search: Record<string, unknown>): { q?: string; tipo?: string } => ({ ...(typeof search['q'] === 'string' ? {q: search['q']} : {}), ...(typeof search['tipo'] === 'string' ? {tipo: search['tipo']} : {}) }),
 head: () => ({ meta: [{ title: 'Gestão de usuários · CAD Visita' }, { name: 'description', content: 'Gestão de usuários no CAD Visita, sistema de gestão de visitas domiciliares de Terra Santa/PA.' }, { property: 'og:title', content: 'Gestão de usuários · CAD Visita' }, { property: 'og:description', content: 'Gestão de usuários no CAD Visita, sistema de gestão de visitas domiciliares de Terra Santa/PA.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] }),
 component: () => <AuthGate manage><UsersPage /></AuthGate>,
});
