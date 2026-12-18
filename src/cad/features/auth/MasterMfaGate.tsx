import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Loader2, ShieldCheck } from 'lucide-react';
import { Button, Card, Input, Label } from '@/cad/components/ui';
import { supabase } from '@/cad/lib/supabase';

type EtapaMfa = 'carregando' | 'opcional' | 'confirmar-configuracao' | 'verificar' | 'liberado' | 'erro';

interface Enrollment {
  factorId: string;
  qrCode: string;
  secret: string;
}

export function MasterMfaGate({ children }: { children: ReactNode }) {
  const [etapa, setEtapa] = useState<EtapaMfa>('carregando');
  const [factorId, setFactorId] = useState<string | null>(null);
  const [fatoresPendentes, setFatoresPendentes] = useState<string[]>([]);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [codigo, setCodigo] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [mostrarOpcao, setMostrarOpcao] = useState(true);

  const carregarFatores = useCallback(async () => {
    if (!supabase) throw new Error('Serviço de autenticação indisponível.');

    const [{ data: nivel, error: nivelError }, { data: fatores, error: fatoresError }] =
      await Promise.all([
        supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
        supabase.auth.mfa.listFactors(),
      ]);

    if (nivelError) throw nivelError;
    if (fatoresError) throw fatoresError;

    const verificado = fatores.totp.find((fator) => fator.status === 'verified');
    const pendentes = fatores.all
      .filter((fator) => fator.factor_type === 'totp' && fator.status === 'unverified')
      .map((fator) => fator.id);

    setFatoresPendentes(pendentes);

    if (verificado && nivel.currentLevel !== 'aal2') {
      setFactorId(verificado.id);
      setEtapa('verificar');
      return;
    }

    if (verificado && nivel.currentLevel === 'aal2') {
      setEtapa('liberado');
      return;
    }

    // Sem TOTP verificado, o cadastro é opt-in: o painel continua disponível
    // e o usuário decide se quer ativar a proteção adicional.
    setFactorId(null);
    setEtapa('opcional');
  }, []);

  useEffect(() => {
    let ativo = true;
    void carregarFatores().catch((falha: unknown) => {
      if (!ativo) return;
      setErro(falha instanceof Error ? falha.message : 'Não foi possível validar a autenticação.');
      setEtapa('erro');
    });
    return () => { ativo = false; };
  }, [carregarFatores]);

  const iniciarConfiguracao = async () => {
    if (!supabase) return;
    setErro(null);
    setOcupado(true);
    try {
      // Uma inscrição anterior não concluída pode ser descartada pelo próprio
      // titular, somente quando ele escolhe iniciar novamente.
      for (const id of fatoresPendentes) {
        const { error: removeError } = await supabase.auth.mfa.unenroll({ factorId: id });
        if (removeError) throw removeError;
      }

      const { data, error: enrollError } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'CADvisita Master',
      });
      if (enrollError) throw enrollError;

      setFactorId(data.id);
      setFatoresPendentes([]);
      setEnrollment({
        factorId: data.id,
        qrCode: data.totp.qr_code,
        secret: data.totp.secret,
      });
      setCodigo('');
      setEtapa('confirmar-configuracao');
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : 'Não foi possível iniciar a configuração.');
    } finally {
      setOcupado(false);
    }
  };

  const cancelarConfiguracao = async () => {
    if (!supabase) return;
    setErro(null);
    setOcupado(true);
    try {
      if (factorId) {
        const { error: unenrollError } = await supabase.auth.mfa.unenroll({ factorId });
        if (unenrollError) throw unenrollError;
      }
      setFactorId(null);
      setEnrollment(null);
      setCodigo('');
      setEtapa('opcional');
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : 'Não foi possível cancelar o cadastro.');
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

  const tentarNovamente = () => {
    setErro(null);
    setEtapa('carregando');
    void carregarFatores().catch((falha: unknown) => {
      setErro(falha instanceof Error ? falha.message : 'Falha ao validar a autenticação.');
      setEtapa('erro');
    });
  };

  const qrSrc = enrollment
    ? enrollment.qrCode.startsWith('data:')
      ? enrollment.qrCode
      : `data:image/svg+xml;charset=utf-8,${encodeURIComponent(enrollment.qrCode)}`
    : '';

  if (etapa === 'carregando') {
    return (
      <main className="flex min-h-dvh items-center justify-center text-muted-foreground">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Verificando a segurança da sessão…
      </main>
    );
  }

  if (etapa === 'erro') {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-background px-4 py-8">
        <Card className="w-full max-w-lg space-y-4 p-6">
          <h1 className="font-semibold">Não foi possível verificar a autenticação</h1>
          {erro ? <p role="alert" className="text-sm text-destructive">{erro}</p> : null}
          <Button variant="outline" className="w-full" onClick={tentarNovamente}>Tentar novamente</Button>
        </Card>
      </main>
    );
  }

  if (etapa === 'verificar') {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-background px-4 py-8">
        <Card className="w-full max-w-lg space-y-5 p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-600 text-white">
              <ShieldCheck className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-lg font-semibold">Confirmar autenticador</h1>
              <p className="text-sm text-muted-foreground">O TOTP está ativo nesta conta Master.</p>
            </div>
          </div>
          <p className="text-sm text-muted-foreground">
            Digite o código atual do aplicativo autenticador para abrir o Painel Master.
          </p>
          <div className="space-y-2">
            <Label htmlFor="mfa-code">Código do autenticador</Label>
            <Input id="mfa-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
              value={codigo}
              onChange={(event) => setCodigo(event.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000" />
          </div>
          {erro ? <p role="alert" className="text-sm text-destructive">{erro}</p> : null}
          <Button className="w-full" disabled={ocupado || codigo.length !== 6} onClick={() => void verificarCodigo()}>
            {ocupado ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Verificar e continuar
          </Button>
        </Card>
      </main>
    );
  }

  if (etapa === 'liberado') return <>{children}</>;

  return (
    <>
      {mostrarOpcao && etapa === 'opcional' ? (
        <Card className="mb-5 border-brand-200 bg-brand-50/50 p-4 dark:border-brand-900 dark:bg-brand-950/20">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-brand-700 dark:text-brand-300" />
              <div>
                <p className="font-semibold">Proteção adicional da conta Master (opcional)</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Você pode cadastrar um autenticador TOTP para proteger o acesso ao painel. Essa etapa
                  não é obrigatória e pode ser feita agora ou em outro momento.
                </p>
                {fatoresPendentes.length > 0 ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Existe uma configuração anterior não concluída. Ao reiniciar, ela será descartada.
                  </p>
                ) : null}
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2 sm:justify-end">
              <Button size="sm" variant="outline" onClick={() => setMostrarOpcao(false)}>
                Agora não
              </Button>
              <Button size="sm" disabled={ocupado} onClick={() => void iniciarConfiguracao()}>
                {ocupado ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {fatoresPendentes.length > 0 ? 'Reiniciar cadastro TOTP' : 'Ativar TOTP'}
              </Button>
            </div>
          </div>
          {erro ? <p role="alert" className="mt-3 text-sm text-destructive">{erro}</p> : null}
        </Card>
      ) : null}

      {etapa === 'confirmar-configuracao' && enrollment ? (
        <Card className="mb-5 max-w-xl space-y-4 p-5">
          <div>
            <p className="font-semibold">Ativar autenticador TOTP</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Leia o QR Code no aplicativo autenticador. O cadastro só será ativado depois que você
              confirmar um código válido.
            </p>
          </div>
          <div className="flex justify-center rounded-xl border border-border bg-white p-4">
            <img src={qrSrc} alt="QR Code para cadastrar o autenticador TOTP" className="h-48 w-48" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="mfa-secret">Chave de configuração manual</Label>
            <Input id="mfa-secret" readOnly value={enrollment.secret}
              onFocus={(event) => event.currentTarget.select()} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="mfa-enroll-code">Código do autenticador</Label>
            <Input id="mfa-enroll-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
              value={codigo}
              onChange={(event) => setCodigo(event.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000" />
          </div>
          {erro ? <p role="alert" className="text-sm text-destructive">{erro}</p> : null}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" disabled={ocupado}
              onClick={() => void cancelarConfiguracao()}>
              Cancelar
            </Button>
            <Button type="button" disabled={ocupado || codigo.length !== 6}
              onClick={() => void verificarCodigo()}>
              {ocupado ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Confirmar ativação
            </Button>
          </div>
        </Card>
      ) : null}

      {children}
    </>
  );
}
