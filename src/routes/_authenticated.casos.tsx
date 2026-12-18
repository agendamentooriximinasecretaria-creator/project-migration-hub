import { createFileRoute } from '@tanstack/react-router';
import { CasesPage } from '@/cad/features/cases/CasesPage';
export const Route = createFileRoute('/_authenticated/casos')({
 ssr: false,
 validateSearch: (search: Record<string, unknown>): { q?: string; tipo?: string } => ({ ...(typeof search['q'] === 'string' ? {q: search['q']} : {}), ...(typeof search['tipo'] === 'string' ? {tipo: search['tipo']} : {}) }),
 head: () => ({ meta: [{ title: 'Casos · CADvisita.app' }, { name: 'description', content: 'Casos no CADvisita.app, sistema de gestão de visitas domiciliares de sua organização.' }, { property: 'og:title', content: 'Casos · CADvisita.app' }, { property: 'og:description', content: 'Casos no CADvisita.app, sistema de gestão de visitas domiciliares de sua organização.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] }),
 component: () => <CasesPage />,
});
