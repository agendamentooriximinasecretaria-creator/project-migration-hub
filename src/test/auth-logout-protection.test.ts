import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { outbox } = vi.hoisted(() => ({ outbox: { rows: [] as any[] } }));
vi.mock('@/cad/lib/cad-offline-queue-storage', () => ({
  saveCadOfflineQueueOperation: vi.fn(async (scope: any, id: string, payload: any) => {
    outbox.rows = [...outbox.rows.filter((row) => row.id !== id), { scope, id, payload: structuredClone(payload) }];
  }),
  loadCadOfflineQueueOperations: vi.fn(async (scope: any) => outbox.rows
    .filter((row) => row.scope.userId === scope.userId && row.scope.organizationId === scope.organizationId)
    .map((row) => structuredClone(row.payload))),
  deleteCadOfflineQueueOperations: vi.fn(async (scope: any, ids: string[]) => {
    outbox.rows = outbox.rows.filter((row) => !(ids.includes(row.id)
      && row.scope.userId === scope.userId && row.scope.organizationId === scope.organizationId));
  }),
  clearCadOfflineQueueScope: vi.fn(async (scope: any) => {
    outbox.rows = outbox.rows.filter((row) => !(row.scope.userId === scope.userId && row.scope.organizationId === scope.organizationId));
  }),
}));
import {
  deveEncerrarSessaoPorTenantMismatch,
  encerrarSessaoLocal,
  encerrarSessaoComNavegacaoCompleta,
  executarLogoutComConfirmacao,
} from '@/cad/features/auth/logoutProtection';
import {
  contarPendenciasLocaisParaLogout,
  contarPendenciasLocaisRapida,
  definirContextoOffline,
  enfileirar,
  lerFila,
} from '@/cad/features/offline';
import { criarControlePersistenciaQuery } from '@/cad/lib/queryPersistence';

const CHAVE_FILA_TESTE = 'cad-visita-fila-offline-v1';
const CHAVE_CONTAGEM_TESTE = 'cad-visita-fila-offline-count';
const CHAVE_CACHE_TESTE = 'CAD_VISITA_QUERY_CACHE_V1';

beforeEach(() => {
  localStorage.removeItem(CHAVE_FILA_TESTE);
  localStorage.removeItem(CHAVE_CONTAGEM_TESTE);
  outbox.rows = [];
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

  it('navega depois do signOut e não aguarda a limpeza do cache', async () => {
    const passos: string[] = [];
    let liberarLimpeza!: () => void;
    const limpezaPendente = new Promise<void>((resolve) => {
      liberarLimpeza = resolve;
    });
    const signOut = vi.fn(async () => {
      passos.push('signOut-local');
      return { error: null };
    });
    const pausarCache = vi.fn(() => {
      passos.push('pausar-cache');
      return limpezaPendente;
    });
    const navegar = vi.fn(() => passos.push('navegar-login'));

    await encerrarSessaoComNavegacaoCompleta(
      { signOut },
      pausarCache,
      navegar,
    );

    expect(passos).toEqual(['pausar-cache', 'signOut-local', 'navegar-login']);
    expect(navegar).toHaveBeenCalledOnce();
    liberarLimpeza();
  });

  it('não navega quando o Supabase devolve erro ao encerrar a sessão', async () => {
    const navegar = vi.fn();
    const signOut = vi.fn().mockResolvedValue({ error: new Error('falha local') });

    await expect(
      encerrarSessaoComNavegacaoCompleta(
        { signOut },
        async () => undefined,
        navegar,
      ),
    ).rejects.toThrow('falha local');

    expect(navegar).not.toHaveBeenCalled();
  });
});

