import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from '@/lib/cad-navigation';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Calendar,
  Check,
  ClipboardList,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  Upload,
  UserCog,
  Users,
  UsersRound,
  WifiOff,
  X,
} from 'lucide-react';
import { cn, formatarDataHora } from '@/cad/lib/utils';
import { ROLE_LABEL } from '@/cad/lib/constants';
import { modoDemo } from '@/cad/lib/supabase';
import { isOrganizationModuleEnabled, type OrganizationModuleKey } from '@/cad/lib/module-access';
import { useAuth } from '@/cad/features/auth/AuthProvider';
import { useMarkNotificationRead, useNotifications, useOrganization } from '@/cad/features/hooks';
import { useOfflineStatus } from '@/cad/features/offline';
import { EncerrarTurnoButton } from './EncerrarTurnoButton';
import { alternarTema, obterTema, type Tema } from '@/cad/lib/theme';
import { GlobalSearchBox } from './GlobalSearchBox';
import { applyCadOfflineUpdate, CAD_PWA_UPDATE_EVENT } from '@/lib/cad-pwa';
import { toast } from 'sonner';
import { useMasterOrganizationDraft } from '@/cad/features/master/MasterOrganizationDraftProvider';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from './ui';

const ITENS_PRINCIPAIS = [
  { para: '/dashboard', rotulo: 'Visão geral', icone: LayoutDashboard, exato: true },
  { para: '/cidadaos', rotulo: 'Cadastro de cidadãos', icone: UsersRound },
  { para: '/inclusoes', rotulo: 'Inclusão técnica', icone: ClipboardList },
  { para: '/atualizacoes', rotulo: 'Atualização cadastral', icone: RefreshCw },
  { para: '/agenda', rotulo: 'Agenda de visitas', icone: Calendar },
  { para: '/visitas', rotulo: 'Visitas domiciliares', icone: ShieldCheck },
  { para: '/historico', rotulo: 'Histórico de atendimentos', icone: History },
  { para: '/pendencias', rotulo: 'Central de pendências', icone: AlertTriangle },
] as const;

const ITENS_GESTAO = [
  { para: '/equipe', rotulo: 'Equipe e servidores', icone: Users },
  { para: '/relatorios', rotulo: 'Relatórios e indicadores', icone: BarChart3 },
  { para: '/metas', rotulo: 'Painel IGD-PBF', icone: BarChart3, modulo: 'module_igd_pbf' },
  { para: '/roteirizacao', rotulo: 'Roteirização GPS', icone: UsersRound, modulo: 'module_field_gps' },
  { para: '/importacao', rotulo: 'Importação CECAD', icone: Upload, gestao: true, modulo: 'module_cecad_import' },
  { para: '/usuarios', rotulo: 'Gestão de usuários', icone: UserCog, gestao: true },
  { para: '/configuracoes', rotulo: 'Configurações', icone: Settings, gestao: true },
] as const;

