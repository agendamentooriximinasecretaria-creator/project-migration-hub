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

/** Define o contexto confiável a partir do perfil carregado no servidor. */
export function definirContextoOffline(userId: string | null, organizationId: string | null): void {
  contextoOffline = userId && organizationId ? { userId, organizationId } : null;
}

const CHAVE_FILA = 'cad-visita-fila-offline-v1';
const CHAVE_CONTAGEM_FILA = `${CHAVE_FILA}:count`;
const EVENTO_FILA = 'cad-fila-alterada';
let sincronizando = false;

function salvarContagemRapida(total: number): void {
  try {
    localStorage.setItem(CHAVE_CONTAGEM_FILA, String(Math.max(0, Math.floor(total))));
  } catch {
    // A contagem é apenas um atalho; a fila original continua sendo a fonte da verdade.
  }
}

function lerContagemRapida(): number | null {
  try {
    const valor = localStorage.getItem(CHAVE_CONTAGEM_FILA);
    if (valor === null || !/^\d+$/.test(valor)) return null;
    const total = Number(valor);
    return Number.isSafeInteger(total) ? total : null;
  } catch {
    return null;
  }
}

/** Conta elementos do array JSON em blocos, cedendo a thread entre blocos grandes. */
async function contarArrayJsonSemBloquear(texto: string): Promise<number> {
  const json = texto.trim();
  if (!json.startsWith('[')) return 0;

  let profundidade = 0;
  let dentroDeString = false;
  let escape = false;
  let temItem = false;
  let separadores = 0;

  for (let indice = 1; indice < json.length; indice += 1) {
    if (indice % 65_536 === 0) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }

    const caractere = json[indice]!;
    if (dentroDeString) {
      if (escape) escape = false;
      else if (caractere === '\\') escape = true;
      else if (caractere === '"') dentroDeString = false;
      continue;
    }

    if (caractere === '"') {
      dentroDeString = true;
      if (profundidade === 0) temItem = true;
    } else if (caractere === '{' || caractere === '[') {
      if (profundidade === 0) temItem = true;
      profundidade += 1;
    } else if (caractere === '}' || caractere === ']') {
      if (caractere === ']' && profundidade === 0) break;
      profundidade = Math.max(0, profundidade - 1);
    } else if (caractere === ',' && profundidade === 0) {
      separadores += 1;
    } else if (!/\s/.test(caractere) && profundidade === 0) {
      temItem = true;
    }
  }

  return temItem ? separadores + 1 : 0;
}

// Uma gravação feita por outra aba invalida apenas o atalho; nunca altera a fila.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (evento) => {
    if (evento.key === CHAVE_FILA) {
      try {
        localStorage.removeItem(CHAVE_CONTAGEM_FILA);
        void contarPendenciasLocaisRapida();
      } catch {
        // A próxima leitura poderá recalcular a contagem.
      }
    }
  });
}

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

type LeituraFila =
  | { ok: true; fila: Operacao[] }
  | { ok: false };

/** Lê a fila distinguindo uma fila vazia de uma falha de armazenamento/leitura. */
function lerFilaPersistida(): LeituraFila {
  try {
    const bruto = localStorage.getItem(CHAVE_FILA);
    const lista = bruto ? (JSON.parse(bruto) as unknown) : [];
    if (!Array.isArray(lista)) return { ok: false };
    salvarContagemRapida(lista.length);
    return { ok: true, fila: lista as Operacao[] };
  } catch {
    return { ok: false };
  }
}

export function lerFila(): Operacao[] {
  const leitura = lerFilaPersistida();
  return leitura.ok ? leitura.fila : [];
}

/** Retorna false quando a fila principal não pôde ser persistida. */
function gravarFila(fila: Operacao[]): boolean {
  try {
    localStorage.setItem(CHAVE_FILA, JSON.stringify(fila));
  } catch {
    return false;
  }

  salvarContagemRapida(fila.length);
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENTO_FILA));
  return true;
}

