import { useMemo, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { idbStorage } from '@/cad/lib/queryPersistence';
import { useAuth } from '@/cad/features/auth/AuthProvider';
export function OfflineQueryCache({ children }: { children: ReactNode }) {
 const client=useQueryClient(); const {sessao}=useAuth();
 const persister=useMemo(()=>createAsyncStoragePersister({storage:idbStorage,key:'CAD_VISITA_QUERY_CACHE_V1',throttleTime:800}),[]);
 return <PersistQueryClientProvider client={client} persistOptions={{persister,buster:sessao?.user.id ?? 'signed-out',maxAge:604800000}}>{children}</PersistQueryClientProvider>;
}
