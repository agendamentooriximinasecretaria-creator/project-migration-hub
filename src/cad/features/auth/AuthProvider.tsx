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
import { definirContextoOffline, estaOnline } from '@/cad/features/offline';
import { idbStorage } from '@/cad/lib/queryPersistence';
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
    const organizacaoAtiva =
      papel === 'super_admin'
        ? true
        : Boolean(perfilData.organization_id && organizacao?.status === 'active');
    const organizationId =
      perfilData.active && papel !== 'super_admin' && organizacaoAtiva
        ? perfilData.organization_id
        : null;

    if (!perfilData.active || !organizacaoAtiva) {
      definirContextoOffline(null, null);
      queryClient.clear();
      void idbStorage.removeItem('CAD_VISITA_QUERY_CACHE_V1');
    } else {
      definirContextoOffline(sessaoAtual.user.id, organizationId);
    }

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

  // Revalida o vínculo quando o app volta ao primeiro plano, recupera a rede e a cada minuto.
  // Uma suspensão limpa o cache local e encerra a sessão neste navegador.
  useEffect(() => {
    const userId = sessao?.user.id;
    if (modoDemo || !supabase || !userId) return;

    let ativo = true;
    let verificando = false;
    let revogando = false;

    const revogarAcessoLocal = async () => {
      if (!ativo || revogando) return;
      revogando = true;
      definirContextoOffline(null, null);
      queryClient.clear();
      setPerfil(null);
      setErroPerfil('Seu acesso foi suspenso ou a organização está indisponível. Entre em contato com o administrador.');
      await idbStorage.removeItem('CAD_VISITA_QUERY_CACHE_V1');
      try {
        await supabase.auth.signOut({ scope: 'local' });
      } finally {
        if (ativo) await router.navigate({ to: '/login', replace: true });
      }
    };

    const verificarAcesso = async () => {
      if (!ativo || verificando || !estaOnline()) return;
      verificando = true;
      try {
        const { data: perfilAtual, error: perfilError } = await supabase
          .from('profiles')
          .select('active, organization_id, user_roles(role)')
          .eq('id', userId)
          .maybeSingle();

        if (!ativo || perfilError) return;
        if (!perfilAtual || perfilAtual.active !== true) {
          await revogarAcessoLocal();
          return;
        }

        const papeis = (perfilAtual.user_roles ?? []) as { role: AppRole }[];
        if (papeis[0]?.role === 'super_admin') return;
        if (!perfilAtual.organization_id) {
          await revogarAcessoLocal();
          return;
        }

        const { data: organizacaoAtual, error: organizacaoError } = await supabase
          .from('organizations')
          .select('status')
          .eq('id', perfilAtual.organization_id)
          .maybeSingle();

        if (!ativo || organizacaoError) return;
        if (!organizacaoAtual || organizacaoAtual.status !== 'active') {
          await revogarAcessoLocal();
        }
      } catch {
        // Falhas de rede não encerram a sessão; a próxima retomada tenta novamente.
      } finally {
        verificando = false;
      }
    };

    const aoRetomar = () => { void verificarAcesso(); };
    window.addEventListener('focus', aoRetomar);
    window.addEventListener('online', aoRetomar);
    document.addEventListener('visibilitychange', aoRetomar);
    const intervalo = window.setInterval(aoRetomar, 60_000);
    void verificarAcesso();

    return () => {
      ativo = false;
      window.clearInterval(intervalo);
      window.removeEventListener('focus', aoRetomar);
      window.removeEventListener('online', aoRetomar);
      document.removeEventListener('visibilitychange', aoRetomar);
    };
  }, [sessao?.user.id]);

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
    await idbStorage.removeItem('CAD_VISITA_QUERY_CACHE_V1');
    await supabase.auth.signOut({ scope: 'local' });
    setPerfil(null);
    await router.navigate({ to: '/login', replace: true });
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
