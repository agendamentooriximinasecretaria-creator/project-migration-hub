import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { LogOut, RefreshCw, ShieldCheck } from 'lucide-react';
import { useNavigate } from '@/lib/cad-navigation';
import { contarPendenciasLocais, descartarFilaLocal, useOfflineStatus } from '@/cad/features/offline';
import { idbStorage } from '@/cad/lib/queryPersistence';
import { modoDemo, supabase } from '@/cad/lib/supabase';
import { Button } from './ui';

type EncerrarTurnoButtonProps = {
  variant?: 'outline' | 'ghost';
  className?: string;
};

function removerDadosCadDoArmazenamento(armazenamento: Storage): void {
  for (let indice = armazenamento.length - 1; indice >= 0; indice -= 1) {
    const chave = armazenamento.key(indice);
    if (chave && /^(cad[-_.]|cad_|cadvisita)/i.test(chave)) armazenamento.removeItem(chave);
  }
}

export function EncerrarTurnoButton({ variant = 'outline', className }: EncerrarTurnoButtonProps) {
  const queryClient = useQueryClient();
  const navegar = useNavigate();
  const { online, sincronizar, sincronizando } = useOfflineStatus();
  const [processando, setProcessando] = useState(false);

  async function encerrarTurno(): Promise<void> {
    if (processando || modoDemo) return;
    const pendentesAntes = contarPendenciasLocais();
    if (pendentesAntes > 0) {
      const desejaSincronizar = window.confirm(
        `Existem ${pendentesAntes} visita(s) ou operação(ões) salvas offline ainda não sincronizadas. Se você limpar agora sem internet, esses dados serão perdidos. Deseja sincronizar primeiro?\n\nOK: tentar sincronizar antes de encerrar. Cancelar: avaliar o descarte das pendências.`,
      );
      if (desejaSincronizar) {
        if (!online) {
          window.alert('Este dispositivo está sem conexão. Conecte-se à internet e tente sincronizar antes de encerrar o turno.');
          return;
        }
        setProcessando(true);
        try {
          await sincronizar();
        } catch (erro) {
          window.alert(erro instanceof Error ? erro.message : 'Não foi possível sincronizar a fila offline.');
          setProcessando(false);
          return;
        }
      }
      const restantes = contarPendenciasLocais();
      if (restantes > 0) {
        const confirmarDescarte = window.confirm(
          `Ainda existem ${restantes} operação(ões) offline neste dispositivo. Ao continuar, elas serão apagadas permanentemente e não poderão ser recuperadas. Deseja descartar e limpar o dispositivo?`,
        );
        if (!confirmarDescarte) {
          setProcessando(false);
          return;
        }
        descartarFilaLocal();
      }
    }

    setProcessando(true);
    let erroSessao: unknown = null;
    try {
      if (supabase) {
        const { error } = await supabase.auth.signOut({ scope: 'local' });
        erroSessao = error;
      }
      await queryClient.cancelQueries();
      queryClient.clear();
      removerDadosCadDoArmazenamento(window.localStorage);
      removerDadosCadDoArmazenamento(window.sessionStorage);
      await idbStorage.clear();
      await navegar({ to: '/login', replace: true });
      if (erroSessao) window.alert('Os dados locais do CAD foram limpos, mas o encerramento da sessão retornou um aviso. Verifique se a tela de login foi exibida.');
    } catch (erro) {
      window.alert(erro instanceof Error ? erro.message : 'Não foi possível concluir a limpeza segura do dispositivo.');
    } finally {
      setProcessando(false);
    }
  }

  if (modoDemo) return null;

  return (
    <Button
      type="button"
      variant={variant}
      className={className}
      disabled={processando || sincronizando}
      onClick={() => void encerrarTurno()}
      title="Sincroniza ou pede confirmação para descartar a fila offline; encerra a sessão e limpa o cache local."
    >
      {processando || sincronizando ? <RefreshCw className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
      Encerrar Turno e Limpar Dispositivo
      <LogOut className="ml-auto h-4 w-4" />
    </Button>
  );
}
