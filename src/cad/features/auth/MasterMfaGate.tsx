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
  const [fatoresPendentes, setFatoresPendentes] = useState<string[]>([]);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [codigo, setCodigo] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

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

    if (verificado && nivel.currentLevel === 'aal2') {
      setFactorId(verificado.id);
      setEnrollment(null);
      setEtapa('liberado');
      return;
    }

    if (verificado) {
      setFactorId(verificado.id);
      setEtapa('verificar');
      return;
    }

    // O painel não é renderizado até existir TOTP verificado e sessão AAL2.
    setFactorId(null);
    setEtapa('configurar');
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
      // Reinscrições incompletas pertencem à própria conta e são removidas
      // somente quando o usuário decide reiniciar o cadastro obrigatório.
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
      setEtapa('configurar');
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
      const [
        { data: nivel, error: nivelError },
        { data: fatores, error: fatoresError },
      ] = await Promise.all([
        supabase.auth.mfa.getAuthenticatorAssuranceLevel(sessao.session.access_token),
        supabase.auth.mfa.listFactors(),
      ]);
      if (nivelError) throw nivelError;
      if (fatoresError) throw fatoresError;

      const totpVerificado = fatores.totp.some((fator) =>
        fator.id === factorId && fator.status === 'verified'
      );
      if (nivel.currentLevel !== 'aal2' || !totpVerificado) {
        throw new Error('O Supabase ainda não confirmou TOTP verificado e sessão AAL2. Tente novamente.');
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

  if (etapa === 'configurar' || (etapa === 'confirmar-configuracao' && !enrollment)) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-background px-4 py-8">
        <Card className="w-full max-w-xl space-y-5 p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-600 text-white">
              <ShieldCheck className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-lg font-semibold">Configuração obrigatória do autenticador</h1>
              <p className="text-sm text-muted-foreground">O Painel Master exige TOTP e autenticação AAL2.</p>
            </div>
          </div>
          <p className="text-sm text-muted-foreground">
            Cadastre um aplicativo autenticador para proteger as operações globais de organizações,
            contratos, usuários e dados administrativos. O painel permanece bloqueado até a confirmação
            de um código válido.
          </p>
          {fatoresPendentes.length > 0 ? (
            <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              Foi encontrada uma configuração anterior não concluída. Ao reiniciar, ela será descartada.
            </p>
          ) : null}
          {erro ? <p role="alert" className="text-sm text-destructive">{erro}</p> : null}
          <Button className="w-full" disabled={ocupado} onClick={() => void iniciarConfiguracao()}>
            {ocupado ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {fatoresPendentes.length > 0 ? 'Reiniciar cadastro TOTP' : 'Configurar TOTP obrigatório'}
          </Button>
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

  if (etapa === 'confirmar-configuracao' && enrollment) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-background px-4 py-8">
        <Card className="w-full max-w-xl space-y-5 p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-600 text-white">
              <ShieldCheck className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-lg font-semibold">Confirmar cadastro TOTP</h1>
              <p className="text-sm text-muted-foreground">O Painel Master será liberado após a confirmação.</p>
            </div>
          </div>
          <p className="text-sm text-muted-foreground">
            Leia o QR Code no aplicativo autenticador ou digite a chave manual. Depois informe o código
            de seis dígitos para concluir a ativação.
          </p>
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
          <Button className="w-full" disabled={ocupado || codigo.length !== 6}
            onClick={() => void verificarCodigo()}>
            {ocupado ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Confirmar e liberar Painel Master
          </Button>
        </Card>
      </main>
    );
  }

  if (etapa === 'liberado') return <>{children}</>;
  return null;
}