export function enfileirar(tipo: TipoOperacao, payload: unknown, draftToClear?: DraftCleanup): Operacao {
  const leitura = lerFilaPersistida();
  if (!leitura.ok) {
    const mensagem = 'Não foi possível acessar a fila offline deste dispositivo. A operação não foi registrada; reconecte-se à internet e tente novamente.';
    toast.error(mensagem);
    throw new Error('Falha ao ler a fila offline no dispositivo (armazenamento indisponível ou inválido).');
  }

  const contexto = contextoOffline;
  if (!contexto) throw new Error('Não foi possível vincular a operação offline a uma organização autenticada. Reconecte e entre novamente.');

  const op: Operacao = {
    id: uid(), tipo, payload, criadaEm: agora(),
    userId: contexto.userId, organizationId: contexto.organizationId,
    ...(draftToClear ? { draftToClear } : {}),
  };
  const fila = [...leitura.fila, op];
  if (!gravarFila(fila)) {
    toast.error('Não há espaço no armazenamento do navegador para salvar esta operação offline. Sincronize suas pendências com a internet para liberar espaço.');
    throw new Error('Falha ao persistir operação offline no dispositivo (armazenamento cheio ou indisponível).');
  }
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
  const fila = lerFilaPersistida();
  if (!fila.ok || !gravarFila(fila.fila.filter(
    (op) => op.userId !== contexto.userId || op.organizationId !== contexto.organizationId,
  ))) {
    toast.error('Não foi possível atualizar a fila offline. Nenhuma pendência foi removida.');
  }
}

/** Conta todas as operações locais, inclusive as vinculadas a sessões anteriores. */
export function contarPendenciasLocais(): number {
  return lerFila().length;
}

/**
 * Contagem estritamente não bloqueante para o clique em Sair.
 * Lê somente o pequeno metadado lateral. Quando ele não existe (fila antiga),
 * retorna null em vez de ler/serializar a fila completa durante o logout.
 * A fila original nunca é removida por esta função.
 */
export function contarPendenciasLocaisParaLogout(): number | null {
  return lerContagemRapida();
}

/**
 * Migração da contagem de filas antigas. Executada em segundo plano no boot,
 * nunca aguardada no clique de logout.
 */
let contagemEmAndamento: Promise<number> | null = null;

export function contarPendenciasLocaisRapida(): Promise<number> {
  const contagemSalva = lerContagemRapida();
  if (contagemSalva !== null) return Promise.resolve(contagemSalva);
  if (contagemEmAndamento) return contagemEmAndamento;

  contagemEmAndamento = Promise.resolve().then(async () => {
    let bruto: string | null;
    try {
      bruto = localStorage.getItem(CHAVE_FILA);
    } catch {
      return 0;
    }

    if (!bruto) {
      salvarContagemRapida(0);
      return 0;
    }

    const total = await contarArrayJsonSemBloquear(bruto);
    salvarContagemRapida(total);
    return total;
  }).finally(() => {
    contagemEmAndamento = null;
  });

  return contagemEmAndamento;
}

/** Descarta a fila local somente após confirmação explícita do usuário. */
export function descartarFilaLocal(): void {
  if (!gravarFila([])) {
    toast.error('Não foi possível limpar a fila offline deste dispositivo. As pendências foram mantidas.');
    return;
  }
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
  enfileirar(tipo, payload, draftToClear);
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
  const leituraInicial = lerFilaPersistida();
  if (!leituraInicial.ok) {
    toast.error('Não foi possível acessar a fila offline. As pendências foram mantidas e não foram sincronizadas.');
    return { ok: 0, erros: 1 };
  }

  sincronizando = true;
  const fila = leituraInicial.fila;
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
    // Relê a fila no momento da gravação para não apagar operações adicionadas
    // enquanto as requisições anteriores estavam sendo transmitidas.
    // Preserva operações de outros usuários/organizações e filas legadas sem vínculo.
    const leituraAtualizada = lerFilaPersistida();
    if (!leituraAtualizada.ok) {
      toast.error('A sincronização terminou, mas não foi possível reler a fila local. As pendências foram mantidas; revise-as antes de sincronizar novamente.');
    } else if (!gravarFila(leituraAtualizada.fila.filter((op) => !concluidas.has(op.id)))) {
      toast.error('A sincronização terminou, mas o navegador não conseguiu atualizar a fila local. As operações enviadas continuam registradas; revise as pendências antes de sincronizar novamente.');
    }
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
