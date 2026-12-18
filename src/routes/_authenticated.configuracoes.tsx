import { createFileRoute } from '@tanstack/react-router';
import { SettingsPage } from '@/cad/features/settings/SettingsPage';
import { AuthGate } from '@/cad/components/AuthGate';
export const Route = createFileRoute('/_authenticated/configuracoes')({
 ssr: false,
 validateSearch: (search: Record<string, unknown>): { q?: string; tipo?: string } => ({ ...(typeof search['q'] === 'string' ? {q: search['q']} : {}), ...(typeof search['tipo'] === 'string' ? {tipo: search['tipo']} : {}) }),
 head: () => ({ meta: [{ title: 'Configurações · CADvisita.app' }, { name: 'description', content: 'Configurações no CADvisita.app, sistema de gestão de visitas domiciliares de sua organização.' }, { property: 'og:title', content: 'Configurações · CADvisita.app' }, { property: 'og:description', content: 'Configurações no CADvisita.app, sistema de gestão de visitas domiciliares de sua organização.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] }),
 component: () => <AuthGate manage><SettingsPage /></AuthGate>,
});
