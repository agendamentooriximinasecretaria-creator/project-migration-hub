import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { modoDemo } from '@/cad/lib/supabase';
import type {
  Appointment,
  CaseFormValues,
  Citizen,
  CitizenFormValues,
  ServiceCase,
  TeamMember,
  Visit,
  VisitResult,
} from '@/cad/lib/types';
import * as api from './api';
import { idempotencyKeyFromOperationId } from '@/cad/lib/idempotency';
import { deleteCadLocalFormDraft } from '@/cad/lib/cad-form-draft-local';
import {
  clearCadOfflineQueueScope,
  deleteCadOfflineQueueOperations,
  loadCadOfflineQueueOperations,
  saveCadOfflineQueueOperation,
  saveCadOfflineQuarantineOperation,
} from '@/cad/lib/cad-offline-queue-storage';
import { falhaDefinitivaDeNegocio, processarFilaComQuarentena } from './offline-quarantine';

/* ============================================================================
 * Modo offline seguro (simples e prático)
 * ----------------------------------------------------------------------------
 *  - O TanStack Query persiste as consultas em IndexedDB (ver main.tsx), então
 *    listas e fichas já carregadas continuam visíveis sem internet.
 *  - Operações de escrita feitas sem conexão vão para uma fila local (outbox).
 *  - Ao voltar a conexão, a fila é sincronizada em ordem.
 * ========================================================================== */

export type TipoOperacao =
  | 'createCase'
  | 'updateCase'
  | 'deleteCase'
  | 'restoreCase'
  | 'createCitizen'
  | 'updateCitizen'
  | 'createAppointment'
  | 'updateAppointment'
  | 'updateVisit'
  | 'registerVisitResult'
  | 'completeVisitWithResult'
  | 'assignCase'
  | 'createTeamMember'
  | 'updateTeamMember';

export type DraftCleanup = {
  formType: 'case-create' | 'citizen-create';
  draftKey: string;
  expectedRevision: string | null;
};

interface Operacao {
  id: string;
  tipo: TipoOperacao;
  payload: unknown;
  criadaEm: string;
  userId?: string;
  organizationId?: string;
  draftToClear?: DraftCleanup;
}

interface ContextoOffline {
  userId: string;
  organizationId: string;
}

let contextoOffline: ContextoOffline | null = null;

const CHAVE_FILA_LEGADA = 'cad-visita-fila-offline-v1';
const CHAVE_CONTAGEM = 'cad-visita-fila-offline-count';
const EVENTO_FILA = 'cad-fila-alterada';
const LOCK_NAME = 'cadvisita_offline_sync_lock';
const CANAL_SYNC_NAME = 'cadvisita_offline_sync_channel';
let canalSync: BroadcastChannel | null = null;
let sincronizando = false;
let filaEmMemoria: Operacao[] = [];
let contextoCarregado: string | null = null;
let cargaContexto: Promise<void> | null = null;

function agora(): string {
  return new Date().toISOString();
}

function chaveContexto(contexto: ContextoOffline): string {
  return `${contexto.organizationId}:${contexto.userId}`;
}

function chaveContagem(contexto: ContextoOffline): string {
  return `${CHAVE_CONTAGEM}:${contexto.organizationId}:${contexto.userId}`;
}

function parseContagem(value: string | null): number | null {
  if (value === null || !/^\d+$/.test(value)) return null;
  const total = Number(value);
  return Number.isSafeInteger(total) ? total : null;
}

function salvarContagem(contexto: ContextoOffline, total: number): void {
  try {
    // Apenas contadores agregados sem payload/PII permanecem no localStorage.
    localStorage.setItem(chaveContagem(contexto), String(Math.max(0, Math.floor(total))));
    let totalGlobal = 0;
    const prefix = `${CHAVE_CONTAGEM}:`;
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (key?.startsWith(prefix)) {
        totalGlobal += parseContagem(localStorage.getItem(key)) ?? 0;
      }
    }
    localStorage.setItem(CHAVE_CONTAGEM, String(totalGlobal));
  } catch {
    // A fila criptografada continua sendo a fonte de verdade.
  }
}

function lerContagem(contexto: ContextoOffline | null): number | null {
  try {
    const global = parseContagem(localStorage.getItem(CHAVE_CONTAGEM));
    if (global !== null) return global;
    const scoped = contexto ? parseContagem(localStorage.getItem(chaveContagem(contexto))) : null;
    if (scoped !== null) return scoped;
    return parseContagem(localStorage.getItem(`${CHAVE_FILA_LEGADA}:count`));
  } catch {
    return null;
  }
}

