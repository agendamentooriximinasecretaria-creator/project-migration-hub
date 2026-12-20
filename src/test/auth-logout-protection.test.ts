import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  deveEncerrarSessaoPorTenantMismatch,
  encerrarSessaoLocal,
  executarLogoutComConfirmacao,
} from '@/cad/features/auth/logoutProtection';
import {
  contarPendenciasLocaisRapida,
  definirContextoOffline,
  enfileirar,
  lerFila,
} from '@/cad/features/offline';
import { criarControlePersistenciaQuery } from '@/cad/lib/queryPersistence';

const CHAVE_FILA_TESTE = 'cad-visita-fila-offline-v1';
const CHAVE_CONTAGEM_TESTE = `${CHAVE_FILA_TESTE}:count`;
const CHAVE_CACHE_TESTE = 'CAD_VISITA_QUERY_CACHE_V1';

beforeEach(() => {
  localStorage.removeItem(CHAVE_FILA_TESTE);
  localStorage.removeItem(CHAVE_CONTAGEM_TESTE);
  definirContextoOffline(null, null);
});

afterEach(() => {
  localStorage.removeItem(CHAVE_FILA_TESTE);
  localStorage.removeItem(CHAVE_CONTAGEM_TESTE);
  definirContextoOffline(null, null);
});

describe('bloqueio de sessão por município', () => {
  it('identifica quando a organização autenticada não corresponde ao subdomínio', () => {
    expect(deveEncerrarSessaoPorTenantMismatch('oriximina', 'terra-santa')).toBe(true);
  });

  it('não bloqueia quando o município corresponde ou não há subdomínio de tenant', () => {
    expect(deveEncerrarSessaoPorTenantMismatch('oriximina', 'oriximina')).toBe(false);
    expect(deveEncerrarSessaoPorTenantMismatch(null, 'oriximina')).toBe(false);
  });

  it('encerra somente a sessão local no Supabase', async () => {
    const signOut = vi.fn().mockResolvedValue({ error: null });

    await encerrarSessaoLocal({ signOut });

    expect(signOut).toHaveBeenCalledOnce();
    expect(signOut).toHaveBeenCalledWith({ scope: 'local' });
  });
});

describe('proteção do logout com operações offline', () => {
  it('executa o logout sem diálogo quando a fila está vazia', async () => {
    const confirmar = vi.fn((_mensagem: string) => false);
    const executarLogout = vi.fn().mockResolvedValue(undefined);

    const resultado = await executarLogoutComConfirmacao(
      contarPendenciasLocaisRapida(),
      confirmar,
      executarLogout,
    );

    expect(await contarPendenciasLocaisRapida()).toBe(0);
    expect(resultado).toBe(true);
    expect(confirmar).not.toHaveBeenCalled();
    expect(executarLogout).toHaveBeenCalledOnce();
  });

  it('conta a fila e preserva todas as operações de cada usuário e organização durante o logout', async () => {
    definirContextoOffline('usuario-a', 'organizacao-a');
    enfileirar('createCase', { protocolo: 'A-001' });

    definirContextoOffline('usuario-b', 'organizacao-b');
    enfileirar('createCitizen', { nome: 'Cidadão B' });

    const antes = lerFila();
    const confirmar = vi.fn((_mensagem: string) => true);
    const executarLogout = vi.fn().mockResolvedValue(undefined);

    const resultado = await executarLogoutComConfirmacao(
      contarPendenciasLocaisRapida(),
      confirmar,
      executarLogout,
    );

    expect(resultado).toBe(true);
    expect(confirmar).toHaveBeenCalledOnce();
    expect(confirmar.mock.calls[0]?.[0]).toContain('2 operações pendentes');
    expect(executarLogout).toHaveBeenCalledOnce();
    expect(lerFila()).toEqual(antes);
    expect(lerFila().map((operacao) => [operacao.userId, operacao.organizationId])).toEqual([
      ['usuario-a', 'organizacao-a'],
      ['usuario-b', 'organizacao-b'],
    ]);
  });

  it('cancela sem executar limpeza ou logout quando o usuário rejeita', async () => {
    const confirmar = vi.fn((_mensagem: string) => false);
    const executarLogout = vi.fn().mockResolvedValue(undefined);

    const resultado = await executarLogoutComConfirmacao(2, confirmar, executarLogout);

    expect(resultado).toBe(false);
    expect(confirmar.mock.calls[0]?.[0]).toContain('2 operações pendentes');
    expect(executarLogout).not.toHaveBeenCalled();
  });
});

describe('serialização da persistência do cache de consultas', () => {
  it('impede uma gravação antiga de recriar o cache depois da exclusão', async () => {
    let valor: string | null = 'cache-anterior';
    const sinais = {
      iniciar: undefined as (() => void) | undefined,
      liberar: undefined as (() => void) | undefined,
    };
    let bloquearGravacao = false;
    const armazenamento = {
      getItem: vi.fn(async () => valor),
      setItem: vi.fn(async (_chave: string, novoValor: string) => {
        if (bloquearGravacao) {
          sinais.iniciar?.();
          await new Promise<void>((resolve) => {
            sinais.liberar = resolve;
          });
        }
        valor = novoValor;
      }),
      removeItem: vi.fn(async () => {
        valor = null;
      }),
    };
    const controle = criarControlePersistenciaQuery(armazenamento);
    const epochAntiga = controle.obterEstado().epoch;
    const persisterAntigo = controle.criarArmazenamento(epochAntiga);

    await persisterAntigo.setItem(CHAVE_CACHE_TESTE, 'cache-anterior');

    bloquearGravacao = true;
    const gravacaoIniciada = new Promise<void>((resolve) => {
      sinais.iniciar = resolve;
    });
    const gravacaoAtrasada = persisterAntigo.setItem(CHAVE_CACHE_TESTE, 'cache-vazio');
    await gravacaoIniciada;

    const exclusao = controle.pausarEExcluir(CHAVE_CACHE_TESTE);
    expect(controle.obterEstado().pausada).toBe(true);
    expect(sinais.liberar).toBeDefined();

    const liberar = sinais.liberar;
    if (!liberar) throw new Error('A gravação simulada não iniciou.');
    liberar();

    await Promise.all([gravacaoAtrasada, exclusao]);
    expect(armazenamento.removeItem).toHaveBeenCalledOnce();
    expect(valor).toBeNull();

    // Uma chamada atrasada do persister desmontado não pode recriar a chave.
    await persisterAntigo.setItem(CHAVE_CACHE_TESTE, 'cache-vazio');
    expect(valor).toBeNull();

    await controle.retomar();
    const persisterNovo = controle.criarArmazenamento(controle.obterEstado().epoch);
    await persisterNovo.setItem(CHAVE_CACHE_TESTE, 'cache-da-nova-sessao');

    expect(valor).toBe('cache-da-nova-sessao');
  });
});
