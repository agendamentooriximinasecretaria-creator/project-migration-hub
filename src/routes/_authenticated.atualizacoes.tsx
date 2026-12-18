import { createFileRoute } from '@tanstack/react-router';
import { CasesPage } from '@/cad/features/cases/CasesPage';
export const Route = createFileRoute('/_authenticated/atualizacoes')({
 ssr: false,
 validateSearch: (search: Record<string, unknown>): { q?: string; tipo?: string } => ({ ...(typeof search['q'] === 'string' ? {q: search['q']} : {}), ...(typeof search['tipo'] === 'string' ? {tipo: search['tipo']} : {}) }),
 head: () => ({ meta: [{ title: 'Atualização cadastral · CADvisita.app' }, { name: 'description', content: 'Atualização cadastral no CADvisita.app, sistema de gestão de visitas domiciliares de sua organização.' }, { property: 'og:title', content: 'Atualização cadastral · CADvisita.app' }, { property: 'og:description', content: 'Atualização cadastral no CADvisita.app, sistema de gestão de visitas domiciliares de sua organização.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] }),
 component: () => <CasesPage tipo="atualizacao"/>,
});
