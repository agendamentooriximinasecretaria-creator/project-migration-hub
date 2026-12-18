import { createFileRoute } from '@tanstack/react-router';
import { AgendaPage } from '@/cad/features/agenda/AgendaPage';
export const Route = createFileRoute('/_authenticated/agenda')({
 ssr: false,
 validateSearch: (search: Record<string, unknown>): { q?: string; tipo?: string } => ({ ...(typeof search['q'] === 'string' ? {q: search['q']} : {}), ...(typeof search['tipo'] === 'string' ? {tipo: search['tipo']} : {}) }),
 head: () => ({ meta: [{ title: 'Agenda de visitas · CADvisita.app' }, { name: 'description', content: 'Agenda de visitas no CADvisita.app, sistema de gestão de visitas domiciliares de sua organização.' }, { property: 'og:title', content: 'Agenda de visitas · CADvisita.app' }, { property: 'og:description', content: 'Agenda de visitas no CADvisita.app, sistema de gestão de visitas domiciliares de sua organização.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] }),
 component: () => <AgendaPage />,
});