describe('proteção do logout com operações offline', () => {
  it('consulta somente o metadado e nunca lê a fila completa no clique em Sair', () => {
    const leitura = vi.spyOn(Storage.prototype, 'getItem');

    expect(contarPendenciasLocaisParaLogout()).toBeNull();
    expect(leitura).toHaveBeenCalledWith(CHAVE_CONTAGEM_TESTE);
    expect(leitura).not.toHaveBeenCalledWith(CHAVE_FILA_TESTE);

    leitura.mockRestore();
  });

  it('pede confirmação genérica quando a contagem não está disponível, sem ler a fila', async () => {
    const confirmar = vi.fn((_mensagem: string) => true);
    const executarLogout = vi.fn().mockResolvedValue(undefined);

    const resultado = await executarLogoutComConfirmacao(null, confirmar, executarLogout);

    expect(resultado).toBe(true);
    expect(confirmar).toHaveBeenCalledOnce();
    expect(confirmar.mock.calls[0]?.[0]).toContain('sem ler a fila completa');
    expect(executarLogout).toHaveBeenCalledOnce();
  });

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
    await enfileirar('createCase', { protocolo: 'A-001' });

    definirContextoOffline('usuario-b', 'organizacao-b');
    await enfileirar('createCitizen', { nome: 'Cidadão B' });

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
      ['usuario-b', 'organizacao-b'],
    ]);
    definirContextoOffline('usuario-a', 'organizacao-a');
    await contarPendenciasLocaisRapida();
    expect(lerFila().map((operacao) => [operacao.userId, operacao.organizationId])).toEqual([
      ['usuario-a', 'organizacao-a'],
    ]);
    definirContextoOffline('usuario-b', 'organizacao-b');
    await contarPendenciasLocaisRapida();
    expect(lerFila()).toEqual(antes);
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
  it('pausa gravações sem notificar React antes da navegação completa', async () => {
    const armazenamento = {
      getItem: vi.fn(async () => 'cache-anterior'),
      setItem: vi.fn(async () => undefined),
      removeItem: vi.fn(async () => undefined),
    };
    const controle = criarControlePersistenciaQuery(armazenamento);
    const ouvinte = vi.fn();
    controle.assinar(ouvinte);

    await controle.pausarEExcluir(CHAVE_CACHE_TESTE, false);

    expect(controle.obterEstado().pausada).toBe(true);
    expect(ouvinte).not.toHaveBeenCalled();
    const adaptadorAntigo = controle.criarArmazenamento(0);
    await adaptadorAntigo.setItem(CHAVE_CACHE_TESTE, 'não-gravar');
    expect(armazenamento.setItem).not.toHaveBeenCalled();
  });

  it('impede uma gravação antiga de recriar o cache depois da exclusão', async () => {
    let valor: string | null = 'cache-anterior';
    const armazenamento = {
      getItem: vi.fn(async () => valor),
      setItem: vi.fn(async (_chave: string, novoValor: string) => {
        valor = novoValor;
      }),
      removeItem: vi.fn(async () => {
        valor = null;
      }),
    };
    const controle = criarControlePersistenciaQuery(armazenamento);
    const persisterAntigo = controle.criarArmazenamento(controle.obterEstado().epoch);

    await persisterAntigo.setItem(CHAVE_CACHE_TESTE, 'cache-anterior');
    expect(armazenamento.setItem).toHaveBeenCalledOnce();

    // Pausa primeiro a geração antiga e aguarda a exclusão terminar.
    await controle.pausarEExcluir(CHAVE_CACHE_TESTE);
    expect(controle.obterEstado().pausada).toBe(true);
    expect(armazenamento.removeItem).toHaveBeenCalledOnce();
    expect(valor).toBeNull();

    // Mesmo que o persister desmontado tente salvar depois da limpeza, a gravação é ignorada.
    await persisterAntigo.setItem(CHAVE_CACHE_TESTE, 'cache-vazio');
    expect(armazenamento.setItem).toHaveBeenCalledOnce();
    expect(valor).toBeNull();

    await controle.retomar();
    const persisterNovo = controle.criarArmazenamento(controle.obterEstado().epoch);
    await persisterNovo.setItem(CHAVE_CACHE_TESTE, 'cache-da-nova-sessao');

    expect(armazenamento.setItem).toHaveBeenCalledTimes(2);
    expect(valor).toBe('cache-da-nova-sessao');
  });
});
