import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from '@/lib/cad-navigation';
import { Eye, EyeOff, Loader2, LogIn, ShieldCheck } from 'lucide-react';
import { Button, Input, Label } from '@/cad/components/ui';
import { supabase, modoDemo } from '@/cad/lib/supabase';
import { useAuth } from './AuthProvider';
import { tenantSlugFromHostname } from '@/cad/lib/tenant-domain';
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
    if (tenantSlug && perfil?.organization?.slug !== tenantSlug) {
      void supabase?.auth.signOut();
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
    <main className="flex min-h-dvh flex-col bg-background">
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 py-6 sm:px-6 lg:flex-row lg:items-center lg:gap-16 lg:py-10">
        <section className="mb-8 flex flex-col justify-center lg:mb-0 lg:flex-1">
          <div className="flex items-center gap-3">
            {tenantBrand?.logo_url ? <img src={tenantBrand.logo_url} alt={`Brasão de ${tenantBrand.organization_name}`} className="h-12 w-12 rounded-xl border border-border bg-card object-contain p-1" /> : <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-card"><ShieldCheck className="h-6 w-6" aria-hidden="true" /></div>}
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-brand-700 dark:text-brand-300">Plataforma de gestão social</p>
              <h1 className="text-lg font-bold leading-tight text-foreground">{tenantBrand?.organization_name ?? 'CADvisita.app'}</h1>
              {tenantBrand?.city ? <p className="text-xs text-muted-foreground">{tenantBrand.city}{tenantBrand.state ? ` / ${tenantBrand.state}` : ''}</p> : null}
            </div>
          </div>
          <h2 className="mt-8 max-w-xl text-3xl font-bold leading-tight text-foreground sm:text-4xl">Gestão integrada de visitas domiciliares.</h2>
          <p className="mt-3 max-w-xl text-base text-muted-foreground">Cadastro de cidadãos, inclusão técnica, atualização cadastral, agenda de visitas e histórico permanente, com perfis de acesso e trilha de auditoria por organização.</p>
          <ul className="mt-6 grid max-w-xl gap-2 text-sm text-muted-foreground sm:grid-cols-2">
            {['Ficha 360° por cidadão','Histórico permanente de atendimentos','Agenda por equipe e entrevistador','Importação controlada de dados','Perfis e permissões no servidor (RLS)','Relatórios em PDF e Excel'].map((item) => (
              <li key={item} className="flex items-start gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent-500" />{item}</li>
            ))}
          </ul>
        </section>
        <section className="w-full lg:max-w-md">
          <div className="rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-card sm:p-7">
            <h2 className="text-lg font-semibold">Entrar no sistema</h2>
            {tenantSlug && !tenantBrand ? <p className="mt-1 text-xs text-amber-700">Não foi possível carregar a identidade institucional deste subdomínio. O acesso será validado após a autenticação.</p> : null}
            <p className="mt-1 text-sm text-muted-foreground">{modoDemo ? 'Modo demonstração local ativo — clique em Entrar para testar (dados no seu navegador).' : 'Use as credenciais fornecidas pelo administrador da sua organização.'}</p>
            {aviso ? <p role="status" className="mt-3 text-sm text-brand-700">{aviso}</p> : null}
            <form onSubmit={aoEnviar} className="mt-6 space-y-4" noValidate>
              <div className="space-y-1.5"><Label htmlFor="email">E-mail</Label><Input id="email" type="email" autoComplete="username" placeholder="seu.email@instituicao.gov.br" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
              <div className="space-y-1.5">
                <Label htmlFor="senha">Senha</Label>
                <div className="relative">
                  <Input id="senha" type={mostrarSenha ? 'text' : 'password'} autoComplete="current-password" placeholder="••••••••" value={senha} onChange={(e) => setSenha(e.target.value)} required className="pr-11" />
                  <button type="button" onClick={() => setMostrarSenha((v) => !v)} className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-xl text-muted-foreground hover:text-foreground" aria-label={mostrarSenha ? 'Ocultar senha' : 'Mostrar senha'}>{mostrarSenha ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
                </div>
              </div>
              {erro ? <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:bg-rose-950/40">{erro}</p> : null}
              <Button type="submit" className="w-full" disabled={enviando}>{enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}{enviando ? 'Aguarde…' : 'Entrar'}</Button>
            </form>
            <button type="button" className="mt-4 text-sm text-brand-700 underline" onClick={() => void recuperarSenha()}>Esqueci minha senha</button>
            <p className="mt-5 border-t border-border pt-4 text-xs text-muted-foreground">Acesso restrito a usuários autorizados. O cadastro de novas organizações e seus primeiros administradores é realizado no painel global CADvisita.app.</p>
          </div>
        </section>
      </div>
    </main>
  );
}
