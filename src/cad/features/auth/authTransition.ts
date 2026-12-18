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
  const mostrarCarregamento = bootInicial || logoutExplicito || (identidadeAlterada && novoUserId !== null);
  const revalidarPerfil =
    bootInicial || logoutExplicito || identidadeAlterada || evento === 'SIGNED_IN' || evento === 'USER_UPDATED';

  return {
    limparCache: logoutExplicito || identidadeAlterada,
    mostrarCarregamento,
    revalidarPerfil,
    silencioso: !mostrarCarregamento,
  };
}
