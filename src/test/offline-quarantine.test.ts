import { describe, expect, it, vi } from 'vitest';
import {
  falhaDefinitivaDeNegocio,
  processarFilaComQuarentena,
} from '@/cad/features/offline-quarantine';

type Operacao = { id: string; valor: string };

describe('quarentena da fila offline', () => {
  it('pausa diante de falha de rede e preserva a operação rejeitada e as seguintes', async () => {
    const operacoes: Operacao[] = [
      { id: 'op-1', valor: 'primeira' },
      { id: 'op-2', valor: 'segunda' },
      { id: 'op-3', valor: 'terceira' },
    ];
    const enviar = vi.fn(async (operacao: Operacao) => {
      if (operacao.id === 'op-2') throw new TypeError('Failed to fetch');
    });
    const quarentena = vi.fn<(operacao: Operacao, error: unknown) => Promise<void>>(async () => undefined);

    const resultado = await processarFilaComQuarentena(
      operacoes,
      enviar,
      falhaDefinitivaDeNegocio,
      quarentena,
    );

    expect(resultado).toMatchObject({
      concluidas: ['op-1'],
      sincronizadas: 1,
      quarentena: 0,
      interrompida: true,
    });
    expect(enviar.mock.calls.map(([operacao]) => operacao.id)).toEqual(['op-1', 'op-2']);
    expect(quarentena).not.toHaveBeenCalled();
    expect(operacoes.filter((operacao) => !resultado.concluidas.includes(operacao.id)).map((item) => item.id)).toEqual([
      'op-2',
      'op-3',
    ]);
  });

  it('move erro 400/422 para quarentena e envia as operações válidas seguintes', async () => {
    const operacoes: Operacao[] = [
      { id: 'op-400', valor: 'requisição inválida' },
      { id: 'op-422', valor: 'regra de negócio inválida' },
      { id: 'op-ok', valor: 'válida' },
    ];
    const enviar = vi.fn(async (operacao: Operacao) => {
      if (operacao.id === 'op-400') throw { status: 400, message: 'Bad Request' };
      if (operacao.id === 'op-422') throw { status: 422, message: 'Unprocessable Entity' };
    });
    const quarentena = vi.fn<(operacao: Operacao, error: unknown) => Promise<void>>(async () => undefined);

    const resultado = await processarFilaComQuarentena(
      operacoes,
      enviar,
      falhaDefinitivaDeNegocio,
      quarentena,
    );

    expect(resultado).toMatchObject({
      concluidas: ['op-400', 'op-422', 'op-ok'],
      sincronizadas: 1,
      quarentena: 2,
      interrompida: false,
    });
    expect(quarentena.mock.calls.map(([operacao]) => operacao.id)).toEqual(['op-400', 'op-422']);
    expect(enviar.mock.calls.map(([operacao]) => operacao.id)).toEqual(['op-400', 'op-422', 'op-ok']);
  });

  it('classifica RLS e constraints como definitivos, mas preserva 401, timeout e 5xx', () => {
    expect(falhaDefinitivaDeNegocio({ status: 403, message: 'Forbidden' })).toBe(true);
    expect(falhaDefinitivaDeNegocio({ code: '42501', message: 'permission denied' })).toBe(true);
    expect(falhaDefinitivaDeNegocio({ code: '23503', message: 'violates foreign key constraint' })).toBe(true);
    expect(falhaDefinitivaDeNegocio(new Error('A visita já está cancelada e não pode receber resultado.'))).toBe(true);
    expect(falhaDefinitivaDeNegocio(new Error('Visita não encontrada ou inacessível nesta organização.'))).toBe(true);
    expect(falhaDefinitivaDeNegocio({ status: 401, message: 'Unauthorized' })).toBe(false);
    expect(falhaDefinitivaDeNegocio({ status: 408, message: 'Request Timeout' })).toBe(false);
    expect(falhaDefinitivaDeNegocio({ status: 503, message: 'Service Unavailable' })).toBe(false);
    expect(falhaDefinitivaDeNegocio({ code: '28P01', message: 'invalid authorization specification' })).toBe(false);
    expect(falhaDefinitivaDeNegocio({ code: '42601', message: 'syntax error' })).toBe(false);
  });
});
