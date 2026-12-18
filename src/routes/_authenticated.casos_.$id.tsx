import { createFileRoute } from '@tanstack/react-router';
import { CaseDetailPage } from '@/cad/features/cases/CaseDetailPage';
export const Route = createFileRoute('/_authenticated/casos_/$id')({
 ssr: false,
 validateSearch: (search: Record<string, unknown>): { q?: string; tipo?: string } => ({ ...(typeof search['q'] === 'string' ? {q: search['q']} : {}), ...(typeof search['tipo'] === 'string' ? {tipo: search['tipo']} : {}) }),
 head: () => ({ meta: [{ title: 'Detalhes do caso · CADvisita.app' }, { name: 'description', content: 'Detalhes do caso no CADvisita.app, sistema de gestão de visitas domiciliares de sua organização.' }, { property: 'og:title', content: 'Detalhes do caso · CADvisita.app' }, { property: 'og:description', content: 'Detalhes do caso no CADvisita.app, sistema de gestão de visitas domiciliares de sua organização.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] }),
 component: () => <CaseDetailPage />,
});
