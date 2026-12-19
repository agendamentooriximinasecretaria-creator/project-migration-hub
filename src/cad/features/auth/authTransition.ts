export interface TransicaoAuth {
  limparCache: boolean;
  mostrarCarregamento: boolean;
  revalidarPerfil: boolean;
  silencioso: boolean;
}

/** Diferencia renovação rotineira de token de troca real de identidade. */
export function analisarEventoAuth(
  evento: string,
  userIdAnterior: string | null,
  novoUserId: string | null,
  bootResolvido = true,
): TransicaoAuth {
  const identidadeAlterada = userIdAnterior !== novoUserId;
  const logoutExplicito = evento === 'SIGNED_OUT';
  const bootInicial = !bootResolvido;
  const mostrarCarregamento =
    !logoutExplicito && (bootInicial || (identidadeAlterada && novoUserId !== null));
  const revalidarPerfil =
    !logoutExplicito &&
    (bootInicial || identidadeAlterada || evento === 'SIGNED_IN' || evento === 'USER_UPDATED');

  return {
    limparCache: logoutExplicito || identidadeAlterada,
    mostrarCarregamento,
    revalidarPerfil,
    silencioso: !mostrarCarregamento,
  };
}
