export interface EtapaAtualizacao {
  nome: string;
  executar: () => Promise<void>;
  reverter: () => Promise<void>;
}

function mensagemErro(error: unknown): string {
  return error instanceof Error ? error.message : 'Erro inesperado ao persistir os dados.';
}

/**
 * Executes dependent writes in order and compensates attempted steps in reverse
 * order when one fails. Each compensator must be safe when its execute partially
 * completed (for example, when the network failed after the server committed).
 */
export async function executarEtapasComRollback(etapas: EtapaAtualizacao[]): Promise<void> {
  const tentadas: EtapaAtualizacao[] = [];
  let etapaAtual = 'validação';

  try {
    for (const etapa of etapas) {
      etapaAtual = etapa.nome;
      // Register before execute so a partially completed write is compensated too.
      tentadas.push(etapa);
      await etapa.executar();
    }
  } catch (error) {
    const falhasRollback: string[] = [];
    for (const etapa of tentadas.reverse()) {
      try {
        await etapa.reverter();
      } catch (rollbackError) {
        falhasRollback.push(`${etapa.nome}: ${mensagemErro(rollbackError)}`);
      }
    }

    const base = `Falha ao salvar ${etapaAtual}: ${mensagemErro(error)}.`;
    if (falhasRollback.length === 0) {
      throw new Error(`${base} As etapas anteriores foram revertidas.`);
    }

    throw new Error(
      `${base} Atenção: o rollback lógico também encontrou falha em: ${falhasRollback.join('; ')}. Verifique o atendimento antes de tentar novamente.`,
    );
  }
}
