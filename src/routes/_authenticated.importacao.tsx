import { createFileRoute } from '@tanstack/react-router';
import { ImportPage } from '@/cad/features/import/ImportPage';
import { AuthGate } from '@/cad/components/AuthGate';
export const Route = createFileRoute('/_authenticated/importacao')({
 ssr: false,
 validateSearch: (search: Record<string, unknown>): { q?: string; tipo?: string } => ({ ...(typeof search['q'] === 'string' ? {q: search['q']} : {}), ...(typeof search['tipo'] === 'string' ? {tipo: search['tipo']} : {}) }),
 head: () => ({ meta: [{ title: 'Importação de dados · CAD Visita' }, { name: 'description', content: 'Importação de dados no CAD Visita, sistema de gestão de visitas domiciliares de Terra Santa/PA.' }, { property: 'og:title', content: 'Importação de dados · CAD Visita' }, { property: 'og:description', content: 'Importação de dados no CAD Visita, sistema de gestão de visitas domiciliares de Terra Santa/PA.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] }),
 component: () => <AuthGate manage><ImportPage /></AuthGate>,
});