export function AppShell({ children }: { children?: React.ReactNode  | undefined}) {
  const { perfil, sair, canWrite, canManage, ehMaster } = useAuth();
  const { hasDraft: cadastroOrganizacaoPendente } = useMasterOrganizationDraft();
  const [menuAberto, setMenuAberto] = useState(false);
  const [tema, setTema] = useState<Tema>(obterTema());
  const [atualizacaoDisponivel, setAtualizacaoDisponivel] = useState(false);
  const local = useLocation();
  const navegar = useNavigate();
  const { data: notificacoes } = useNotifications(!ehMaster);
  const { data: organizacaoAtual } = useOrganization(!ehMaster);
  const logoOrganizacao = organizacaoAtual ? organizacaoAtual.logo_url : perfil?.organization?.logo_url;
  const nomeOrganizacao = organizacaoAtual?.name ?? perfil?.organization?.name ?? 'Área da organização';
  const marcarLida = useMarkNotificationRead();
  const { online, pendentes, sincronizando, sincronizar } = useOfflineStatus();

  useEffect(() => {
    setMenuAberto(false);
  }, [local.pathname]);

  useEffect(() => {
    const atualizar = () => setTema(obterTema());
    window.addEventListener('cad-tema-alterado', atualizar);
    return () => window.removeEventListener('cad-tema-alterado', atualizar);
  }, []);

  useEffect(() => {
    const avisarAtualizacao = () => setAtualizacaoDisponivel(true);
    window.addEventListener(CAD_PWA_UPDATE_EVENT, avisarAtualizacao);
    return () => window.removeEventListener(CAD_PWA_UPDATE_EVENT, avisarAtualizacao);
  }, []);

  const alertasCriticos = (notificacoes ?? []).filter((n) => n.type === 'urgente' || n.type === 'atraso').length;
  const notificacoesPrioritarias = [...(notificacoes ?? [])]
    .sort((a, b) => {
      const prioridade = (tipo: string | null) => tipo === 'urgente' ? 0 : tipo === 'atraso' ? 1 : 2;
      return prioridade(a.type) - prioridade(b.type) || b.created_at.localeCompare(a.created_at);
    })
    .slice(0, 5);

  const navegacaoOperacional = (
    <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto" aria-label="Menu principal">
      <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Operação</p>
      {ITENS_PRINCIPAIS.map((item) => (
        <NavLink
          key={item.para}
          to={item.para}
          end={'exato' in item ? item.exato : false}
          className={({ isActive }) => cn('nav-link', isActive && 'nav-link-active')}
        >
          <item.icone className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
          <span className="min-w-0 break-words leading-snug">{item.rotulo}</span>
        </NavLink>
      ))}
      <p className="px-3 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Gestão</p>
      {ITENS_GESTAO.filter((item) => !('gestao' in item && item.gestao) || canManage).map((item) => {
        const moduleKey = 'modulo' in item ? item.modulo as OrganizationModuleKey : null;
        const enabled = !moduleKey || isOrganizationModuleEnabled(perfil?.organization, moduleKey);
        if (!enabled) return <div key={item.para} aria-disabled="true" title="Não contratado nesta licença" className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-muted-foreground/70"><item.icone className="h-[18px] w-[18px] shrink-0" aria-hidden="true" /><span className="min-w-0 flex-1 break-words leading-snug">{item.rotulo}</span><span className="rounded bg-muted px-1.5 py-0.5 text-[10px]">Não contratado</span></div>;
        return <NavLink key={item.para} to={item.para} className={({ isActive }) => cn('nav-link', isActive && 'nav-link-active')}><item.icone className="h-[18px] w-[18px] shrink-0" aria-hidden="true" /><span className="min-w-0 break-words leading-snug">{item.rotulo}</span></NavLink>;
      })}
    </nav>
  );
  const navegacao = ehMaster ? (
    <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto" aria-label="Menu da plataforma">
      <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Plataforma</p>
      <NavLink to="/admin" className={({ isActive }) => cn('nav-link', isActive && 'nav-link-active')}>
        <ShieldCheck className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
        Organizações
      </NavLink>
    </nav>
  ) : navegacaoOperacional;


  const organizacaoSuspensa = perfil?.organization?.status === 'suspended';

  return (
    <div className="min-h-dvh bg-background lg:flex">
      <aside className="hidden w-64 shrink-0 border-r border-border bg-card px-3 py-4 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col">
        <Link to="/" className="mb-5 flex items-center gap-2.5 px-1">
          {logoOrganizacao ? (
            <img src={logoOrganizacao} alt={`Brasão de ${nomeOrganizacao}`} className="h-10 w-10 shrink-0 rounded-xl border border-border bg-card object-contain p-1" />
          ) : (
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-white">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold leading-tight text-foreground">CADvisita.app</span>
            <span
            title={ehMaster ? 'Painel global da plataforma' : nomeOrganizacao}
            className="block max-w-[180px] whitespace-normal break-words text-[11px] leading-snug text-muted-foreground"
          >
            {ehMaster ? 'Painel global da plataforma' : nomeOrganizacao}
          </span>
          </span>
        </Link>
        {navegacao}
        <p className="mt-3 px-3 text-[11px] text-muted-foreground">{ehMaster ? 'Administração global de organizações' : 'Sistema de gestão e acompanhamento de visitas domiciliares'}</p>
      </aside>

      {menuAberto ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button type="button" aria-label="Fechar menu" className="absolute inset-0 bg-slate-950/45" onClick={() => setMenuAberto(false)} />
          <div className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-card px-3 py-4 shadow-pop">
            <div className="mb-4 flex items-center justify-between px-1">
              <span className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white">
                  <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="text-sm font-bold text-foreground">CADvisita.app</span>
              </span>
              <Button variant="ghost" size="icon" onClick={() => setMenuAberto(false)} aria-label="Fechar menu">
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
            {navegacao}
          </div>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-border bg-card/95 px-3 py-2.5 backdrop-blur sm:px-5">
          <Button variant="outline" size="icon" onClick={() => setMenuAberto(true)} aria-label="Abrir menu" className="lg:hidden">
            <Menu className="h-4 w-4" aria-hidden="true" />
          </Button>
          {!ehMaster ? (
            <div className="flex min-w-0 items-center gap-2 md:hidden">
              {logoOrganizacao ? (
                <img src={logoOrganizacao} alt="" className="h-7 w-7 shrink-0 rounded-md border border-border bg-card object-contain p-0.5" />
              ) : (
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-brand-600 text-white"><ShieldCheck className="h-4 w-4" aria-hidden="true" /></span>
              )}
              <span
                title={nomeOrganizacao}
                className="max-w-[34vw] whitespace-normal break-words text-xs font-semibold leading-tight text-foreground"
              >
                {nomeOrganizacao}
              </span>
            </div>
          ) : null}
          {!ehMaster ? (
            <div className="hidden flex-1 md:block"><GlobalSearchBox className="relative max-w-md" /></div>
          ) : <div className="hidden flex-1 text-sm font-medium text-muted-foreground md:block">Administração global</div>}
          <div className="flex-1 md:hidden" />
          <Button variant="ghost" size="icon" asChild aria-label="Buscar" className="md:hidden">
            <Link to="/busca">
              <Search className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>

          {!ehMaster && !modoDemo && (!online || pendentes > 0) ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => void sincronizar()}
              disabled={!online || sincronizando}
              title={online ? 'Enviar operações pendentes para o servidor' : 'Sem conexão — operações serão sincronizadas ao reconectar'}
              aria-label={online ? `${pendentes} operação(ões) pendente(s); sincronizar agora` : `Offline${pendentes ? `, ${pendentes} operação(ões) na fila` : ''}`}
              className="gap-1.5 px-2"
            >
              {!online ? (
                <WifiOff className="h-4 w-4 text-amber-600" aria-hidden="true" />
              ) : (
                <RefreshCw className={`h-4 w-4 ${sincronizando ? 'animate-spin' : ''}`} aria-hidden="true" />
              )}
              <span className="hidden text-xs sm:inline">
                {!online ? `Offline${pendentes > 0 ? ` · ${pendentes}` : ''}` : `${pendentes} pendente(s)`}
              </span>
            </Button>
          ) : null}

{!ehMaster && canWrite ? (
          <Button size="sm" asChild className="shrink-0 px-2.5 sm:px-3">
            <Link to="/casos/novo?tipo=inclusao" title="Novo atendimento">
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Novo Atendimento</span>
              <span className="sm:hidden">Novo</span>
            </Link>
          </Button>
          ) : null}

          {!ehMaster ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label={`Alertas críticos (${alertasCriticos})`} className="relative">
                <Bell className="h-4 w-4" aria-hidden="true" />
                {alertasCriticos > 0 ? (
                  <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-white">
                    {alertasCriticos > 9 ? '9+' : alertasCriticos}
                  </span>
                ) : null}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-80 max-w-[90vw]">
              <p className="px-2.5 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">5 principais pendências</p>
              {notificacoesPrioritarias.length === 0 ? (
                <p className="px-2.5 py-4 text-sm text-muted-foreground">Nenhuma pendência crítica.</p>
              ) : (
                notificacoesPrioritarias.map((n) => (
                  <DropdownMenuItem
                    key={n.id}
                    className={cn('flex-col items-start gap-0.5', !n.read_at && 'bg-brand-50/60 dark:bg-slate-800/60')}
                    onClick={() => {
                      if (!n.read_at) marcarLida.mutate(n.id);
                      if (n.link) navegar(n.link);
                    }}
                  >
                    <span className="flex items-center gap-1.5 font-medium">
                      {!n.read_at ? <span className="h-1.5 w-1.5 rounded-full bg-brand-600" /> : <Check className="h-3 w-3" />}
                      {n.title}
                    </span>
                    {n.message ? <span className="text-xs text-muted-foreground">{n.message}</span> : null}
                    <span className="text-[10px] text-muted-foreground">{formatarDataHora(n.created_at)}</span>
                  </DropdownMenuItem>
                ))
              )}
            </DropdownMenuContent>
          </DropdownMenu>
) : null}


          <Button
            variant="ghost"
            size="icon"
            aria-label={tema === 'escuro' ? 'Usar tema claro' : 'Usar tema escuro'}
            onClick={() => setTema(alternarTema())}
          >
            {tema === 'escuro' ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="flex items-center gap-2 rounded-xl px-2 py-1.5 text-left hover:bg-muted"
                aria-label="Menu do usuário"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white">
                  {(perfil?.full_name ?? '?').slice(0, 1).toUpperCase()}
                </span>
                <span className="hidden min-w-0 sm:block">
                  <span
                    title={perfil?.full_name}
                    className="block max-w-[160px] whitespace-normal break-words text-sm font-semibold leading-tight text-foreground"
                  >
                    {perfil?.full_name}
                  </span>
                  <span className="block text-[11px] text-muted-foreground">{perfil ? ROLE_LABEL[perfil.role] : ''}</span>
                </span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <div className="px-2.5 py-2">
                <p className="text-sm font-semibold">{perfil?.full_name}</p>
                <p className="text-xs text-muted-foreground">{perfil?.email}</p>
              </div>
              <div className="my-1 h-px bg-border" />
              {canManage ? (
                <DropdownMenuItem onClick={() => navegar('/configuracoes')}>
                  <Settings className="h-4 w-4" aria-hidden="true" /> Configurações
                </DropdownMenuItem>
              ) : null}
              {!ehMaster ? <EncerrarTurnoButton variant="ghost" className="w-full justify-start" /> : null}
              <DropdownMenuItem onClick={() => void sair()}>
                <LogOut className="h-4 w-4" aria-hidden="true" /> Sair da conta
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>

        {atualizacaoDisponivel ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-950 dark:border-sky-900 dark:bg-sky-950/30 dark:text-sky-100" role="status" aria-live="polite">
            <div className="min-w-0 flex-1">
              <p className="font-semibold">Nova versão do CADvisita disponível</p>
              {cadastroOrganizacaoPendente ? (
                <p className="text-xs text-amber-800 dark:text-amber-200">Existe um cadastro de prefeitura não concluído. Finalize-o antes de atualizar para não perder os dados preenchidos.</p>
              ) : (
                <p className="text-xs text-sky-800 dark:text-sky-200">O sistema não será recarregado sozinho. Você decide quando aplicar a atualização.</p>
              )}
            </div>
            <div className="flex shrink-0 gap-2">
              <Button size="sm" variant="outline" onClick={() => setAtualizacaoDisponivel(false)}>Atualizar depois</Button>
              {!cadastroOrganizacaoPendente ? (
                <Button size="sm" onClick={() => {
                  void applyCadOfflineUpdate().catch(() => toast.error('Não foi possível aplicar a atualização agora. Tente novamente mais tarde.'));
                }}>Atualizar agora</Button>
              ) : null}
            </div>
          </div>
        ) : null}

        {organizacaoSuspensa ? (
          <div className="border-b border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200" role="status">
            <strong>Modo somente leitura.</strong> Esta organização foi suspensa administrativamente pelo Master Global. O acesso permanece em modo de consulta; novos cadastros, gravações e alterações estão bloqueados. Entre em contato com a administração da plataforma para regularizar a situação.
          </div>
        ) : null}
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
          {children ?? <Outlet />}
        </main>
      </div>
    </div>
  );
}