function notificarFilaAlterada(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENTO_FILA));
}

function publicarFilaAlteradaParaOutrasAbas(): void {
  try {
    canalSync?.postMessage({ tipo: 'fila_alterada' });
  } catch {
    // BroadcastChannel é apenas uma notificação; a IndexedDB permanece como fonte da verdade.
  }
}

async function recarregarFilaAposNotificacaoRemota(): Promise<void> {
  const contexto = contextoOffline;
  if (!contexto) return;
  const chave = chaveContexto(contexto);

  try {
    // Aguarda eventual carga inicial antes de invalidar o snapshot em memória.
    if (cargaContexto) await cargaContexto;
    if (!contextoOffline || chaveContexto(contextoOffline) !== chave) return;
    contextoCarregado = null;
    await garantirFilaCarregada();
    notificarFilaAlterada();
  } catch {
    // A falha de atualização visual não pode apagar nem alterar pendências persistidas.
  }
}

function garantirCanalSync(): void {
  if (canalSync || typeof BroadcastChannel === 'undefined') return;
  try {
    canalSync = new BroadcastChannel(CANAL_SYNC_NAME);
    canalSync.onmessage = (event: MessageEvent<unknown>) => {
      const mensagem = event.data as { tipo?: unknown } | null;
      if (mensagem?.tipo === 'fila_alterada') {
        void recarregarFilaAposNotificacaoRemota();
      }
    };
  } catch {
    canalSync = null;
  }
}

function fecharCanalSync(): void {
  try {
    canalSync?.close();
  } catch {
    // O suporte a BroadcastChannel pode ser parcial em ambientes embarcados.
  } finally {
    canalSync = null;
  }
}

