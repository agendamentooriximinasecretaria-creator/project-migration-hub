import { createFileRoute } from '@tanstack/react-router';
import { CitizenDetailPage } from '@/cad/features/citizens/CitizenDetailPage';
export const Route = createFileRoute('/_authenticated/cidadaos_/$id')({
 ssr: false,
 validateSearch: (search: Record<string, unknown>): { q?: string; tipo?: string } => ({ ...(typeof search['q'] === 'string' ? {q: search['q']} : {}), ...(typeof search['tipo'] === 'string' ? {tipo: search['tipo']} : {}) }),
 head: () => ({ meta: [{ title: 'Ficha 360° do cidadão · CADvisita.app' }, { name: 'description', content: 'Ficha 360° do cidadão no CADvisita.app, sistema de gestão de visitas domiciliares de sua organização.' }, { property: 'og:title', content: 'Ficha 360° do cidadão · CADvisita.app' }, { property: 'og:description', content: 'Ficha 360° do cidadão no CADvisita.app, sistema de gestão de visitas domiciliares de sua organização.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] }),
 component: () => <CitizenDetailPage />,
});
