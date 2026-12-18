import { createFileRoute } from '@tanstack/react-router';
import { LoginPage } from '@/cad/features/auth/LoginPage';
export const Route = createFileRoute('/login')({
 ssr: false,
 validateSearch: (search: Record<string, unknown>): { q?: string; tipo?: string } => ({ ...(typeof search['q'] === 'string' ? {q: search['q']} : {}), ...(typeof search['tipo'] === 'string' ? {tipo: search['tipo']} : {}) }),
 head: () => ({ meta: [{ title: 'Entrar no sistema · CADvisita.app' }, { name: 'description', content: 'Acesse a plataforma CADvisita.app com suas credenciais autorizadas.' }, { property: 'og:title', content: 'Entrar no sistema · CADvisita.app' }, { property: 'og:description', content: 'Acesse a plataforma CADvisita.app com suas credenciais autorizadas.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] }),
 component: () => <LoginPage />,
});
