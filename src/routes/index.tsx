import { createFileRoute, ClientOnly, Navigate } from '@tanstack/react-router';
import { useAuth } from '@/cad/features/auth/AuthProvider';
import { LandingPage } from '@/cad/features/marketing/LandingPage';
import { rootEntryViewForHostname } from '@/cad/lib/tenant-domain';

export const Route = createFileRoute('/')({
  ssr: false,
  validateSearch: (search: Record<string, unknown>): { q?: string; tipo?: string } => ({
    ...(typeof search['q'] === 'string' ? { q: search['q'] } : {}),
    ...(typeof search['tipo'] === 'string' ? { tipo: search['tipo'] } : {}),
  }),
  head: () => ({
    meta: [
      { title: 'CADvisita.app · Gestão municipal de visitas domiciliares' },
      { name: 'description', content: 'Plataforma para organizar visitas domiciliares, Cadastro Único, equipes e indicadores da Assistência Social municipal.' },
      { property: 'og:title', content: 'CADvisita.app · Gestão municipal de visitas domiciliares' },
      { property: 'og:description', content: 'Organização de visitas, histórico de famílias e gestão operacional para municípios.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
  }),
  component: () => <ClientOnly><HomeEntry /></ClientOnly>,
});

function HomeEntry() {
  const { sessao, carregando, ehMaster } = useAuth();
  const hostname = typeof window === 'undefined' ? '' : window.location.hostname;
  const view = rootEntryViewForHostname(hostname, {
    loading: carregando,
    authenticated: Boolean(sessao),
    isMaster: ehMaster,
  });

  if (view === 'login') return <Navigate to="/login" replace />;
  if (view === 'admin') return <Navigate to="/admin" replace />;
  if (view === 'dashboard') return <Navigate to="/dashboard" replace />;
  if (view === 'loading') return <main className="p-6 text-sm text-muted-foreground">Carregando acesso…</main>;
  return <LandingPage />;
}
