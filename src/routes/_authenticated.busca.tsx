import { createFileRoute } from '@tanstack/react-router';
import { SearchPage } from '@/cad/features/search/SearchPage';
export const Route = createFileRoute('/_authenticated/busca')({
 ssr: false,
 validateSearch: (search: Record<string, unknown>): { q?: string; tipo?: string } => ({ ...(typeof search['q'] === 'string' ? {q: search['q']} : {}), ...(typeof search['tipo'] === 'string' ? {tipo: search['tipo']} : {}) }),
 head: () => ({ meta: [{ title: 'Busca global · CADvisita.app' }, { name: 'description', content: 'Busca global no CADvisita.app, sistema de gestão de visitas domiciliares de sua organização.' }, { property: 'og:title', content: 'Busca global · CADvisita.app' }, { property: 'og:description', content: 'Busca global no CADvisita.app, sistema de gestão de visitas domiciliares de sua organização.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] }),
 component: () => <SearchPage />,
});
