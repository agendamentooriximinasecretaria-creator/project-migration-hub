import { createFileRoute } from '@tanstack/react-router';
import { ImportPage } from '@/cad/features/import/ImportPage';
import { AuthGate } from '@/cad/components/AuthGate';
import { ModuleAccessGate } from '@/cad/components/ModuleAccessGate';
export const Route = createFileRoute('/_authenticated/importacao')({
 ssr: false,
 validateSearch: (search: Record<string, unknown>): { q?: string; tipo?: string } => ({ ...(typeof search['q'] === 'string' ? {q: search['q']} : {}), ...(typeof search['tipo'] === 'string' ? {tipo: search['tipo']} : {}) }),
 head: () => ({ meta: [{ title: 'Importação de dados · CADvisita.app' }, { name: 'description', content: 'Importação de dados no CADvisita.app, sistema de gestão de visitas domiciliares de sua organização.' }, { property: 'og:title', content: 'Importação de dados · CADvisita.app' }, { property: 'og:description', content: 'Importação de dados no CADvisita.app, sistema de gestão de visitas domiciliares de sua organização.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] }),
 component: () => <AuthGate manage><ModuleAccessGate module="module_cecad_import" label="Importação CECAD"><ImportPage /></ModuleAccessGate></AuthGate>,
});
