import { createFileRoute } from '@tanstack/react-router';
import { AgendaPage } from '@/cad/features/agenda/AgendaPage';
export const Route = createFileRoute('/_authenticated/agenda')({
 ssr: false,
 validateSearch: (search: Record<string, unknown>): { q?: string; tipo?: string } => ({ ...(typeof search['q'] === 'string' ? {q: search['q']} : {}), ...(typeof search['tipo'] === 'string' ? {tipo: search['tipo']} : {}) }),
 head: () => ({ meta: [{ title: 'Agenda de visitas · CAD Visita' }, { name: 'description', content: 'Agenda de visitas no CAD Visita, sistema de gestão de visitas domiciliares de Terra Santa/PA.' }, { property: 'og:title', content: 'Agenda de visitas · CAD Visita' }, { property: 'og:description', content: 'Agenda de visitas no CAD Visita, sistema de gestão de visitas domiciliares de Terra Santa/PA.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] }),
 component: () => <AgendaPage />,
});
