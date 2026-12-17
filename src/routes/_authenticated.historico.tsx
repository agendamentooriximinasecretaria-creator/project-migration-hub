import { createFileRoute } from '@tanstack/react-router';
import { HistoryPage } from '@/cad/features/history/HistoryPage';
export const Route = createFileRoute('/_authenticated/historico')({
 ssr: false,
 validateSearch: (search: Record<string, unknown>): { q?: string; tipo?: string } => ({ ...(typeof search['q'] === 'string' ? {q: search['q']} : {}), ...(typeof search['tipo'] === 'string' ? {tipo: search['tipo']} : {}) }),
 head: () => ({ meta: [{ title: 'Histórico de atendimentos · CAD Visita' }, { name: 'description', content: 'Histórico de atendimentos no CAD Visita, sistema de gestão de visitas domiciliares de Terra Santa/PA.' }, { property: 'og:title', content: 'Histórico de atendimentos · CAD Visita' }, { property: 'og:description', content: 'Histórico de atendimentos no CAD Visita, sistema de gestão de visitas domiciliares de Terra Santa/PA.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] }),
 component: () => <HistoryPage />,
});
