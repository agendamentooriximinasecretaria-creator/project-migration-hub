import { createFileRoute } from '@tanstack/react-router';
import { CaseFormPage } from '@/cad/features/cases/CaseFormPage';
import { AuthGate } from '@/cad/components/AuthGate';
export const Route = createFileRoute('/_authenticated/casos_/$id_/editar')({
 ssr: false,
 validateSearch: (search: Record<string, unknown>): { q?: string; tipo?: string } => ({ ...(typeof search['q'] === 'string' ? {q: search['q']} : {}), ...(typeof search['tipo'] === 'string' ? {tipo: search['tipo']} : {}) }),
 head: () => ({ meta: [{ title: 'Editar caso · CADvisita.app' }, { name: 'description', content: 'Editar caso no CADvisita.app, sistema de gestão de visitas domiciliares de sua organização.' }, { property: 'og:title', content: 'Editar caso · CADvisita.app' }, { property: 'og:description', content: 'Editar caso no CADvisita.app, sistema de gestão de visitas domiciliares de sua organização.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] }),
 component: () => <AuthGate write><CaseFormPage /></AuthGate>,
});
