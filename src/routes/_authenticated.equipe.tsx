import { createFileRoute } from '@tanstack/react-router';
import { TeamPage } from '@/cad/features/team/TeamPage';
export const Route = createFileRoute('/_authenticated/equipe')({
 ssr: false,
 validateSearch: (search: Record<string, unknown>): { q?: string; tipo?: string } => ({ ...(typeof search['q'] === 'string' ? {q: search['q']} : {}), ...(typeof search['tipo'] === 'string' ? {tipo: search['tipo']} : {}) }),
 head: () => ({ meta: [{ title: 'Equipe e servidores · CADvisita.app' }, { name: 'description', content: 'Equipe e servidores no CADvisita.app, sistema de gestão de visitas domiciliares de sua organização.' }, { property: 'og:title', content: 'Equipe e servidores · CADvisita.app' }, { property: 'og:description', content: 'Equipe e servidores no CADvisita.app, sistema de gestão de visitas domiciliares de sua organização.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] }),
 component: () => <TeamPage />,
});
