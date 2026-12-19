import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from '@/lib/cad-navigation';
import { ArrowLeft, ArrowRight, Eye, EyeOff, Loader2, LogIn, ShieldCheck, LockKeyhole } from 'lucide-react';
import { Button, Input, Label } from '@/cad/components/ui';
import { supabase, modoDemo } from '@/cad/lib/supabase';
import { useAuth } from './AuthProvider';
import { deveEncerrarSessaoPorTenantMismatch, encerrarSessaoLocal } from './logoutProtection';
import { presentationHrefFromHostname, tenantSlugFromHostname } from '@/cad/lib/tenant-domain';
import type { Database } from '@/integrations/supabase/types';

function traduzirErro(mensagem: string): string {
  const texto = mensagem.toLowerCase();
  if (texto.includes('invalid login credentials')) return 'E-mail ou senha inválidos.';
  if (texto.includes('email not confirmed')) return 'Confirme seu e-mail antes de entrar.';
  if (texto.includes('too many requests')) return 'Muitas tentativas. Aguarde alguns minutos.';
  if (texto.includes('network')) return 'Falha de conexão com o servidor. Verifique sua internet.';
  return 'Não foi possível entrar. Tente novamente.';
}

export function LoginPage() {
  const { entrar, sessao, ehMaster, carregando, perfil } = useAuth();
  const navegar = useNavigate();
  const [tenantSlug, setTenantSlug] = useState<string | null>(null);
  const [tenantBrand, setTenantBrand] = useState<Database['public']['Functions']['fn_get_public_organization_branding']['Returns'][number] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const presentationHref = typeof window !== 'undefined' ? presentationHrefFromHostname(window.location.hostname) : '/';

  useEffect(() => {
    const slug = typeof window !== 'undefined' ? tenantSlugFromHostname(window.location.hostname) : null;
    setTenantSlug(slug);
    const client = supabase;
    if (!slug || !client) return;
    let ativo = true;
    void client.rpc('fn_get_public_organization_branding', { p_slug: slug }).then(({ data, error }) => {
      if (!ativo || error) return;
      setTenantBrand(data?.[0] ?? null);
    });
    return () => { ativo = false; };
  }, []);

  useEffect(() => {
    if (!sessao || carregando) return;
    if (deveEncerrarSessaoPorTenantMismatch(tenantSlug, perfil?.organization?.slug)) {
      if (supabase) void encerrarSessaoLocal(supabase.auth);
      setErro('Este acesso pertence a outro município. Entre pelo endereço institucional da sua organização.');
      return;
    }
    void navegar(ehMaster ? '/admin' : '/dashboard');
  }, [sessao, carregando, ehMaster, navegar, tenantSlug, perfil?.organization?.slug]);

  const [email, setEmail] = useState(modoDemo ? 'demo@cad.local' : '');
  const [senha, setSenha] = useState(modoDemo ? 'demo' : '');
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [aviso, setAviso] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function aoEnviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErro(null);
    setAviso('');
    setEnviando(true);
    try {
      await entrar(email.trim(), senha);
    } catch (falha) {
      const mensagem = falha instanceof Error ? falha.message : String(falha);
      setErro(traduzirErro(mensagem));
    } finally {
      setEnviando(false);
    }
  }

  async function recuperarSenha() {
    if (!supabase || !email.trim()) {
      setAviso('Informe seu e-mail para receber o link de recuperação.');
      return;
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: window.location.origin + '/reset-password?flow=recovery',
    });
    setAviso(error ? 'Não foi possível enviar. Confira o e-mail informado.' : 'Confira seu e-mail para redefinir a senha.');
  }

  return (
    <main className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-background">
      <div className="pointer-events-none absolute -left-32 top-10 -z-10 h-96 w-96 rounded-full bg-brand-500/10 blur-[100px]" />
      <div className="pointer-events-none absolute -right-32 bottom-0 -z-10 h-[420px] w-[420px] rounded-full bg-accent-500/10 blur-[110px]" />
      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
        <a href={presentationHref} className="mb-7 inline-flex w-fit items-center gap-2 rounded-xl px-3 py-2 text-xs font-extrabold text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground" aria-label="Voltar para a página inicial">
          <ArrowLeft className="h-4 w-4" /><span>Voltar para a apresentação inicial</span>
        </a>
        <div className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-8 lg:grid-cols-[1.05fr_.95fr] lg:gap-16">
          <section className="relative hidden min-h-[570px] flex-col justify-between overflow-hidden rounded-[2rem] bg-gradient-to-br from-brand-950 via-brand-900 to-brand-700 p-9 text-white shadow-pop lg:flex xl:p-12">
            <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full border border-white/10" />
            <div className="pointer-events-none absolute -right-5 -top-5 h-48 w-48 rounded-full border border-white/10" />
            <div className="pointer-events-none absolute -bottom-28 -left-16 h-80 w-80 rounded-full bg-accent-400/10 blur-3xl" />
            <div className="relative">
              <div className="flex items-center gap-3">
                {tenantBrand?.logo_url ? <img src={tenantBrand.logo_url} alt={'Brasão de ' + tenantBrand.organization_name} className="h-14 w-14 rounded-2xl border border-white/20 bg-white/95 object-contain p-1.5 shadow-card" /> : <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/15 bg-white/10 text-white shadow-card backdrop-blur"><ShieldCheck className="h-7 w-7" /></span>}
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/65">Plataforma de gestão social</p>
                  <h1 className="mt-1 text-xl font-extrabold tracking-tight">{tenantBrand?.organization_name ?? 'CADvisita.app'}</h1>
                  {tenantBrand?.city ? <p className="mt-0.5 text-xs text-white/65">{tenantBrand.city}{tenantBrand.state ? ' / ' + tenantBrand.state : ''}</p> : null}
                </div>
              </div>
              <div className="mt-16 max-w-xl">
                <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-white/80 backdrop-blur"><span className="h-1.5 w-1.5 rounded-full bg-accent-300" />Acesso institucional</span>
                <h2 className="mt-6 text-4xl font-extrabold leading-[1.08] tracking-[-0.035em] xl:text-5xl">Gestão de visitas domiciliares com mais contexto e organização.</h2>
                <p className="mt-5 max-w-lg text-sm leading-7 text-white/70">Cadastro de cidadãos, inclusão técnica, atualização cadastral, agenda de visitas e histórico de atendimentos em um ambiente com perfis de acesso por organização.</p>
              </div>
            </div>
            <div className="relative grid grid-cols-2 gap-3">
              {['Ficha 360° por cidadão','Agenda por equipe','Histórico de atendimentos','Relatórios e exportações'].map(item => <div key={item} className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-[10px] font-semibold text-white/80 backdrop-blur"><ShieldCheck className="h-3.5 w-3.5 shrink-0 text-accent-200" />{item}</div>)}
            </div>
          </section>
          <section className="mx-auto w-full max-w-[470px]">
            <div className="mb-5 flex items-center gap-3 lg:hidden">
              {tenantBrand?.logo_url ? <img src={tenantBrand.logo_url} alt={'Brasão de ' + tenantBrand.organization_name} className="h-12 w-12 rounded-xl border border-border bg-card object-contain p-1 shadow-sm" /> : <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-600 to-brand-800 text-white shadow-card"><ShieldCheck className="h-6 w-6" /></span>}
              <div><p className="text-[10px] font-bold uppercase tracking-wider text-brand-700 dark:text-brand-400">Gestão Social Municipal</p><p className="text-base font-extrabold text-foreground">{tenantBrand?.organization_name ?? 'CADvisita.app'}</p>{tenantBrand?.city ? <p className="text-[10px] text-muted-foreground">{tenantBrand.city}{tenantBrand.state ? ' / ' + tenantBrand.state : ''}</p> : null}</div>
            </div>
            <div className="rounded-[1.75rem] border border-border/70 bg-card/95 p-6 text-card-foreground shadow-pop backdrop-blur-md sm:p-8">
              <div className="mb-7">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-50 to-accent-50 text-brand-700 dark:from-brand-900/30 dark:to-accent-900/20 dark:text-brand-300"><LogIn className="h-5 w-5" /></span>
                <h2 className="mt-5 text-2xl font-extrabold tracking-tight text-foreground">Entrar no sistema</h2>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{modoDemo ? 'Modo demonstração local ativo — os dados de teste ficam no seu navegador.' : 'Use as credenciais fornecidas pelo administrador da sua organização.'}</p>
              </div>
              {tenantSlug && !tenantBrand ? <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-800">Não foi possível carregar a identidade institucional deste subdomínio. O acesso ainda será validado após a autenticação.</p> : null}
              {aviso ? <p role="status" className="mb-4 rounded-xl border border-brand-200 bg-brand-50 px-3 py-2 text-xs text-brand-800">{aviso}</p> : null}
              <form onSubmit={aoEnviar} className="space-y-4" noValidate>
                <div className="space-y-1.5"><Label htmlFor="email" className="text-xs font-bold">E-mail</Label><Input id="email" type="email" autoComplete="username" placeholder="seu.email@instituicao.gov.br" value={email} onChange={event => setEmail(event.target.value)} required className="h-12 rounded-xl border-border/80 bg-background/80 px-4 shadow-sm transition focus-visible:ring-2 focus-visible:ring-brand-500" /></div>
                <div className="space-y-1.5">
                  <Label htmlFor="senha" className="text-xs font-bold">Senha</Label>
                  <div className="relative">
                    <Input id="senha" type={mostrarSenha ? 'text' : 'password'} autoComplete="current-password" placeholder="••••••••" value={senha} onChange={event => setSenha(event.target.value)} required className="h-12 rounded-xl border-border/80 bg-background/80 px-4 pr-12 shadow-sm transition focus-visible:ring-2 focus-visible:ring-brand-500" />
                    <button type="button" onClick={() => setMostrarSenha(value => !value)} className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-xl text-muted-foreground transition hover:text-foreground" aria-label={mostrarSenha ? 'Ocultar senha' : 'Mostrar senha'}>{mostrarSenha ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
                  </div>
                </div>
                {erro ? <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700 dark:bg-rose-950/30 dark:text-rose-200">{erro}</p> : null}
                <Button type="submit" className="h-12 w-full rounded-xl bg-gradient-to-r from-brand-700 to-brand-600 text-sm font-extrabold text-white shadow-card transition duration-300 hover:-translate-y-0.5 hover:from-brand-800 hover:to-brand-700 hover:shadow-pop" disabled={enviando}>
                  {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}{enviando ? 'Aguarde…' : 'Entrar com segurança'}<ArrowRight className="ml-auto h-4 w-4" />
                </Button>
              </form>
              <button type="button" className="mt-5 text-xs font-bold text-brand-700 underline decoration-brand-300 underline-offset-4 transition hover:text-brand-900 dark:text-brand-300 dark:hover:text-brand-100" onClick={() => void recuperarSenha()}>Esqueci minha senha</button>
              <div className="mt-6 flex items-start gap-2.5 border-t border-border/70 pt-5"><LockKeyhole className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" /><p className="text-[10px] leading-5 text-muted-foreground">Acesso restrito a usuários autorizados. O cadastro de novas organizações e seus primeiros administradores é realizado no Painel Global CADvisita.app.</p></div>
            </div>
            <p className="mt-5 text-center text-[10px] leading-5 text-muted-foreground">Ao acessar, utilize somente uma conta autorizada pela sua organização.</p>
          </section>
        </div>
      </div>
    </main>
  );
}
