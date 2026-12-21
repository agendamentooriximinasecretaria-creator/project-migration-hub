import { useCallback, useEffect, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { useAuth } from '@/cad/features/auth/AuthProvider';
import {
  deleteCadFormDraft,
  loadCadFormDraft,
  saveCadFormDraft,
} from '@/lib/cad-form-drafts.functions';
import {
  parseCadFormDraftPayload,
  type CadFormDraftType,
} from '@/cad/lib/form-drafts';
import {
  deleteCadLocalFormDraft,
  loadCadLocalFormDraft,
  saveCadLocalFormDraft,
} from '@/cad/lib/cad-form-draft-local';

const DEBOUNCE_MS = 2_000;
const MAX_WAIT_MS = 15_000;

type DraftStatus = 'loading' | 'idle' | 'pending' | 'saving' | 'saved' | 'offline-saved' | 'error' | 'conflict';

type Options<TPayload> = {
  enabled: boolean;
  formType: CadFormDraftType;
  draftKey: string;
  payload: TPayload;
  hasContent: (payload: TPayload) => boolean;
  onRestore: (payload: TPayload) => Promise<TPayload | void> | TPayload | void;
};

type Identity = { organizationId: string; userId: string };

function browserIsOnline(): boolean {
  return typeof navigator === 'undefined' || navigator.onLine !== false;
}

function isNetworkFailure(error: unknown): boolean {
  if (!browserIsOnline()) return true;
  const name = error instanceof Error ? error.name.toLowerCase() : '';
  const message = [
    error instanceof Error ? error.message : '',
    typeof error === 'object' && error !== null && 'message' in error
      ? String((error as { message?: unknown }).message ?? '')
      : '',
    String(error ?? ''),
  ].join(' ').toLowerCase();

  return name === 'typeerror' || [
    'failed to fetch',
    'networkerror',
    'network error',
    'network request failed',
    'err_network',
    'fetch failed',
    'load failed',
    'timeout',
    'offline',
  ].some((part) => message.includes(part));
}

export function useCadFormDraft<TPayload>({
  enabled,
  formType,
  draftKey,
  payload,
  hasContent,
  onRestore,
}: Options<TPayload>) {
  const { sessao, perfil } = useAuth();
  const userId = sessao?.user.id ?? null;
  const organizationId = perfil?.organization_id ?? null;
  const identity: Identity | null = userId && organizationId ? { userId, organizationId } : null;

  const loadDraft = useServerFn(loadCadFormDraft);
  const saveDraft = useServerFn(saveCadFormDraft);
  const removeDraft = useServerFn(deleteCadFormDraft);

  const optionsRef = useRef<Options<TPayload>>({
    enabled, formType, draftKey, payload, hasContent, onRestore,
  });
  optionsRef.current = { enabled, formType, draftKey, payload, hasContent, onRestore };

  const identityRef = useRef<Identity | null>(identity);
  identityRef.current = identity;

  const latestPayloadRef = useRef(payload);
  latestPayloadRef.current = payload;

  const hasContentRef = useRef(hasContent);
  hasContentRef.current = hasContent;

  const restoreRef = useRef(onRestore);
  restoreRef.current = onRestore;

  const [ready, setReady] = useState(!enabled);
  const [status, setStatus] = useState<DraftStatus>(enabled ? 'loading' : 'idle');
  const [restored, setRestored] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [revision, setRevision] = useState<string | null>(null);

  const statusRef = useRef<DraftStatus>(enabled ? 'loading' : 'idle');
  const revisionRef = useRef<string | null>(null);
  const savedSnapshotRef = useRef<string | null>(null);
  const suppressedRef = useRef(false);
  const inFlightRef = useRef<Promise<void> | null>(null);
  const debounceTimerRef = useRef<number | null>(null);
  const maxWaitTimerRef = useRef<number | null>(null);
  const flushRef = useRef<() => Promise<void>>(async () => undefined);
  const scheduleRef = useRef<() => void>(() => undefined);
  const loadRef = useRef<() => Promise<void>>(async () => undefined);
  const syncLocalRef = useRef<() => Promise<void>>(async () => undefined);
  const loadGenerationRef = useRef(0);
  const loadFailedRef = useRef(false);

  const updateStatus = useCallback((next: DraftStatus) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  const clearTimers = useCallback(() => {
    if (debounceTimerRef.current !== null) window.clearTimeout(debounceTimerRef.current);
    if (maxWaitTimerRef.current !== null) window.clearTimeout(maxWaitTimerRef.current);
    debounceTimerRef.current = null;
    maxWaitTimerRef.current = null;
  }, []);

  const saveLocal = useCallback(async (
    currentOptions: Options<TPayload>,
    value: TPayload,
    pending: boolean,
  ) => {
    const currentIdentity = identityRef.current;
    if (!currentIdentity) {
      throw new Error('Não foi possível identificar usuário e organização para guardar o rascunho neste dispositivo.');
    }

    const sanitized = parseCadFormDraftPayload(currentOptions.formType, value);
    if (!sanitized) throw new Error('O rascunho não passou pela validação de segurança.');

    const updatedAt = new Date().toISOString();
    await saveCadLocalFormDraft({
      ...currentIdentity,
      formType: currentOptions.formType,
      draftKey: currentOptions.draftKey,
      payload: sanitized,
      updatedAt,
      revision: revisionRef.current,
      pending,
    });
    return { payload: sanitized, updatedAt };
  }, []);

  syncLocalRef.current = async () => {
    if (!browserIsOnline() || suppressedRef.current || !identityRef.current) return;

    const currentOptions = optionsRef.current;
    const currentIdentity = identityRef.current;

    try {
      const local = await loadCadLocalFormDraft(
        currentIdentity.organizationId,
        currentIdentity.userId,
        currentOptions.formType,
        currentOptions.draftKey,
      );
      if (!local?.pending) return;

      const remote = await loadDraft({
        data: { formType: currentOptions.formType, draftKey: currentOptions.draftKey },
      });

      if (
        (remote && local.revision !== remote.revision)
        || (!remote && local.revision !== null)
      ) {
        updateStatus('conflict');
        return;
      }

      const result = await saveDraft({
        data: {
          formType: currentOptions.formType,
          draftKey: currentOptions.draftKey,
          payload: local.payload,
          expectedRevision: remote?.revision ?? null,
        },
      });

      revisionRef.current = result.revision;
      setRevision(result.revision);
      savedSnapshotRef.current = JSON.stringify(local.payload);
      setLastSavedAt(result.updatedAt);
      updateStatus('saved');

      await saveCadLocalFormDraft({
        ...currentIdentity,
        formType: currentOptions.formType,
        draftKey: currentOptions.draftKey,
        payload: local.payload,
        updatedAt: result.updatedAt,
        revision: result.revision,
        pending: false,
      }).catch(() => undefined);

      if (
        !suppressedRef.current
        && currentOptions.hasContent(latestPayloadRef.current)
        && JSON.stringify(latestPayloadRef.current) !== savedSnapshotRef.current
      ) {
        scheduleRef.current();
      }
    } catch (error) {
      if (!isNetworkFailure(error)) {
        const message = error instanceof Error ? error.message : String(error);
        updateStatus(message.includes('RASCUNHO_CONFLICT') ? 'conflict' : 'error');
      }
    }
  };

  flushRef.current = async () => {
    const currentOptions = optionsRef.current;
    if (
      !currentOptions.enabled
      || suppressedRef.current
      || statusRef.current === 'conflict'
      || !currentOptions.hasContent(latestPayloadRef.current)
    ) return;

    const sanitized = parseCadFormDraftPayload(currentOptions.formType, latestPayloadRef.current);
    if (!sanitized) {
      updateStatus('error');
      return;
    }

    const snapshot = JSON.stringify(sanitized);
    if (snapshot === savedSnapshotRef.current) {
      clearTimers();
      return;
    }

    if (inFlightRef.current) {
      await inFlightRef.current;
      const statusAfterFlight = statusRef.current as DraftStatus;
      if (statusAfterFlight === 'error' || statusAfterFlight === 'conflict') return;
      if (JSON.stringify(latestPayloadRef.current) !== savedSnapshotRef.current) {
        return flushRef.current();
      }
      return;
    }

    clearTimers();
    updateStatus('saving');

    const request = (async () => {
      try {
        if (!browserIsOnline()) {
          const local = await saveLocal(currentOptions, sanitized as TPayload, true);
          savedSnapshotRef.current = JSON.stringify(local.payload);
          setLastSavedAt(local.updatedAt);
          updateStatus('offline-saved');
          return;
        }

        const result = await saveDraft({
          data: {
            formType: currentOptions.formType,
            draftKey: currentOptions.draftKey,
            payload: sanitized,
            expectedRevision: revisionRef.current,
          },
        });

        revisionRef.current = result.revision;
        setRevision(result.revision);
        savedSnapshotRef.current = snapshot;
        setLastSavedAt(result.updatedAt);
        updateStatus('saved');

        const currentIdentity = identityRef.current;
        if (currentIdentity) {
          await saveCadLocalFormDraft({
            ...currentIdentity,
            formType: currentOptions.formType,
            draftKey: currentOptions.draftKey,
            payload: sanitized,
            updatedAt: result.updatedAt,
            revision: result.revision,
            pending: false,
          }).catch(() => undefined);
        }
      } catch (error) {
        if (isNetworkFailure(error)) {
          try {
            const local = await saveLocal(currentOptions, sanitized as TPayload, true);
            savedSnapshotRef.current = JSON.stringify(local.payload);
            setLastSavedAt(local.updatedAt);
            updateStatus('offline-saved');
          } catch {
            updateStatus('error');
          }
        } else {
          const message = error instanceof Error ? error.message : String(error);
          updateStatus(message.includes('RASCUNHO_CONFLICT') ? 'conflict' : 'error');
        }
      } finally {
        inFlightRef.current = null;
        if (
          !suppressedRef.current
          && currentOptions.hasContent(latestPayloadRef.current)
          && JSON.stringify(latestPayloadRef.current) !== savedSnapshotRef.current
        ) {
          scheduleRef.current();
        }
      }
    })();

    inFlightRef.current = request;
    await request;
  };

  scheduleRef.current = () => {
    if (!optionsRef.current.enabled || suppressedRef.current || statusRef.current === 'conflict') return;
    if (debounceTimerRef.current !== null) window.clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = window.setTimeout(() => {
      void flushRef.current();
    }, DEBOUNCE_MS);

    if (maxWaitTimerRef.current === null) {
      maxWaitTimerRef.current = window.setTimeout(() => {
        void flushRef.current();
      }, MAX_WAIT_MS);
    }
  };

  const payloadSnapshot = JSON.stringify(payload);

  loadRef.current = async () => {
    const generation = ++loadGenerationRef.current;
    const currentOptions = optionsRef.current;
    const currentIdentity = identityRef.current;

    if (!currentOptions.enabled) {
      setReady(true);
      updateStatus('idle');
      return;
    }

    setReady(false);
    loadFailedRef.current = false;
    setRestored(false);
    revisionRef.current = null;
    setRevision(null);
    savedSnapshotRef.current = null;
    updateStatus('loading');

    try {
      let remote: Awaited<ReturnType<typeof loadDraft>> = null;
      let remoteAvailable = false;

      if (browserIsOnline()) {
        try {
          remote = await loadDraft({
            data: { formType: currentOptions.formType, draftKey: currentOptions.draftKey },
          });
          remoteAvailable = true;
        } catch (error) {
          if (!isNetworkFailure(error)) throw error;
        }
      }

      if (generation !== loadGenerationRef.current) return;

      const local = currentIdentity
        ? await loadCadLocalFormDraft(
          currentIdentity.organizationId,
          currentIdentity.userId,
          currentOptions.formType,
          currentOptions.draftKey,
        )
        : null;

      if (generation !== loadGenerationRef.current) return;

      const localIsNewer = Boolean(local && (
        !remoteAvailable
        || (local.pending && (!remote || local.updatedAt >= remote.updatedAt))
        || (remote && Date.parse(local.updatedAt) > Date.parse(remote.updatedAt))
      ));

      if (localIsNewer && local) {
        if (currentOptions.hasContent(latestPayloadRef.current)) {
          updateStatus('conflict');
          return;
        }

        const parsed = parseCadFormDraftPayload(currentOptions.formType, local.payload) as TPayload | null;
        if (!parsed) {
          if (currentIdentity) {
            await deleteCadLocalFormDraft(
              currentIdentity.organizationId,
              currentIdentity.userId,
              currentOptions.formType,
              currentOptions.draftKey,
            );
          }
          updateStatus('idle');
          return;
        }

        const canonicalPayload = await restoreRef.current(parsed);
        if (generation !== loadGenerationRef.current) return;

        revisionRef.current = local.revision;
        setRevision(local.revision);
        savedSnapshotRef.current = JSON.stringify(canonicalPayload ?? parsed);
        setLastSavedAt(local.updatedAt);
        setRestored(true);

        const pendingConflict = local.pending && (
          (remote && local.revision !== remote.revision)
          || (!remote && local.revision !== null)
        );
        updateStatus(pendingConflict ? 'conflict' : local.pending || !remoteAvailable ? 'offline-saved' : 'saved');

        if (local.pending && remoteAvailable && !pendingConflict) {
          void syncLocalRef.current();
        }
        return;
      }

      if (remote) {
        const parsed = parseCadFormDraftPayload(currentOptions.formType, remote.payload) as TPayload | null;
        if (!parsed) {
          updateStatus('idle');
          return;
        }
        if (currentOptions.hasContent(latestPayloadRef.current)) {
          updateStatus('conflict');
          return;
        }

        const canonicalPayload = await restoreRef.current(parsed);
        if (generation !== loadGenerationRef.current) return;

        revisionRef.current = remote.revision;
        setRevision(remote.revision);
        savedSnapshotRef.current = JSON.stringify(canonicalPayload ?? parsed);
        setLastSavedAt(remote.updatedAt);
        setRestored(true);
        updateStatus('saved');

        if (currentIdentity) {
          void saveCadLocalFormDraft({
            ...currentIdentity,
            formType: currentOptions.formType,
            draftKey: currentOptions.draftKey,
            payload: canonicalPayload ?? parsed,
            updatedAt: remote.updatedAt,
            revision: remote.revision,
            pending: false,
          }).catch(() => undefined);
        }
      } else {
        if (local && currentIdentity) {
          await deleteCadLocalFormDraft(
            currentIdentity.organizationId,
            currentIdentity.userId,
            currentOptions.formType,
            currentOptions.draftKey,
          );
        }
        updateStatus('idle');
      }
    } catch {
      if (generation === loadGenerationRef.current) {
        loadFailedRef.current = true;
        updateStatus('error');
      }
    } finally {
      if (generation === loadGenerationRef.current) setReady(true);
    }
  };

  useEffect(() => {
    if (!enabled) {
      setReady(true);
      updateStatus('idle');
      return;
    }

    void loadRef.current();
    return () => {
      loadGenerationRef.current += 1;
    };
  }, [enabled, formType, draftKey, userId, organizationId, loadDraft, updateStatus]);

  useEffect(() => {
    if (!enabled || !ready || suppressedRef.current || statusRef.current === 'conflict' || !hasContentRef.current(payload)) return;
    if (payloadSnapshot === savedSnapshotRef.current) return;

    setRestored(false);
    updateStatus('pending');
    scheduleRef.current();

    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, [enabled, ready, payloadSnapshot, updateStatus]);

  const flush = useCallback(async () => {
    await flushRef.current();
  }, []);

  const retry = useCallback(() => {
    if (!optionsRef.current.enabled || suppressedRef.current || statusRef.current === 'conflict') return;
    if (loadFailedRef.current && !hasContentRef.current(latestPayloadRef.current)) {
      void loadRef.current();
    } else {
      void flushRef.current();
    }
  }, []);

  const clear = useCallback(async () => {
    suppressedRef.current = true;
    clearTimers();

    if (inFlightRef.current) await inFlightRef.current;

    const currentOptions = optionsRef.current;
    const currentIdentity = identityRef.current;
    let localDeleted = true;
    let serverDeleted = true;

    if (currentIdentity) {
      try {
        await deleteCadLocalFormDraft(
          currentIdentity.organizationId,
          currentIdentity.userId,
          currentOptions.formType,
          currentOptions.draftKey,
        );
      } catch {
        localDeleted = false;
      }
    }

    if (revisionRef.current) {
      try {
        const result = await removeDraft({
          data: {
            formType: currentOptions.formType,
            draftKey: currentOptions.draftKey,
            expectedRevision: revisionRef.current,
          },
        });
        serverDeleted = result.deleted;
      } catch {
        serverDeleted = false;
      }
    }

    revisionRef.current = null;
    setRevision(null);
    savedSnapshotRef.current = null;
    setLastSavedAt(null);
    setRestored(false);
    updateStatus(localDeleted && serverDeleted ? 'idle' : 'error');
    return localDeleted && serverDeleted;
  }, [clearTimers, removeDraft, updateStatus]);

  const suspend = useCallback(() => {
    suppressedRef.current = true;
    clearTimers();
  }, [clearTimers]);

  const resume = useCallback(() => {
    suppressedRef.current = false;
  }, []);

  const flushBeforeLeaving = useCallback(() => {
    if (document.visibilityState === 'hidden') void flushRef.current();
  }, []);

  const warnBeforeUnload = useCallback((event: BeforeUnloadEvent) => {
    const currentOptions = optionsRef.current;
    if (
      currentOptions.enabled
      && currentOptions.hasContent(latestPayloadRef.current)
      && ['pending', 'saving', 'error', 'conflict'].includes(statusRef.current)
    ) {
      event.preventDefault();
      event.returnValue = '';
    }
  }, []);

  useEffect(() => {
    const syncWhenOnline = () => {
      void syncLocalRef.current();
      scheduleRef.current();
    };

    window.addEventListener('online', syncWhenOnline);
    window.addEventListener('focus', syncWhenOnline);
    window.addEventListener('pagehide', flushBeforeLeaving);
    window.addEventListener('beforeunload', warnBeforeUnload);
    document.addEventListener('visibilitychange', flushBeforeLeaving);

    return () => {
      window.removeEventListener('online', syncWhenOnline);
      window.removeEventListener('focus', syncWhenOnline);
      window.removeEventListener('pagehide', flushBeforeLeaving);
      window.removeEventListener('beforeunload', warnBeforeUnload);
      document.removeEventListener('visibilitychange', flushBeforeLeaving);
      if (optionsRef.current.enabled && !suppressedRef.current) void flushRef.current();
    };
  }, [flushBeforeLeaving, warnBeforeUnload]);

  return { ready, status, restored, lastSavedAt, revision, flush, retry, clear, suspend, resume };
}
