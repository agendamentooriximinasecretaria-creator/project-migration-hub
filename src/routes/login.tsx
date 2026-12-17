import { createFileRoute } from '@tanstack/react-router';
import { LoginPage } from '@/cad/features/auth/LoginPage';
export const Route = createFileRoute('/login')({
 ssr: false,
 validateSearch: (search: Record<string, unknown>): { q?: string; tipo?: string } => ({ ...(typeof search['q'] === 'string' ? {q: search['q']} : {}), ...(typeof search['tipo'] === 'string' ? {tipo: search['tipo']} : {}) }),
 head: () => ({ meta: [{ title: 'Entrar no sistema · CAD Visita' }, { name: 'description', content: 'Entrar no sistema no CAD Visita, sistema de gestão de visitas domiciliares de Terra Santa/PA.' }, { property: 'og:title', content: 'Entrar no sistema · CAD Visita' }, { property: 'og:description', content: 'Entrar no sistema no CAD Visita, sistema de gestão de visitas domiciliares de Terra Santa/PA.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] }),
 component: () => <LoginPage />,
});
