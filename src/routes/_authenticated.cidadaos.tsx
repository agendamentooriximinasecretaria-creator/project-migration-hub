import { createFileRoute } from '@tanstack/react-router';
import { CitizensPage } from '@/cad/features/citizens/CitizensPage';
export const Route = createFileRoute('/_authenticated/cidadaos')({
 ssr: false,
 validateSearch: (search: Record<string, unknown>): { q?: string; tipo?: string } => ({ ...(typeof search['q'] === 'string' ? {q: search['q']} : {}), ...(typeof search['tipo'] === 'string' ? {tipo: search['tipo']} : {}) }),
 head: () => ({ meta: [{ title: 'Cadastro de cidadãos · CADvisita.app' }, { name: 'description', content: 'Cadastro de cidadãos no CADvisita.app, sistema de gestão de visitas domiciliares de sua organização.' }, { property: 'og:title', content: 'Cadastro de cidadãos · CADvisita.app' }, { property: 'og:description', content: 'Cadastro de cidadãos no CADvisita.app, sistema de gestão de visitas domiciliares de sua organização.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] }),
 component: () => <CitizensPage />,
});
