import { useEffect } from 'react';
import { useNavigate } from '@/lib/cad-navigation';
import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Loader2, LogIn, ShieldCheck } from 'lucide-react';
import { Button, Input, Label } from '@/cad/components/ui';
import { supabase, modoDemo } from '@/cad/lib/supabase';
import { useAuth } from './AuthProvider';

function traduzirErro(mensagem: string): string {
  const texto = mensagem.toLowerCase();
  if (texto.includes('invalid login credentials')) return 'E-mail ou senha inválidos.';
  if (texto.includes('email not confirmed')) return 'Confirme seu e-mail antes de entrar.';
  if (texto.includes('too many requests')) return 'Muitas tentativas. Aguarde alguns minutos.';
  if (texto.includes('network')) return 'Falha de conexão com o servidor. Verifique sua internet.';
  return 'Não foi possível entrar. Tente novamente.';
}

export function LoginPage() {
  const { entrar, sessao } = useAuth();
  const [primeiroAcesso, setPrimeiroAcesso] = useState(false);
  const [aviso, setAviso] = useState('');
  const navegar = useNavigate();
  useEffect(() => { if (sessao) void navegar('/dashboard'); }, [sessao, navegar]);
  const [email, setEmail] = useState(modoDemo ? 'demo@cad.local' : '');
  const [senha, setSenha] = useState(modoDemo ? 'demo' : '');
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function aoEnviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErro(null);
    setEnviando(true);
    try {
      if (primeiroAcesso) {
        const { error } = await supabase.auth.signUp({ email: email.trim(), password: senha, options: { emailRedirectTo: window.location.origin + '/reset-password' } });
        if (error) throw error;
        setAviso('Confira seu e-mail para verificar sua identidade. Seu acesso aos dados será liberado após a confirmação e autorização.');
      } else await entrar(email.trim(), senha);
    } catch (falha) {
      const mensagem = falha instanceof Error ? falha.message : String(falha);
      setErro(traduzirErro(mensagem));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="flex min-h-dvh flex-col bg-background">
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 py-6 sm:px-6 lg:flex-row lg:items-center lg:gap-16 lg:py-10">
        <section className="mb-8 flex flex-col justify-center lg:mb-0 lg:flex-1">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-card">
              <ShieldCheck className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-brand-700 dark:text-brand-300">
                Secretaria Municipal · Terra Santa · PA
              </p>
              <h1 className="text-lg font-bold leading-tight text-foreground">CAD Visita</h1>
            </div>
          </div>

          <h2 className="mt-8 max-w-xl text-3xl font-bold leading-tight text-foreground sm:text-4xl">
            Sistema Integrado de Gestão de Visitas Domiciliares.
          </h2>
          <p className="mt-3 max-w-xl text-base text-muted-foreground">
            Cadastro de cidadãos com Ficha 360°, inclusão técnica, atualização cadastral, agenda de visitas e
            histórico permanente de todos os atendimentos — com trilha de auditoria.
          </p>

          <ul className="mt-6 grid max-w-xl gap-2 text-sm text-muted-foreground sm:grid-cols-2">
            {[
              'Ficha 360° por cidadão e CPF',
              'Histórico permanente de todos os anos',
              'Agenda e visitas por entrevistador',
              'Importação controlada da planilha',
              'Perfis e permissões no servidor (RLS)',
              'Relatórios em PDF e Excel',
            ].map((item) => (
              <li key={item} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent-500" />
                {item}
              </li>
            ))}
          </ul>
        </section>

        <section className="w-full lg:max-w-md">
          <div className="rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-card sm:p-7">
            <h2 className="text-lg font-semibold">Entrar no sistema</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {modoDemo
                ? 'Modo demonstração local ativo — clique em Entrar para testar (dados no seu navegador).'
                : 'Use seu e-mail e senha de acesso ao CAD Visita.'}
            </p>

            <div className="mt-4 flex gap-2"><Button variant={!primeiroAcesso ? 'default' : 'outline'} onClick={() => setPrimeiroAcesso(false)}>Entrar</Button><Button variant={primeiroAcesso ? 'default' : 'outline'} onClick={() => setPrimeiroAcesso(true)}>Primeiro acesso</Button></div>
            {aviso && <p role="status" className="mt-3 text-sm text-brand-700">{aviso}</p>}
            <form onSubmit={aoEnviar} className="mt-6 space-y-4" noValidate>
              <div className="space-y-1.5">
                <Label htmlFor="email">E-mail</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="username"
                  placeholder="nome@terrasanta.pa.gov.br"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="senha">Senha</Label>
                <div className="relative">
                  <Input
                    id="senha"
                    type={mostrarSenha ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="••••••••"
                    value={senha}
                    onChange={(e) => setSenha(e.target.value)}
                    required
                    className="pr-11"
                  />
                  <button
                    type="button"
                    onClick={() => setMostrarSenha((v) => !v)}
                    className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-xl text-muted-foreground hover:text-foreground"
                    aria-label={mostrarSenha ? 'Ocultar senha' : 'Mostrar senha'}
                  >
                    {mostrarSenha ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              {erro ? (
                <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:bg-rose-950/40">
                  {erro}
                </p>
              ) : null}
              <Button type="submit" className="w-full" disabled={enviando}>
                {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
                {enviando ? 'Aguarde…' : primeiroAcesso ? 'Verificar e-mail' : 'Entrar'}
              </Button>
            </form>
            <button type="button" className="mt-4 text-sm text-brand-700 underline" onClick={async () => { const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin + '/reset-password' }); setAviso(error ? 'Não foi possível enviar. Confira seu e-mail.' : 'Confira seu e-mail para definir uma nova senha.'); }}>Esqueci minha senha</button>
            <p className="mt-5 border-t border-border pt-4 text-xs text-muted-foreground">
              Acesso restrito a servidores autorizados. O histórico é preservado e cada operação é registrada com autor,
              data e hora.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
