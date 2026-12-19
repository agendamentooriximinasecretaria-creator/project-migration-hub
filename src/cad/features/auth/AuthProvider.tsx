import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { accessForRole } from '@/lib/cad-access';
import { applySuspendedOrganizationWriteGate } from '@/cad/lib/organization-write-access';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import type { Session } from '@supabase/supabase-js';
import { modoDemo, supabase } from '@/cad/lib/supabase';
import { USUARIO_DEMO } from '@/cad/demo/localDb';
import { contarPendenciasLocais, definirContextoOffline, estaOnline } from '@/cad/features/offline';
import { idbStorage } from '@/cad/lib/queryPersistence';
import type { AppRole, Organization, UserWithRole } from '@/cad/lib/types';
import { analisarEventoAuth } from '@/cad/features/auth/authTransition';
import { encerrarSessaoLocal, executarLogoutComConfirmacao } from './logoutProtection';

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
  const perfilRef = useRef<UserWithRole | null>(perfil);
  const userIdRef = useRef<string | null>(null);
  const authEventRecebidoRef = useRef(false);
  const bootResolvidoRef = useRef(false);
  const requisicaoPerfilRef = useRef(0);
  const logoutIniciadoRef = useRef(false);
  perfilRef.current = perfil;

  const carregarPerfil = useCallback(async (sessaoAtual: Session | null, silencioso = false) => {
    const requisicaoAtual = ++requisicaoPerfilRef.current;
    const userIdAtual = sessaoAtual?.user.id ?? null;
    if (modoDemo) return;
    if (!supabase) return;
    if (!sessaoAtual?.user) {
      definirContextoOffline(null, null);
      perfilRef.current = null;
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

    if (requisicaoAtual !== requisicaoPerfilRef.current || userIdRef.current !== userIdAtual) return;
    if (error || !data) {
      if (error && silencioso && perfilRef.current?.id === userIdAtual) return;
      definirContextoOffline(null, null);
      if (error) {
        setErroPerfil(
          'Não foi possível carregar seu acesso. Verifique sua conexão e tente novamente.',
        );
      } else {
        setErroPerfil('Seu usuário ainda não tem perfil. Peça ao administrador para liberar o acesso.');
      }
      perfilRef.current = null;
      setPerfil(null);
      return;
    }
    const perfilData = data as unknown as UserWithRole & { user_roles?: { id: string; role: AppRole }[] };
    const roles = (perfilData.user_roles ?? []) as { id: string; role: AppRole }[];
    const papel = roles[0]?.role ?? 'consulta';
    let organizacao: Organization | null = null;
    if (perfilData.organization_id && papel !== 'super_admin') {
      let respostaOrganizacao: { data: unknown; error: unknown };
      try {
        const resposta = await supabase
          .from('organizations')
          .select('*')
          .eq('id', perfilData.organization_id)
          .maybeSingle();
        respostaOrganizacao = { data: resposta.data, error: resposta.error };
      } catch (falha) {
        respostaOrganizacao = { data: null, error: falha };
      }
      if (requisicaoAtual !== requisicaoPerfilRef.current || userIdRef.current !== userIdAtual) return;
      if (respostaOrganizacao.error) {
        if (silencioso && perfilRef.current?.id === userIdAtual) return;
        definirContextoOffline(null, null);
        setErroPerfil('Não foi possível validar sua organização. Verifique sua conexão e tente novamente.');
        perfilRef.current = null;
        setPerfil(null);
        return;
      }
      if (respostaOrganizacao.data) {
        organizacao = respostaOrganizacao.data as Organization;
      }
    }
    const organizacaoAtiva =
      papel === 'super_admin'
        ? true
        : Boolean(perfilData.organization_id && ['active', 'suspended'].includes(organizacao?.status ?? ''));
    const organizationId =
      perfilData.active && papel !== 'super_admin' && organizacaoAtiva
        ? perfilData.organization_id
        : null;

    if (!perfilData.active || !organizacaoAtiva) {
      definirContextoOffline(null, null);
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
    perfilRef.current = perfilAtual;
    setPerfil(perfilAtual);

  }, [queryClient]);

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
        if (!montado || authEventRecebidoRef.current) return;
        userIdRef.current = data.session?.user.id ?? null;
        setSessao(data.session);
        await carregarPerfil(data.session);
        if (montado && !authEventRecebidoRef.current && userIdRef.current === (data.session?.user.id ?? null)) {
          bootResolvidoRef.current = true;
          setCarregando(false);
        }
      })
      .catch(() => {
        if (montado && !authEventRecebidoRef.current) {
          bootResolvidoRef.current = true;
          setCarregando(false);
        }
      });

    const { data: inscricao } = supabase.auth.onAuthStateChange((evento, novaSessao) => {
      authEventRecebidoRef.current = true;
      const novoUserId = novaSessao?.user.id ?? null;
      const userIdAnterior = userIdRef.current;
      userIdRef.current = novoUserId;
      setSessao(novaSessao);

      // O logout é um estado terminal desta sessão: não revalida perfil nem invalida
      // rotas privadas. O AuthGate redireciona quando recebe sessao=null.
      if (evento === 'SIGNED_OUT') {
        requisicaoPerfilRef.current += 1;
        perfilRef.current = null;
        setPerfil(null);
        setErroPerfil(null);
        bootResolvidoRef.current = true;
        setCarregando(false);

        // No logout iniciado pelo botão, a própria função sair() já faz a limpeza.
        // Em encerramentos externos (outra aba/sessão), este listener limpa uma vez.
        if (!logoutIniciadoRef.current) {
          definirContextoOffline(null, null);
          queryClient.clear();
          void idbStorage.removeItem('CAD_VISITA_QUERY_CACHE_V1');
        }
        return;
      }

      if (evento === 'SIGNED_IN') logoutIniciadoRef.current = false;

      const transicao = analisarEventoAuth(
        evento,
        userIdAnterior,
        novoUserId,
        bootResolvidoRef.current,
      );
      if (transicao.limparCache) {
        definirContextoOffline(null, null);
        queryClient.clear();
        void idbStorage.removeItem('CAD_VISITA_QUERY_CACHE_V1');
        if (novoUserId) void router.invalidate();
      }
      if (transicao.mostrarCarregamento) setCarregando(true);
      if (!transicao.revalidarPerfil) return;

      window.setTimeout(() => {
        if (!montado) return;
        void carregarPerfil(novaSessao, transicao.silencioso).finally(() => {
          if (!montado) return;
          if (!bootResolvidoRef.current) bootResolvidoRef.current = true;
          if (transicao.mostrarCarregamento) setCarregando(false);
        });
      }, 0);
    });
    return () => {
      montado = false;
      inscricao.subscription.unsubscribe();
    };
  }, [carregarPerfil]);

  // Revalida o vínculo quando o app volta ao primeiro plano, recupera a rede e a cada minuto.
  // Organizações suspensas continuam autenticadas em modo somente leitura.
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
      setPerfil(null);
      perfilRef.current = null;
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
        if (!organizacaoAtual || !['active', 'suspended'].includes(organizacaoAtual.status ?? '')) {
          await revogarAcessoLocal();
        }
      } catch {
        // Falhas de rede não encerram a sessão; a próxima retomada tenta novamente.
      } finally {
        verificando = false;
      }
    };

    const aoRetomar = () => {
      if (document.visibilityState === 'visible') void verificarAcesso();
    };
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
      userIdRef.current = null;
      requisicaoPerfilRef.current += 1;
      setSessao(null);
      perfilRef.current = null;
      setPerfil(null);
      setErroPerfil(null);
      definirContextoOffline(null, null);
      setCarregando(false);
      return;
    }
    if (!supabase || logoutIniciadoRef.current) return;

    await executarLogoutComConfirmacao(
      contarPendenciasLocais(),
      (mensagem) => window.confirm(mensagem),
      async () => {
        // A identidade desaparece da memória antes de qualquer await. Assim, a
        // LoginPage nunca interpreta a sessão antiga como uma sessão autenticada.
        logoutIniciadoRef.current = true;
        userIdRef.current = null;
        requisicaoPerfilRef.current += 1;
        setSessao(null);
        perfilRef.current = null;
        setPerfil(null);
        setErroPerfil(null);
        bootResolvidoRef.current = true;
        definirContextoOffline(null, null);
        setCarregando(false);

        // scope=local remove a sessão local antes da tentativa remota de revogação.
        // Não aguardamos a rede para liberar a interface; falha remota não reautentica.
        try {
          void encerrarSessaoLocal(supabase.auth).catch(() => undefined);
        } catch {
          // O estado local do React já foi encerrado; a navegação não fica bloqueada.
        }

        try {
          try {
            await queryClient.cancelQueries();
          } catch {
            // O cancelamento de consultas não pode impedir o encerramento da sessão.
          }
          queryClient.clear();
          await idbStorage.removeItem('CAD_VISITA_QUERY_CACHE_V1');
        } finally {
          // A limpeza de cache nunca pode deixar o AuthGate preso em "Carregando…".
          setCarregando(false);
        }
      },
    );
  }, [queryClient]);

  const recarregarPerfil = useCallback(async () => {
    if (modoDemo) {
      setSessao(SESSAO_DEMO);
      setPerfil(USUARIO_DEMO);
      return;
    }
    const { data } = supabase ? await supabase.auth.getSession() : { data: { session: null } };
    userIdRef.current = data.session?.user.id ?? null;
    setSessao(data.session);
    await carregarPerfil(data.session);
  }, [carregarPerfil]);

  const valor = useMemo<ContextoAuth>(() => {
    const role = perfil?.role ?? null;
    const access = accessForRole(role, perfil?.active ?? false);
    const organizationSuspended = perfil?.organization?.status === 'suspended';
    return {
      sessao,
      perfil,
      carregando,
      erroPerfil,
      role,
      ...access,
      canWrite: applySuspendedOrganizationWriteGate(perfil?.organization?.status, access.canWrite),
      canManage: applySuspendedOrganizationWriteGate(perfil?.organization?.status, access.canManage),
      podeGerenciar: applySuspendedOrganizationWriteGate(perfil?.organization?.status, access.canManage),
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
