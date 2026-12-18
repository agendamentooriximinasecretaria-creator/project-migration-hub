import { createFileRoute } from '@tanstack/react-router';
import { ReportsPage } from '@/cad/features/reports/ReportsPage';
export const Route = createFileRoute('/_authenticated/relatorios')({
 ssr: false,
 validateSearch: (search: Record<string, unknown>): { q?: string; tipo?: string } => ({ ...(typeof search['q'] === 'string' ? {q: search['q']} : {}), ...(typeof search['tipo'] === 'string' ? {tipo: search['tipo']} : {}) }),
 head: () => ({ meta: [{ title: 'Relatórios e indicadores · CADvisita.app' }, { name: 'description', content: 'Relatórios e indicadores no CADvisita.app, sistema de gestão de visitas domiciliares de sua organização.' }, { property: 'og:title', content: 'Relatórios e indicadores · CADvisita.app' }, { property: 'og:description', content: 'Relatórios e indicadores no CADvisita.app, sistema de gestão de visitas domiciliares de sua organização.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] }),
 component: () => <ReportsPage />,
});
