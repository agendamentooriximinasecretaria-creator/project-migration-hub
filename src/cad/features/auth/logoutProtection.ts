type ClienteAuthParaSaida = {
  signOut: (options: { scope: 'local' }) => Promise<unknown>;
};

/** Encerra somente a sessão local, sem revogar sessões em outros dispositivos. */
export async function encerrarSessaoLocal(auth: ClienteAuthParaSaida): Promise<unknown> {
  const resposta = await auth.signOut({ scope: 'local' });
  if (
    typeof resposta === 'object' &&
    resposta !== null &&
    'error' in resposta &&
    (resposta as { error?: unknown }).error
  ) {
    throw (resposta as { error: unknown }).error;
  }
  return resposta;
}

/**
 * Inicia a limpeza do cache sem aguardá-la e encerra a sessão local antes
 * de trocar o documento inteiro. A desmontagem da árvore React fica a cargo
 * do navegador, evitando queryClient.clear() síncrono em telas muito grandes.
 */
export async function encerrarSessaoComNavegacaoCompleta(
  auth: ClienteAuthParaSaida,
  pausarCache: () => Promise<void>,
  navegarParaLogin: () => void,
): Promise<void> {
  try {
    // A pausa é síncrona; a exclusão do IndexedDB prossegue em segundo plano.
    void pausarCache().catch(() => undefined);
  } catch {
    // A limpeza do cache nunca pode impedir o encerramento da sessão.
  }

  await encerrarSessaoLocal(auth);
  navegarParaLogin();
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
  pendencias: number | null | Promise<number | null>,
  confirmar: (mensagem: string) => boolean,
  executarLogout: () => Promise<void>,
): Promise<boolean> {
  // O logout nunca lê a fila inteira: ausência do metadado é tratada como
  // quantidade desconhecida e confirmada com uma mensagem genérica.
  const valorPendencias = await Promise.resolve(pendencias).catch(() => null);
  const total =
    valorPendencias === null || !Number.isFinite(valorPendencias)
      ? null
      : Math.max(0, Math.floor(valorPendencias));

  if (total === null) {
    const mensagem =
      'Não foi possível conferir a quantidade de operações offline sem ler a fila completa. Qualquer operação pendente permanecerá salva neste dispositivo e poderá ser sincronizada quando você entrar novamente na mesma conta e organização. Deseja sair mesmo assim?';
    if (!confirmar(mensagem)) return false;
  } else if (total > 0) {
    const operacoes = total === 1 ? 'operação pendente' : 'operações pendentes';
    const mensagem =
      `Há ${total} ${operacoes} de sincronização. Se você sair agora, elas permanecerão salvas neste dispositivo e não serão enviadas nesta sessão. Elas só poderão ser sincronizadas quando você entrar novamente na mesma conta e organização. Deseja sair mesmo assim?`;

    if (!confirmar(mensagem)) return false;
  }

  await executarLogout();
  return true;
}
