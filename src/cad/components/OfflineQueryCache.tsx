import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { idbStorage } from '@/cad/lib/queryPersistence';
import { useAuth } from '@/cad/features/auth/AuthProvider';
import { deveMostrarValidacaoInicial } from '@/cad/components/offline-cache-state';

export function OfflineQueryCache({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const { sessao, perfil, carregando } = useAuth();
  const [carregamentoInicialResolvido, setCarregamentoInicialResolvido] = useState(false);
  const persister = useMemo(
    () => createAsyncStoragePersister({
      storage: idbStorage,
      key: 'CAD_VISITA_QUERY_CACHE_V1',
      throttleTime: 800,
    }),
    [],
  );

  useEffect(() => {
    if (!carregando) setCarregamentoInicialResolvido(true);
  }, [carregando]);

  // Exibe o bloqueio somente no boot frio. Revalidações posteriores nunca desmontam a tela.
  if (deveMostrarValidacaoInicial(carregando, carregamentoInicialResolvido)) {
    return <div className="flex min-h-dvh items-center justify-center text-muted-foreground">Validando acesso…</div>;
  }

  const buster = JSON.stringify({
    userId: sessao?.user.id ?? null,
    organizationId: perfil?.organization_id ?? null,
    role: perfil?.role ?? null,
    organizationStatus: perfil?.organization?.status ?? null,
  });

  return (
    <PersistQueryClientProvider
      client={client}
      persistOptions={{ persister, buster, maxAge: 604800000 }}
    >
      {children}
    </PersistQueryClientProvider>
  );
}
