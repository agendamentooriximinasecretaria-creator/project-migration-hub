import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, Loader2, ShieldCheck } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button, Input, Card, Label } from '@/cad/components/ui';
import {
  getPasswordRecoveryIntent,
  passwordUpdateErrorMessage,
  validateNewPassword,
} from '@/cad/features/auth/passwordRecovery';

export const Route = createFileRoute('/reset-password')({
  ssr: false,
  head: () => ({
    meta: [
      { title: 'Definir senha · CAD Visita' },
      { name: 'description', content: 'Defina sua nova senha de acesso ao CAD Visita.' },
      { property: 'og:title', content: 'Definir senha · CAD Visita' },
      { property: 'og:description', content: 'Defina sua nova senha de acesso.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
  }),
  component: ResetPassword,
});

export function ResetPassword() {
  const [status, setStatus] = useState<'checking' | 'ready' | 'invalid' | 'saved'>('checking');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    const intent = getPasswordRecoveryIntent(window.location.search, window.location.hash);

    const markReady = () => {
      if (!active) return;
      setMessage('');
      setStatus('ready');
    };
    const markInvalid = (text: string) => {
      if (!active) return;
      setMessage(text);
      setStatus('invalid');
    };

    if (intent.hasAuthError) {
      markInvalid('Este link expirou, já foi utilizado ou não pôde ser validado. Volte ao login e solicite um novo link.');
      return () => { active = false; };
    }

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!session) return;
      if (event === 'PASSWORD_RECOVERY' || (event === 'SIGNED_IN' && intent.flow)) {
        markReady();
      }
    });

    const validarSessao = async () => {
      try {
        if (intent.tokenHash && intent.flow) {
          const { data, error } = await supabase.auth.verifyOtp({
            token_hash: intent.tokenHash,
            type: intent.flow,
          });
          if (error) throw error;
          if (data.session) {
            markReady();
            return;
          }
        }

        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;
        if (intent.flow && data.session) {
          markReady();
          return;
        }
        markInvalid('Não foi possível validar este link de recuperação. Abra o link mais recente recebido por e-mail ou solicite outro pelo login.');
      } catch {
        markInvalid('Este link expirou ou não pôde ser validado. Volte ao login e solicite um novo link.');
      }
    };

    void validarSessao();
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  async function salvarNovaSenha(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validationError = validateNewPassword(password, confirmation);
    if (validationError) {
      setMessage(validationError);
      return;
    }
    if (status !== 'ready') return;

    setSaving(true);
    setMessage('');
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        setMessage(passwordUpdateErrorMessage(error.message));
        return;
      }

      setStatus('saved');
      setPassword('');
      setConfirmation('');
      setMessage('Senha alterada com sucesso. Agora você já pode entrar com a nova senha.');
      await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
    } catch (error) {
      setMessage(passwordUpdateErrorMessage(error instanceof Error ? error.message : String(error)));
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="relative isolate flex min-h-dvh items-center justify-center overflow-hidden bg-background px-4 py-8">
      <div className="pointer-events-none absolute -left-28 top-0 -z-10 h-80 w-80 rounded-full bg-brand-500/10 blur-[90px]" />
      <div className="pointer-events-none absolute -right-24 bottom-0 -z-10 h-80 w-80 rounded-full bg-accent-500/10 blur-[90px]" />
      <Card className="w-full max-w-md space-y-5 border-border/70 bg-card/95 p-6 shadow-pop backdrop-blur-md sm:p-8">
        <a href="/login" className="inline-flex items-center gap-1.5 rounded-lg py-1 text-xs font-bold text-muted-foreground transition-colors hover:text-foreground" aria-label="Voltar para o Login"><ArrowLeft className="h-3.5 w-3.5" />Voltar para o Login</a>
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-600 to-brand-800 text-white shadow-card">
            <ShieldCheck className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-xl font-bold">Definir nova senha</h1>
            <p className="text-sm text-muted-foreground">Confirme sua identidade pelo link recebido no e-mail.</p>
          </div>
        </div>

        {status === 'checking' ? (
          <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground" role="status">
            <Loader2 className="h-4 w-4 animate-spin" /> Validando o link de recuperação…
          </div>
        ) : null}

        {status === 'ready' ? (
          <form className="space-y-4" onSubmit={(event) => void salvarNovaSenha(event)}>
            <div className="space-y-1.5">
              <Label htmlFor="new-password">Nova senha</Label>
              <Input
                id="new-password"
                type="password"
                minLength={12}
                maxLength={128}
                autoComplete="new-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
              <p className="text-xs text-muted-foreground">Use pelo menos 12 caracteres e não reutilize senhas de outros serviços.</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="confirm-password">Confirmar nova senha</Label>
              <Input
                id="confirm-password"
                type="password"
                minLength={12}
                maxLength={128}
                autoComplete="new-password"
                required
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
              />
            </div>
            {message ? <p role="alert" className="text-sm text-destructive">{message}</p> : null}
            <Button className="w-full" disabled={saving} type="submit">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {saving ? 'Salvando…' : 'Salvar nova senha'}
            </Button>
          </form>
        ) : null}

        {status === 'invalid' ? (
          <div className="space-y-3">
            <p role="alert" className="text-sm text-destructive">{message}</p>
            <p className="text-sm text-muted-foreground">Por segurança, a senha só pode ser alterada depois que o Supabase validar o link.</p>
          </div>
        ) : null}

        {status === 'saved' ? <p role="status" className="text-sm text-emerald-700">{message}</p> : null}

        
      </Card>
    </main>
  );
}
