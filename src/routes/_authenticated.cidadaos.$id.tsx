import { createFileRoute } from '@tanstack/react-router';
import { CitizenDetailPage } from '@/cad/features/citizens/CitizenDetailPage';
export const Route = createFileRoute('/_authenticated/cidadaos/$id')({
 ssr: false,
 validateSearch: (search: Record<string, unknown>): { q?: string; tipo?: string } => ({ ...(typeof search['q'] === 'string' ? {q: search['q']} : {}), ...(typeof search['tipo'] === 'string' ? {tipo: search['tipo']} : {}) }),
 head: () => ({ meta: [{ title: 'Ficha 360° do cidadão · CAD Visita' }, { name: 'description', content: 'Ficha 360° do cidadão no CAD Visita, sistema de gestão de visitas domiciliares de Terra Santa/PA.' }, { property: 'og:title', content: 'Ficha 360° do cidadão · CAD Visita' }, { property: 'og:description', content: 'Ficha 360° do cidadão no CAD Visita, sistema de gestão de visitas domiciliares de Terra Santa/PA.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] }),
 component: () => <CitizenDetailPage />,
});
