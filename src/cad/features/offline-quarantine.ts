export interface OperacaoComId {
  id: string;
}

export interface ResultadoProcessamentoOffline {
  concluidas: string[];
  sincronizadas: number;
  quarentena: number;
  interrompida: boolean;
}

type ErroEstruturado = {
  message?: unknown;
  code?: unknown;
  status?: unknown;
  statusCode?: unknown;
  status_code?: unknown;
  response?: { status?: unknown } | null;
};

function campoTexto(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function campoStatus(error: ErroEstruturado): number | null {
  const candidates = [error.status, error.statusCode, error.status_code, error.response?.status];
  for (const candidate of candidates) {
    const status = typeof candidate === 'number' ? candidate : Number(candidate);
    if (Number.isInteger(status) && status >= 100 && status <= 599) return status;
  }
  return null;
}

/** True only when the API error clearly says retrying the same operation will not help. */
export function falhaDefinitivaDeNegocio(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const erro = error as ErroEstruturado;
  const status = campoStatus(erro);

  // Session renewal, throttling, timeout and server errors are retryable.
  if (status === 401 || status === 408 || status === 425 || status === 429 || (status !== null && status >= 500)) {
    return false;
  }
  if (status !== null && status >= 400 && status < 500) return true;

  const code = campoTexto(erro.code).toUpperCase();
  if (
    code.startsWith('PGRST')
    || code.startsWith('22')
    || code.startsWith('23')
    || code.startsWith('28')
    || code.startsWith('42')
    || code === '42501'
  ) return true;

  const message = campoTexto(erro.message).toLowerCase();
  return [
    'row-level security',
    'row level security',
    'violates row-level security',
    'permission denied',
    'insufficient privilege',
    'violates check constraint',
    'violates foreign key constraint',
    'violates unique constraint',
    'violates not-null constraint',
    'invalid input syntax',
    'does not exist',
    'not found',
    'não encontrado',
    'nao encontrado',
    'não pertence à organização',
    'nao pertence a organizacao',
    'cancelada',
    'cancelado',
    'inacessível',
    'inacessivel',
    'não pode receber resultado',
    'nao pode receber resultado',
    'não está acessível',
    'nao esta acessivel',
  ].some((fragmento) => message.includes(fragmento));
}

/**
 * Processes valid operations after definitive business errors while preserving
 * the rejected operation in an encrypted quarantine. Retryable/unknown errors
 * stop the batch and leave that operation plus following ones pending.
 */
export async function processarFilaComQuarentena<T extends OperacaoComId>(
  operacoes: T[],
  executar: (operacao: T) => Promise<void>,
  ehDefinitiva: (error: unknown) => boolean,
  colocarEmQuarentena: (operacao: T, error: unknown) => Promise<void>,
): Promise<ResultadoProcessamentoOffline> {
  const resultado: ResultadoProcessamentoOffline = {
    concluidas: [],
    sincronizadas: 0,
    quarentena: 0,
    interrompida: false,
  };

  for (const operacao of operacoes) {
    try {
      await executar(operacao);
      resultado.concluidas.push(operacao.id);
      resultado.sincronizadas += 1;
    } catch (error) {
      if (!ehDefinitiva(error)) {
        resultado.interrompida = true;
        break;
      }

      try {
        await colocarEmQuarentena(operacao, error);
        resultado.concluidas.push(operacao.id);
        resultado.quarentena += 1;
      } catch {
        // Never remove an operation from the active outbox unless quarantine persisted.
        resultado.interrompida = true;
        break;
      }
    }
  }

  return resultado;
}