function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `op-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
}

export function estaOnline(): boolean {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine;
}

export function falhaDeRede(erro: unknown): boolean {
  if (!erro) return false;
  const mensagens = [
    erro instanceof Error ? erro.message : '',
    typeof erro === 'object' && 'message' in (erro as object) ? String((erro as { message?: unknown }).message ?? '') : '',
    String(erro),
  ].join(' ').toLowerCase();
  return [
    'failed to fetch', 'networkerror', 'network error', 'network request failed',
    'err_network', 'fetch failed', 'load failed', 'timeout', 'offline',
  ].some((value) => mensagens.includes(value));
}

async function migrarFilaLegada(): Promise<void> {
  let raw: string | null;
  try {
    raw = localStorage.getItem(CHAVE_FILA_LEGADA);
  } catch {
    throw new Error('Não foi possível ler a fila offline antiga. As pendências foram preservadas.');
  }
  if (!raw) return;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    throw new Error('A fila offline antiga está inválida. Ela foi mantida para recuperação; nenhuma pendência foi removida.');
  }
  if (!Array.isArray(parsed)) {
    throw new Error('A fila offline antiga não está em formato reconhecido. Ela foi mantida para recuperação.');
  }

  const grouped = new Map<string, { scope: ContextoOffline; operations: Operacao[] }>();
  for (const item of parsed) {
    if (
      !item || typeof item !== 'object'
      || typeof (item as Operacao).id !== 'string'
      || typeof (item as Operacao).userId !== 'string'
      || typeof (item as Operacao).organizationId !== 'string'
      || !(item as Operacao).userId
      || !(item as Operacao).organizationId
    ) {
      throw new Error('Há uma pendência offline antiga sem identificação segura de usuário e município. A fila original foi mantida, sem sincronização ou descarte.');
    }
    const operation = item as Operacao;
    const scope = { userId: operation.userId!, organizationId: operation.organizationId! };
    const key = chaveContexto(scope);
    const group = grouped.get(key) ?? { scope, operations: [] };
    group.operations.push(operation);
    grouped.set(key, group);
  }

  // Persiste cada operação com AES-GCM antes de apagar a fila legada em texto puro.
  for (const { scope, operations } of grouped.values()) {
    for (const operation of operations) {
      await saveCadOfflineQueueOperation(scope, operation.id, operation);
    }
    salvarContagem(scope, operations.length);
  }
  try {
    localStorage.removeItem(CHAVE_FILA_LEGADA);
    localStorage.removeItem(`${CHAVE_FILA_LEGADA}:count`);
  } catch {
    // Repetir a migração é seguro: gravações usam a chave estável da operação.
    throw new Error('As operações foram criptografadas, mas não foi possível remover a cópia antiga. Tente novamente.');
  }
}

async function carregarFilaDoContexto(contexto: ContextoOffline): Promise<void> {
  const key = chaveContexto(contexto);
  if (contextoCarregado === key) return;
  await migrarFilaLegada();
  const operations = await loadCadOfflineQueueOperations(contexto);
  filaEmMemoria = operations as Operacao[];
  contextoCarregado = key;
  salvarContagem(contexto, filaEmMemoria.length);
  notificarFilaAlterada();
}

export function definirContextoOffline(userId: string | null, organizationId: string | null): void {
  contextoOffline = userId && organizationId ? { userId, organizationId } : null;
  if (contextoOffline) garantirCanalSync();
  else fecharCanalSync();
  contextoCarregado = null;
  filaEmMemoria = [];
  cargaContexto = contextoOffline
    ? carregarFilaDoContexto(contextoOffline).catch((error: unknown) => {
      const message = error instanceof Error ? error.message : 'Não foi possível carregar a fila offline segura.';
      toast.error(message);
    }).finally(() => { cargaContexto = null; })
    : null;
  notificarFilaAlterada();
}

async function garantirFilaCarregada(): Promise<ContextoOffline> {
  const contexto = contextoOffline;
  if (!contexto) {
    throw new Error('Não foi possível vincular a operação offline a uma organização autenticada. Reconecte e entre novamente.');
  }
  if (cargaContexto) await cargaContexto;
  if (contextoCarregado !== chaveContexto(contexto)) await carregarFilaDoContexto(contexto);
  return contexto;
}

export function lerFila(): Operacao[] {
  return [...filaEmMemoria];
}

export async function enfileirar(
  tipo: TipoOperacao,
  payload: unknown,
  draftToClear?: DraftCleanup,
): Promise<Operacao> {
  const contexto = await garantirFilaCarregada();
  const operation: Operacao = {
    id: uid(),
    tipo,
    payload,
    criadaEm: agora(),
    userId: contexto.userId,
    organizationId: contexto.organizationId,
    ...(draftToClear ? { draftToClear } : {}),
  };
  await saveCadOfflineQueueOperation(contexto, operation.id, operation);
  filaEmMemoria = [...filaEmMemoria, operation];
  salvarContagem(contexto, filaEmMemoria.length);
  notificarFilaAlterada();
  return operation;
}

export function tamanhoFila(): number {
  return contextoOffline ? (lerContagem(contextoOffline) ?? filaEmMemoria.length) : 0;
}

export async function limparFila(): Promise<void> {
  const contexto = await garantirFilaCarregada();
  await clearCadOfflineQueueScope(contexto);
  filaEmMemoria = [];
  salvarContagem(contexto, 0);
  notificarFilaAlterada();
}

export function contarPendenciasLocais(): number {
  return tamanhoFila();
}

export function contarPendenciasLocaisParaLogout(): number | null {
  return lerContagem(contextoOffline);
}

export async function contarPendenciasLocaisRapida(): Promise<number> {
  if (!contextoOffline) {
    try {
      await migrarFilaLegada();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível migrar a fila offline antiga.');
    }
    return lerContagem(null) ?? 0;
  }
  try {
    await garantirFilaCarregada();
    return lerContagem(contextoOffline) ?? filaEmMemoria.length;
  } catch {
    return lerContagem(contextoOffline) ?? 0;
  }
}

export async function descartarFilaLocal(): Promise<void> {
  const contexto = await garantirFilaCarregada();
  await clearCadOfflineQueueScope(contexto);
  filaEmMemoria = [];
  salvarContagem(contexto, 0);
  notificarFilaAlterada();
}

/* ------------------------------------------------------------ fallbacks ---- */

export function casoPendente(values: CaseFormValues, idBase?: string): ServiceCase {
  const id = `pendente-${idBase ?? uid()}`;
  return {
    id,
    organization_id: 'offline',
    protocol: `PENDENTE-${id.slice(-6).toUpperCase()}`,
    case_type: values.case_type,
    citizen_id: 'offline',
    reference_year_id: values.reference_year_id ?? null,
    appointment_date: values.appointment_date || null,
    appointment_time: values.appointment_time || null,
    situation: (values.situation || null) as ServiceCase['situation'],
    visit_status: values.visit_status,
    observation: values.observation || null,
    result: values.result || null,
    result_detail: values.result_detail || null,
    assigned_to: values.assigned_to || null,
    reception_id: values.reception_id || null,
    legacy_id: null,
    origin: 'offline',
    created_by: null,
    created_by_name: 'Registrado offline',
    created_at: agora(),
    updated_by: null,
    updated_by_name: null,
    updated_at: agora(),
    deleted_at: null,
    deleted_by: null,
    deleted_reason: null,
  };
}

export function cidadaoPendente(values: CitizenFormValues, idBase?: string): Citizen {
  return {
    id: `pendente-${idBase ?? uid()}`,
    organization_id: 'offline',
    full_name: values.full_name,
    cpf: values.cpf || null,
    nis: values.nis || null,
    birth_date: values.birth_date || null,
    phone: values.phone || null,
    mobile: values.mobile || null,
    notes: values.notes || null,
    active: true,
    social_benefits: values.social_benefits ?? [],
    cadunico_last_updated_at: values.cadunico_last_updated_at || null,
    created_at: agora(),
    updated_at: agora(),
  };
}

export function agendamentoPendente(dados: { case_id: string; scheduled_date: string; scheduled_time?: string | undefined; assigned_to?: string | undefined; notes?: string | undefined }, idBase?: string): Appointment {
  return {
    id: `pendente-${idBase ?? uid()}`,
    organization_id: 'offline',
    case_id: dados.case_id,
    scheduled_date: dados.scheduled_date,
    scheduled_time: dados.scheduled_time ?? null,
    assigned_to: dados.assigned_to ?? null,
    status: 'agendado',
    notes: dados.notes ?? null,
    created_by: null,
    created_at: agora(),
    updated_at: agora(),
  };
}

export function equipePendente(dados: { full_name: string; role_title?: string  | undefined}): TeamMember {
  return {
    id: `pendente-${uid()}`,
    organization_id: 'offline',
    profile_id: null,
    full_name: dados.full_name,
    role_title: dados.role_title ?? null,
    active: true,
    created_at: agora(),
  };
}

export function resultadoPendente(): VisitResult {
  return {
    id: `pendente-${uid()}`,
    visit_id: 'offline',
    result: 'PENDENTE',
    notes: null,
    created_by: null,
    created_by_name: 'Registrado offline',
    created_at: agora(),
  };
}

/* --------------------------------------------------------------- executar --- */

export async function executarOffline<T>(
  tipo: TipoOperacao,
  payload: unknown,
  executar: () => Promise<T>,
  fallback: () => T,
  draftToClear?: DraftCleanup,
): Promise<T> {
  if (modoDemo) return executar();
  if (estaOnline()) {
    try {
      return await executar();
    } catch (erro) {
      if (!falhaDeRede(erro)) throw erro;
    }
  }
  try {
    await enfileirar(tipo, payload, draftToClear);
  } catch (error) {
    toast.error(error instanceof Error
      ? error.message
      : 'Não foi possível salvar a operação offline com segurança. Nenhuma alteração foi registrada.');
    throw error;
  }
  return fallback();
}

async function executarOperacao(op: Operacao): Promise<void> {
  switch (op.tipo) {
    case 'createCase': {
      const payload = op.payload as CaseFormValues | { values: CaseFormValues; requestId: string; draftToClear?: DraftCleanup };
      if ('values' in payload && 'requestId' in payload) {
        await api.createCase(payload.values, payload.requestId);
        if ('draftToClear' in payload && payload.draftToClear) {
          try {
            await api.deleteFormDraftAfterOfflineSync(
              payload.draftToClear.formType,
              payload.draftToClear.draftKey,
              payload.draftToClear.expectedRevision,
            );
            if (op.organizationId && op.userId) {
              await deleteCadLocalFormDraft(
                op.organizationId,
                op.userId,
                payload.draftToClear.formType,
                payload.draftToClear.draftKey,
              );
            }
          } catch (error) {
            console.warn('[CADvisita] Não foi possível remover o rascunho após sincronizar o atendimento.', error);
          }
        }
      } else {
        // Compatibilidade com itens offline gravados antes da chave explícita.
        await api.createCase(payload as CaseFormValues, idempotencyKeyFromOperationId(op.id));
      }
      break;
    }
    case 'updateCase': {
      const p = op.payload as {
        id: string;
        values: CaseFormValues;
        ids?: Parameters<typeof api.updateCase>[2];
      };
      const idBase = idempotencyKeyFromOperationId(op.id);
      const ids = p.ids ?? {
        appointmentId: idempotencyKeyFromOperationId(`${idBase}:appointment`),
        visitId: idempotencyKeyFromOperationId(`${idBase}:visit`),
        resultId: idempotencyKeyFromOperationId(`${idBase}:result`),
      };
      await api.updateCase(p.id, p.values, ids);
      break;
    }
    case 'deleteCase': {
      const p = op.payload as { id: string; reason: string | null };
      await api.deleteCase(p.id, p.reason);
      break;
    }
    case 'restoreCase':
      await api.restoreCase(op.payload as string);
      break;
    case 'createCitizen': {
      const payload = op.payload as CitizenFormValues | { values: CitizenFormValues; draftToClear?: DraftCleanup };
      if ('values' in payload) {
        await api.createCitizen(payload.values);
        if (payload.draftToClear) {
          try {
            await api.deleteFormDraftAfterOfflineSync(
              payload.draftToClear.formType,
              payload.draftToClear.draftKey,
              payload.draftToClear.expectedRevision,
            );
            if (op.organizationId && op.userId) {
              await deleteCadLocalFormDraft(
                op.organizationId,
                op.userId,
                payload.draftToClear.formType,
                payload.draftToClear.draftKey,
              );
            }
          } catch (error) {
            console.warn('[CADvisita] Não foi possível remover o rascunho após sincronizar o cidadão.', error);
          }
        }
      } else {
        await api.createCitizen(payload);
      }
      break;
    }
    case 'updateCitizen': {
      const p = op.payload as { id: string; values: CitizenFormValues };
      await api.updateCitizen(p.id, p.values);
      break;
    }
    case 'createAppointment': {
      const payload = op.payload as Parameters<typeof api.createAppointment>[0] | {
        dados: Parameters<typeof api.createAppointment>[0];
        requestId: string;
      };
      if ('dados' in payload && 'requestId' in payload) {
        await api.createAppointment(payload.dados, payload.requestId);
      } else {
        // Compatibilidade com itens de agendamento persistidos pela fila anterior.
        await api.createAppointment(payload as Parameters<typeof api.createAppointment>[0], idempotencyKeyFromOperationId(op.id));
      }
      break;
    }
    case 'updateAppointment': {
      const p = op.payload as { id: string; dados: Parameters<typeof api.updateAppointment>[1] };
      await api.updateAppointment(p.id, p.dados);
      break;
    }
    case 'updateVisit': {
      const p = op.payload as { id: string; dados: Parameters<typeof api.updateVisit>[1] };
      await api.updateVisit(p.id, p.dados);
      break;
    }
    case 'registerVisitResult': {
      const p = op.payload as { visitId: string; result: string; notes: string | null; capture?: Parameters<typeof api.registerVisitResult>[3]; requestId?: string };
      const requestId = p.requestId ?? idempotencyKeyFromOperationId(op.id);
      await api.registerVisitResult(p.visitId, p.result, p.notes, p.capture, requestId);
      break;
    }
    case 'completeVisitWithResult': {
      const p = op.payload as {
        visitId: string;
        status: Visit['status'];
        result: string;
        notes: string | null;
        capture?: Parameters<typeof api.completeVisitWithResult>[4];
        requestId?: string;
      };
      const requestId = p.requestId ?? idempotencyKeyFromOperationId(op.id);
      await api.completeVisitWithResult(p.visitId, p.status, p.result, p.notes, p.capture, requestId);
      break;
    }
    case 'assignCase': {
      const p = op.payload as { id: string; memberId: string | null };
      await api.assignCase(p.id, p.memberId);
      break;
    }
    case 'createTeamMember':
      await api.createTeamMember(op.payload as { full_name: string; role_title?: string  | undefined});
      break;
    case 'updateTeamMember': {
      const p = op.payload as { id: string; dados: Parameters<typeof api.updateTeamMember>[1] };
      await api.updateTeamMember(p.id, p.dados);
      break;
    }
    default:
      break;
  }
}

async function processarFilaInterna(): Promise<{ ok: number; erros: number }> {
  if (sincronizando) return { ok: 0, erros: 0 };

  sincronizando = true;
  try {
    const contexto = await garantirFilaCarregada();
    const resultado = await processarFilaComQuarentena(
      [...filaEmMemoria],
      executarOperacao,
      (error) => estaOnline() && !falhaDeRede(error) && falhaDefinitivaDeNegocio(error),
      async (operation, error) => {
        const detalhe = error instanceof Error
          ? { name: error.name, message: error.message.slice(0, 500) }
          : { name: 'Erro', message: String(error).slice(0, 500) };
        await saveCadOfflineQuarantineOperation(contexto, operation.id, {
          version: 1,
          operation,
          quarantinedAt: agora(),
          error: detalhe,
        });
      },
    );

    if (resultado.concluidas.length > 0) {
      // Remove da outbox apenas após sincronização ou persistência confirmada na quarentena AES-GCM.
      await deleteCadOfflineQueueOperations(contexto, resultado.concluidas);
      const concluidasSet = new Set(resultado.concluidas);
      filaEmMemoria = filaEmMemoria.filter((operation) => !concluidasSet.has(operation.id));
      salvarContagem(contexto, filaEmMemoria.length);
      notificarFilaAlterada();
      publicarFilaAlteradaParaOutrasAbas();
    }

    if (resultado.quarentena > 0) {
      toast.error(
        `${resultado.quarentena} operação(ões) offline rejeitada(s) por regra de negócio foram movidas para a quarentena criptografada para análise. As próximas operações válidas continuaram sendo processadas.`,
      );
    }
    return { ok: resultado.sincronizadas, erros: filaEmMemoria.length };
  } catch (error) {
    toast.error(error instanceof Error ? error.message : 'A fila offline não pôde ser lida com segurança. As pendências foram preservadas.');
    return { ok: 0, erros: Math.max(1, filaEmMemoria.length) };
  } finally {
    sincronizando = false;
  }
}

export async function sincronizarFila(): Promise<{ ok: number; erros: number }> {
  if (modoDemo || !estaOnline() || sincronizando || !contextoOffline) {
    return { ok: 0, erros: 0 };
  }

  if (typeof navigator !== 'undefined' && 'locks' in navigator && navigator.locks?.request) {
    return navigator.locks.request(
      LOCK_NAME,
      { ifAvailable: true },
      async (lock) => {
        if (!lock) return { ok: 0, erros: 0 };
        return processarFilaInterna();
      },
    );
  }

  // Em navegadores sem Web Locks, a flag local preserva a proteção dentro da aba.
  return processarFilaInterna();
}

/* ------------------------------------------------------------------ hook ---- */

export function useOfflineStatus() {
  const [online, setOnline] = useState(estaOnline());
  const [pendentes, setPendentes] = useState(() => tamanhoFila());
  const [sincronizandoAgora, setSincronizandoAgora] = useState(false);

  useEffect(() => {
    const atualizar = () => {
      setOnline(estaOnline());
      setPendentes(tamanhoFila());
    };
    const aoOnline = () => {
      setOnline(true);
      setPendentes(tamanhoFila());
      void processar();
    };
    const aoOffline = () => setOnline(false);
    window.addEventListener('online', aoOnline);
    window.addEventListener('offline', aoOffline);
    window.addEventListener(EVENTO_FILA, atualizar);
    return () => {
      window.removeEventListener('online', aoOnline);
      window.removeEventListener('offline', aoOffline);
      window.removeEventListener(EVENTO_FILA, atualizar);
    };
  }, []);

  async function processar() {
    if (modoDemo || !estaOnline() || sincronizando) return;
    const antes = tamanhoFila();
    if (antes === 0) return;
    setSincronizandoAgora(true);
    const resultado = await sincronizarFila();
    setSincronizandoAgora(false);
    setPendentes(tamanhoFila());
    if (resultado.ok > 0) toast.success(`${resultado.ok} operação(ões) offline sincronizada(s).`);
    if (resultado.erros > 0) toast.warning(`${resultado.erros} operação(ões) ainda pendente(s) de sincronização.`);
  }

  useEffect(() => {
    if (!modoDemo && estaOnline() && tamanhoFila() > 0) void processar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sincronizar = useCallback(async () => {
    setSincronizandoAgora(true);
    const resultado = await sincronizarFila();
    setSincronizandoAgora(false);
    setPendentes(tamanhoFila());
    if (resultado.ok > 0) toast.success(`${resultado.ok} operação(ões) sincronizada(s).`);
    if (resultado.erros > 0) toast.warning(`${resultado.erros} operação(ões) ainda pendente(s).`);
    return resultado;
  }, []);

  return {
    online,
    pendentes,
    sincronizando: sincronizandoAgora,
    sincronizar,
    modoDemo,
  };
}

// Mantido para tipagem de uso externo
export type { Visit };
