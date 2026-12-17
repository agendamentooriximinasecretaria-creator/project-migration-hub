import { createFileRoute } from '@tanstack/react-router';
import { CasesPage } from '@/cad/features/cases/CasesPage';
export const Route = createFileRoute('/_authenticated/atualizacoes')({
 ssr: false,
 validateSearch: (search: Record<string, unknown>): { q?: string; tipo?: string } => ({ ...(typeof search['q'] === 'string' ? {q: search['q']} : {}), ...(typeof search['tipo'] === 'string' ? {tipo: search['tipo']} : {}) }),
 head: () => ({ meta: [{ title: 'Atualização cadastral · CAD Visita' }, { name: 'description', content: 'Atualização cadastral no CAD Visita, sistema de gestão de visitas domiciliares de Terra Santa/PA.' }, { property: 'og:title', content: 'Atualização cadastral · CAD Visita' }, { property: 'og:description', content: 'Atualização cadastral no CAD Visita, sistema de gestão de visitas domiciliares de Terra Santa/PA.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] }),
 component: () => <CasesPage tipo="atualizacao"/>,
});
