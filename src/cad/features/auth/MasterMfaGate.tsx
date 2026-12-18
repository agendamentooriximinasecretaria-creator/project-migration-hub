import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Loader2, ShieldCheck } from 'lucide-react';
import { Button, Card, Input, Label } from '@/cad/components/ui';
import { supabase } from '@/cad/lib/supabase';

type EtapaMfa = 'carregando' | 'configurar' | 'confirmar-configuracao' | 'verificar' | 'liberado' | 'erro';

interface Enrollment {
  factorId: string;
  qrCode: string;
  secret: string;
}

export function MasterMfaGate({ children }: { children: ReactNode }) {
  const [etapa, setEtapa] = useState<EtapaMfa>('carregando');
  const [factorId, setFactorId] = useState<string | null>(null);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [codigo, setCodigo] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const carregarFatores = useCallback(async () => {
    if (!supabase) throw new Error('Serviço de autenticação indisponível.');
    const { data: nivel, error: nivelError } =
      await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (nivelError) throw nivelError;
    if (nivel.currentLevel === 'aal2') {
      setEtapa('liberado');
      return;
    }

    const { data: fatores, error: fatoresError } = await supabase.auth.mfa.listFactors();
    if (fatoresError) throw fatoresError;

    const verificado = fatores.totp.find((fator) => fator.status === 'verified');
    if (verificado) {
      setFactorId(verificado.id);
      setEtapa('verificar');
      return;
    }

    for (const pendente of fatores.all.filter((fator) => fator.factor_type === 'totp' && fator.status === 'unverified')) {
      await supabase.auth.mfa.unenroll({ factorId: pendente.id });
    }
    setEtapa('configurar');
  }, []);

  useEffect(() => {
    let ativo = true;
    void carregarFatores().catch((falha: unknown) => {
      if (!ativo) return;
      setErro(falha instanceof Error ? falha.message : 'Não foi possível validar o segundo fator.');
      setEtapa('erro');
    });
    return () => { ativo = false; };
  }, [carregarFatores]);

  const iniciarConfiguracao = async () => {
    if (!supabase) return;
    setErro(null);
    setOcupado(true);
    try {
      const { data, error: enrollError } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'CADvisita Master',
      });
      if (enrollError) throw enrollError;
      setFactorId(data.id);
      setEnrollment({ factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret });
      setEtapa('confirmar-configuracao');
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : 'Não foi possível iniciar a configuração.');
    } finally {
      setOcupado(false);
    }
  };

  const verificarCodigo = async () => {
    if (!supabase || !factorId) return;
    const token = codigo.replace(/\D/g, '');
    if (token.length !== 6) {
      setErro('Informe os seis dígitos exibidos no aplicativo autenticador.');
      return;
    }

    setErro(null);
    setOcupado(true);
    try {
      const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({
        factorId,
        code: token,
      });
      if (verifyError) throw verifyError;

      const { data: sessao, error: sessaoError } = await supabase.auth.getSession();
      if (sessaoError || !sessao.session?.access_token) {
        throw sessaoError ?? new Error('A sessão não foi atualizada após a verificação.');
      }
      const { data: nivel, error: nivelError } =
        await supabase.auth.mfa.getAuthenticatorAssuranceLevel(sessao.session.access_token);
      if (nivelError) throw nivelError;
      if (nivel.currentLevel !== 'aal2') {
        throw new Error('O Supabase ainda não confirmou o segundo fator. Tente novamente.');
      }

      setEnrollment(null);
      setCodigo('');
      setEtapa('liberado');
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : 'Código inválido ou expirado. Tente novamente.');
    } finally {
      setOcupado(false);
    }
  };

  if (etapa === 'liberado') return <>{children}</>;

  const qrSrc = enrollment
    ? enrollment.qrCode.startsWith('data:')
      ? enrollment.qrCode
      : `data:image/svg+xml;charset=utf-8,${encodeURIComponent(enrollment.qrCode)}`
    : '';

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-4 py-8">
      <Card className="w-full max-w-lg space-y-5 p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-600 text-white">
            <ShieldCheck className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-lg font-semibold">Proteção do Painel Master</h1>
            <p className="text-sm text-muted-foreground">Verificação em duas etapas obrigatória</p>
          </div>
        </div>

        {etapa === 'carregando' ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Verificando a segurança da sessão…
          </div>
        ) : null}

        {etapa === 'configurar' ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Antes de administrar organizações, cadastre um autenticador TOTP (por exemplo, Google
              Authenticator, Microsoft Authenticator ou 1Password). O segundo fator também é exigido
              pelo banco de dados, não apenas pela tela.
            </p>
            <Button className="w-full" disabled={ocupado} onClick={() => void iniciarConfiguracao()}>
              {ocupado ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
              Configurar segundo fator
            </Button>
          </div>
        ) : null}

        {etapa === 'confirmar-configuracao' && enrollment ? (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Leia o QR Code com seu aplicativo autenticador. Guarde também a chave de configuração
              em local seguro para recuperar o acesso caso precise reinstalar o autenticador.
            </p>
            <div className="flex justify-center rounded-xl border border-border bg-white p-4">
              <img src={qrSrc} alt="QR Code para cadastrar o autenticador TOTP" className="h-52 w-52" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="mfa-secret">Chave de configuração manual</Label>
              <Input id="mfa-secret" readOnly value={enrollment.secret} onFocus={(event) => event.currentTarget.select()} />
            </div>
            <p className="text-sm font-medium">Digite o código de seis dígitos para confirmar o cadastro.</p>
            <div className="space-y-2">
              <Label htmlFor="mfa-code">Código do autenticador</Label>
              <Input id="mfa-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
                value={codigo} onChange={(event) => setCodigo(event.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000" />
            </div>
            <Button className="w-full" disabled={ocupado || codigo.length !== 6} onClick={() => void verificarCodigo()}>
              {ocupado ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Confirmar e liberar o Master
            </Button>
          </div>
        ) : null}

        {etapa === 'verificar' ? (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Esta conta já possui um autenticador cadastrado. Digite o código atual para validar
              esta sessão e abrir o Painel Master.
            </p>
            <div className="space-y-2">
              <Label htmlFor="mfa-code">Código do autenticador</Label>
              <Input id="mfa-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
                value={codigo} onChange={(event) => setCodigo(event.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000" />
            </div>
            <Button className="w-full" disabled={ocupado || codigo.length !== 6} onClick={() => void verificarCodigo()}>
              {ocupado ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Verificar e continuar
            </Button>
          </div>
        ) : null}

        {etapa === 'erro' ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">Não foi possível validar o segundo fator desta sessão.</p>
            <Button variant="outline" className="w-full" onClick={() => {
              setErro(null);
              setEtapa('carregando');
              void carregarFatores().catch((falha: unknown) => {
                setErro(falha instanceof Error ? falha.message : 'Falha ao validar a autenticação.');
                setEtapa('erro');
              });
            }}>Tentar novamente</Button>
          </div>
        ) : null}

        {erro ? <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{erro}</p> : null}
        <p className="border-t border-border pt-4 text-xs text-muted-foreground">
          O acesso administrativo global permanece bloqueado até o Supabase confirmar AAL2. Se perder
          o autenticador, a recuperação deverá ser feita pelo proprietário do projeto no painel Supabase.
        </p>
      </Card>
    </main>
  );
}
