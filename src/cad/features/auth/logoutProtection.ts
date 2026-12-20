type ClienteAuthParaSaida = {
  signOut: (options: { scope: 'local' }) => Promise<unknown>;
};

/** Encerra somente a sessão local, sem revogar sessões em outros dispositivos. */
export function encerrarSessaoLocal(auth: ClienteAuthParaSaida): Promise<unknown> {
  return auth.signOut({ scope: 'local' });
}

/** Identifica acessos feitos pelo endereço institucional de outro município. */
export function deveEncerrarSessaoPorTenantMismatch(
  tenantSlug: string | null,
  organizationSlug: string | null | undefined,
): boolean {
  return Boolean(tenantSlug && organizationSlug !== tenantSlug);
}

/**
 * Protege o logout quando há gravações offline ainda não sincronizadas.
 * Retorna false quando o usuário cancela; nesse caso, nenhuma limpeza é executada.
 */
export async function executarLogoutComConfirmacao(
  pendencias: number | Promise<number>,
  confirmar: (mensagem: string) => boolean,
  executarLogout: () => Promise<void>,
): Promise<boolean> {
  // A leitura pode ser assíncrona; falha do contador nunca impede o encerramento.
  const valorPendencias = await Promise.resolve(pendencias).catch(() => 0);
  const total = Number.isFinite(valorPendencias) ? Math.max(0, Math.floor(valorPendencias)) : 0;

  if (total > 0) {
    const operacoes = total === 1 ? 'operação pendente' : 'operações pendentes';
    const mensagem =
      `Há ${total} ${operacoes} de sincronização. Se você sair agora, elas permanecerão salvas neste dispositivo e não serão enviadas nesta sessão. Elas só poderão ser sincronizadas quando você entrar novamente na mesma conta e organização. Deseja sair mesmo assim?`;

    if (!confirmar(mensagem)) return false;
  }

  await executarLogout();
  return true;
}
