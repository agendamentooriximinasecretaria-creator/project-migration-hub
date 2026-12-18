import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { accessForRole } from '@/lib/cad-access';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import type { Session } from '@supabase/supabase-js';
import { modoDemo, supabase } from '@/cad/lib/supabase';
import { USUARIO_DEMO } from '@/cad/demo/localDb';
import { definirContextoOffline, estaOnline, falhaDeRede } from '@/cad/features/offline';
import type { AppRole, Organization, UserWithRole } from '@/cad/lib/types';

const SESSAO_DEMO = {
  access_token: 'demo',
  refresh_token: 'demo',
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: 4102444800,
  user: { id: USUARIO_DEMO.id, email: USUARIO_DEMO.email },
} as unknown as Session;

interface ContextoAuth {
  sessao: Session | null;
  perfil: UserWithRole | null;
  carregando: boolean;
  erroPerfil: string | null;
  role: AppRole | null;
  canWrite: boolean;
  canManage: boolean;
  isAdmin: boolean;
  canAudit: boolean;
  podeGerenciar: boolean;
  ehMaster: boolean;
  entrar: (email: string, senha: string) => Promise<void>;
  sair: () => Promise<void>;
  recarregarPerfil: () => Promise<void>;
}

const Contexto = createContext<ContextoAuth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient=useQueryClient(); const router=useRouter();
  const [sessao, setSessao] = useState<Session | null>(modoDemo ? SESSAO_DEMO : null);
  const [perfil, setPerfil] = useState<UserWithRole | null>(modoDemo ? USUARIO_DEMO : null);
  const [carregando, setCarregando] = useState(!modoDemo);
  const [erroPerfil, setErroPerfil] = useState<string | null>(null);

  const carregarPerfil = useCallback(async (sessaoAtual: Session | null) => {
    if (modoDemo) return;
    if (!supabase) return;
    if (!sessaoAtual?.user) {
      definirContextoOffline(null, null);
      setPerfil(null);
      setErroPerfil(null);
      return;
    }

    let data: unknown = null;
    let error: unknown = null;
    try {
      const resposta = await supabase
        .from('profiles')
        .select('*, user_roles(id, role)')
        .eq('id', sessaoAtual.user.id)
        .maybeSingle();
      data = resposta.data;
      error = resposta.error;
    } catch (falha) {
      error = falha;
    }

    if (error || !data) {
      definirContextoOffline(null, null);
      if (error) {
        setErroPerfil(
          'Não foi possível carregar seu acesso. Verifique sua conexão e tente novamente.',
        );
      } else {
        setErroPerfil('Seu usuário ainda não tem perfil. Peça ao administrador para liberar o acesso.');
      }
      setPerfil(null);
      return;
    }
    const perfilData = data as unknown as UserWithRole & { user_roles?: { id: string; role: AppRole }[] };
    const roles = (perfilData.user_roles ?? []) as { id: string; role: AppRole }[];
    const papel = roles[0]?.role ?? 'consulta';
    let organizacao: Organization | null = null;
    if (perfilData.organization_id && papel !== 'super_admin') {
      const respostaOrganizacao = await supabase
        .from('organizations')
        .select('*')
        .eq('id', perfilData.organization_id)
        .maybeSingle();
      if (!respostaOrganizacao.error && respostaOrganizacao.data) {
        organizacao = respostaOrganizacao.data as unknown as Organization;
      }
    }
    const organizationId =
      papel !== 'super_admin' && organizacao?.status === 'active'
        ? perfilData.organization_id
        : null;
    definirContextoOffline(sessaoAtual.user.id, organizationId);
    const perfilAtual: UserWithRole = {
      ...perfilData,
      role: papel,
      user_role_id: roles[0]?.id,
      organization: organizacao,
    };
    setErroPerfil(null);
    setPerfil(perfilAtual);

  }, []);

  useEffect(() => {
    if (modoDemo) return;
    if (!supabase) {
      setCarregando(false);
      return;
    }
    let montado = true;
    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (!montado) return;
        setSessao(data.session);
        await carregarPerfil(data.session);
        if (montado) setCarregando(false);
      })
      .catch(() => {
        if (montado) setCarregando(false);
      });

    const { data: inscricao } = supabase.auth.onAuthStateChange((_evento, novaSessao) => {
      setSessao(novaSessao);
      if (['SIGNED_IN', 'SIGNED_OUT', 'USER_UPDATED'].includes(_evento)) {
        // Resolve the new identity/profile before mounting the tenant-aware offline cache.
        setCarregando(true);
        // Drop in-memory tenant data before another identity/profile is rendered.
        queryClient.clear();
        void router.invalidate();
      }
      setTimeout(() => {
        void carregarPerfil(novaSessao).finally(() => setCarregando(false));
      }, 0);
    });
    return () => {
      montado = false;
      inscricao.subscription.unsubscribe();
    };
  }, [carregarPerfil]);

  const entrar = useCallback(async (email: string, senha: string) => {
    if (modoDemo) {
      setSessao(SESSAO_DEMO);
      setPerfil(USUARIO_DEMO);
      return;
    }
    if (!supabase) throw new Error('Supabase não configurado.');
    const { error } = await supabase.auth.signInWithPassword({ email, password: senha });
    if (error) throw error;
  }, []);

  const sair = useCallback(async () => {
    if (modoDemo) {
      setSessao(null);
      setPerfil(null);
      return;
    }
    if (!supabase) return;
    definirContextoOffline(null, null);
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    await router.navigate({to:"/login",replace:true});
    await import('@/cad/lib/queryPersistence').then(({idbStorage}) => idbStorage.removeItem('CAD_VISITA_QUERY_CACHE_V1')); 
    setPerfil(null);
  }, []);

  const recarregarPerfil = useCallback(async () => {
    if (modoDemo) {
      setSessao(SESSAO_DEMO);
      setPerfil(USUARIO_DEMO);
      return;
    }
    const { data } = supabase ? await supabase.auth.getSession() : { data: { session: null } };
    await carregarPerfil(data.session);
  }, [carregarPerfil]);

  const valor = useMemo<ContextoAuth>(() => {
    const role = perfil?.role ?? null;
    return {
      sessao,
      perfil,
      carregando,
      erroPerfil,
      role,
      ...accessForRole(role, perfil?.active ?? false),
      podeGerenciar: accessForRole(role, perfil?.active ?? false).canManage,
      ehMaster: (perfil?.active ?? false) && role === 'super_admin' && perfil?.organization_id === null,
      entrar,
      sair,
      recarregarPerfil,
    };
  }, [sessao, perfil, carregando, erroPerfil, entrar, sair, recarregarPerfil]);

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useAuth(): ContextoAuth {
  const contexto = useContext(Contexto);
  if (!contexto) throw new Error('useAuth deve ser usado dentro de AuthProvider.');
  return contexto;
}
