export type PasswordRecoveryFlow = 'recovery' | 'signup' | 'invite';

export interface PasswordRecoveryIntent {
  flow: PasswordRecoveryFlow | null;
  tokenHash: string | null;
  hasAuthError: boolean;
}

/**
 * Supabase password links can use PKCE query parameters, token_hash, or
 * implicit-flow fragments. Capture them before Auth cleans the callback URL.
 */
export function getPasswordRecoveryIntent(search: string, hash: string): PasswordRecoveryIntent {
  const query = new URLSearchParams(search);
  const fragment = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
  const read = (key: string) => query.get(key) ?? fragment.get(key);

  const rawType = read('type');
  const flowMarker = read('flow');
  const tokenHash = read('token_hash');
  const code = read('code');
  const rawError = read('error') ?? read('error_code') ?? read('error_description');

  let flow: PasswordRecoveryFlow | null = null;
  if (rawType === 'recovery' || rawType === 'signup' || rawType === 'invite') {
    flow = rawType;
  } else if (flowMarker === 'recovery' || code || tokenHash) {
    // This route is the explicit redirect target used by password recovery.
    flow = 'recovery';
  }

  return { flow, tokenHash, hasAuthError: Boolean(rawError) };
}

export function validateNewPassword(password: string, confirmation: string): string | null {
  if (password.length < 12) return 'A nova senha precisa ter pelo menos 12 caracteres.';
  if (password.length > 128) return 'A nova senha pode ter no máximo 128 caracteres.';
  if (password !== confirmation) return 'A confirmação não corresponde à nova senha.';
  return null;
}

export function passwordUpdateErrorMessage(message: string): string {
  const normalized = message.toLowerCase();
  if (normalized.includes('same_password') || normalized.includes('should be different')) {
    return 'Escolha uma senha diferente da senha atual.';
  }
  if (normalized.includes('weak_password') || normalized.includes('password is too weak')) {
    return 'O serviço recusou essa senha. Escolha outra combinação com pelo menos 12 caracteres.';
  }
  if (normalized.includes('session') || normalized.includes('jwt') || normalized.includes('token')) {
    return 'O link de recuperação não está mais válido. Solicite um novo link e abra o e-mail mais recente.';
  }
  if (normalized.includes('network') || normalized.includes('fetch')) {
    return 'Falha de conexão ao salvar. Verifique a internet e tente novamente.';
  }
  return 'Não foi possível salvar a senha. Confira os requisitos e tente novamente.';
}
