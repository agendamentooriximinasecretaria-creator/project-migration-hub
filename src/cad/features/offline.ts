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
  | 'assignCase'
  | 'createTeamMember'
  | 'updateTeamMember';

interface Operacao {
  id: string;
  tipo: TipoOperacao;
  payload: unknown;
  criadaEm: string;
  userId?: string;
  organizationId?: string;
}

interface ContextoOffline {
  userId: string;
  organizationId: string;
}

let contextoOffline: ContextoOffline | null = null;

/** Define o contexto confiável a partir do perfil carregado no servidor. */
export function definirContextoOffline(userId: string | null, organizationId: string | null): void {
  contextoOffline = userId && organizationId ? { userId, organizationId } : null;
}

const CHAVE_FILA = 'cad-visita-fila-offline-v1';
const EVENTO_FILA = 'cad-fila-alterada';
let sincronizando = false;

function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `op-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
}

function agora(): string {
  return new Date().toISOString();
}

export function estaOnline(): boolean {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine;
}

export function falhaDeRede(erro: unknown): boolean {
  if (!erro) return false;
  const mensagens = [
    erro instanceof Error ? erro.message : '',
    typeof erro === 'object' && 'message' in (erro as object) ? String((erro as { message?: unknown  | undefined}).message ?? '') : '',
    String(erro),
  ]
    .join(' ')
    .toLowerCase();
  return [
    'failed to fetch',
    'networkerror',
    'network error',
    'network request failed',
    'err_network',
    'fetch failed',
    'load failed',
    'timeout',
    'offline',
  ].some((t) => mensagens.includes(t));
}

export function lerFila(): Operacao[] {
  try {
    const bruto = localStorage.getItem(CHAVE_FILA);
    const lista = bruto ? (JSON.parse(bruto) as Operacao[]) : [];
    return Array.isArray(lista) ? lista : [];
  } catch {
    return [];
  }
}

function gravarFila(fila: Operacao[]): void {
  try {
    localStorage.setItem(CHAVE_FILA, JSON.stringify(fila));
  } catch {
    // armazenamento cheio/indisponível
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENTO_FILA));
}

export function enfileirar(tipo: TipoOperacao, payload: unknown): Operacao {
  const fila = lerFila();
  const contexto = contextoOffline;
  if (!contexto) throw new Error('Não foi possível vincular a operação offline a uma organização autenticada. Reconecte e entre novamente.');
  const op: Operacao = {
    id: uid(), tipo, payload, criadaEm: agora(),
    userId: contexto.userId, organizationId: contexto.organizationId,
  };
  fila.push(op);
  gravarFila(fila);
  return op;
}

export function tamanhoFila(): number {
  if (!contextoOffline) return 0;
  return lerFila().filter(
    (op) => op.userId === contextoOffline?.userId && op.organizationId === contextoOffline?.organizationId,
  ).length;
}

export function limparFila(): void {
  if (!contextoOffline) return;
  const contexto = contextoOffline;
  gravarFila(lerFila().filter(
    (op) => op.userId !== contexto.userId || op.organizationId !== contexto.organizationId,
  ));
}

/** Conta todas as operações locais, inclusive as vinculadas a sessões anteriores. */
export function contarPendenciasLocais(): number {
  return lerFila().length;
}

/** Descarta a fila local somente após confirmação explícita do usuário. */
export function descartarFilaLocal(): void {
  gravarFila([]);
  contextoOffline = null;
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

export function agendamentoPendente(dados: { case_id: string; scheduled_date: string; scheduled_time?: string | undefined; assigned_to?: string | undefined; notes?: string  | undefined}): Appointment {
  return {
    id: `pendente-${uid()}`,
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
): Promise<T> {
  if (modoDemo) return executar();
  if (estaOnline()) {
    try {
      return await executar();
    } catch (erro) {
      if (!falhaDeRede(erro)) throw erro;
    }
  }
  enfileirar(tipo, payload);
  return fallback();
}

async function executarOperacao(op: Operacao): Promise<void> {
  switch (op.tipo) {
    case 'createCase':
      await api.createCase(op.payload as CaseFormValues);
      break;
    case 'updateCase': {
      const p = op.payload as { id: string; values: CaseFormValues };
      await api.updateCase(p.id, p.values);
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
    case 'createCitizen':
      await api.createCitizen(op.payload as CitizenFormValues);
      break;
    case 'updateCitizen': {
      const p = op.payload as { id: string; values: CitizenFormValues };
      await api.updateCitizen(p.id, p.values);
      break;
    }
    case 'createAppointment':
      await api.createAppointment(op.payload as Parameters<typeof api.createAppointment>[0]);
      break;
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
      const p = op.payload as { visitId: string; result: string; notes: string | null; capture?: Parameters<typeof api.registerVisitResult>[3] };
      await api.registerVisitResult(p.visitId, p.result, p.notes, p.capture);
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

export async function sincronizarFila(): Promise<{ ok: number; erros: number }> {
  if (modoDemo || !estaOnline() || sincronizando || !contextoOffline) {
    return { ok: 0, erros: 0 };
  }
  sincronizando = true;
  const fila = lerFila();
  const contexto = contextoOffline;
  const executaveis = fila.filter(
    (op) => op.userId === contexto.userId && op.organizationId === contexto.organizationId,
  );
  const concluidas = new Set<string>();
  let ok = 0;

  try {
    for (const op of executaveis) {
      try {
        await executarOperacao(op);
        concluidas.add(op.id);
        ok += 1;
      } catch {
        // Erro de rede ou de negócio: mantém esta e as próximas operações para revisão.
        break;
      }
    }
  } finally {
    // Preserva operações de outros usuários/organizações e filas legadas sem vínculo.
    gravarFila(fila.filter((op) => !concluidas.has(op.id)));
    sincronizando = false;
  }

  const erros = lerFila().filter(
    (op) => op.userId === contexto.userId && op.organizationId === contexto.organizationId,
  ).length;
  return { ok, erros };
}

/* ------------------------------------------------------------------ hook ---- */

export function useOfflineStatus() {
  const [online, setOnline] = useState(estaOnline());
  const [pendentes, setPendentes] = useState(tamanhoFila());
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
