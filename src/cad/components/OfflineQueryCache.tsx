import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import {
  assinarEstadoPersistenciaQuery,
  criarArmazenamentoPersistenciaQuery,
  obterEstadoPersistenciaQuery,
} from '@/cad/lib/queryPersistence';
import { useAuth } from '@/cad/features/auth/AuthProvider';
import { deveMostrarValidacaoInicial } from '@/cad/components/offline-cache-state';

export function OfflineQueryCache({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const { sessao, perfil, carregando } = useAuth();
  const [carregamentoInicialResolvido, setCarregamentoInicialResolvido] = useState(false);
  const estadoPersistencia = useSyncExternalStore(
    assinarEstadoPersistenciaQuery,
    obterEstadoPersistenciaQuery,
    obterEstadoPersistenciaQuery,
  );

  const persister = useMemo(
    () => createAsyncStoragePersister({
      storage: criarArmazenamentoPersistenciaQuery(estadoPersistencia.epoch),
      key: 'CAD_VISITA_QUERY_CACHE_V1',
      throttleTime: 800,
    }),
    [estadoPersistencia.epoch],
  );

  useEffect(() => {
    if (!carregando) setCarregamentoInicialResolvido(true);
  }, [carregando]);

  // Exibe o bloqueio somente no boot frio. Revalidações posteriores nunca desmontam a tela.
  if (deveMostrarValidacaoInicial(carregando, carregamentoInicialResolvido)) {
    return <div className="flex min-h-dvh items-center justify-center text-muted-foreground">Validando acesso…</div>;
  }

  // Durante o logout, o provider é desmontado e o armazenamento já está bloqueado
  // pela geração anterior. Nenhum evento do QueryCache pode regravar a chave.
  if (estadoPersistencia.pausada) return <>{children}</>;

  const buster = JSON.stringify({
    userId: sessao?.user.id ?? null,
    organizationId: perfil?.organization_id ?? null,
    role: perfil?.role ?? null,
    organizationStatus: perfil?.organization?.status ?? null,
  });

  // O buster faz parte da identidade do provider: a persistência é restaurada
  // novamente quando muda o usuário, a organização ou o papel.
  return (
    <PersistQueryClientProvider
      key={`${estadoPersistencia.epoch}:${buster}`}
      client={client}
      persistOptions={{ persister, buster, maxAge: 604800000 }}
    >
      {children}
    </PersistQueryClientProvider>
  );
}
