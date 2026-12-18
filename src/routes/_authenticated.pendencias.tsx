import { createFileRoute } from '@tanstack/react-router';
import { PendingPage } from '@/cad/features/pending/PendingPage';
export const Route = createFileRoute('/_authenticated/pendencias')({
 ssr: false,
 validateSearch: (search: Record<string, unknown>): { q?: string; tipo?: string } => ({ ...(typeof search['q'] === 'string' ? {q: search['q']} : {}), ...(typeof search['tipo'] === 'string' ? {tipo: search['tipo']} : {}) }),
 head: () => ({ meta: [{ title: 'Central de pendências · CADvisita.app' }, { name: 'description', content: 'Central de pendências no CADvisita.app, sistema de gestão de visitas domiciliares de sua organização.' }, { property: 'og:title', content: 'Central de pendências · CADvisita.app' }, { property: 'og:description', content: 'Central de pendências no CADvisita.app, sistema de gestão de visitas domiciliares de sua organização.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] }),
 component: () => <PendingPage />,
});
