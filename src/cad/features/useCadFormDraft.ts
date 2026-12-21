import { useCallback, useEffect, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import {
  deleteCadFormDraft,
  loadCadFormDraft,
  saveCadFormDraft,
} from '@/lib/cad-form-drafts.functions';
import {
  parseCadFormDraftPayload,
  type CadFormDraftType,
} from '@/cad/lib/form-drafts';

const DEBOUNCE_MS = 2_000;
const MAX_WAIT_MS = 15_000;

type DraftStatus = 'loading' | 'idle' | 'pending' | 'saving' | 'saved' | 'error' | 'conflict';

type Options<TPayload> = {
  enabled: boolean;
  formType: CadFormDraftType;
  draftKey: string;
  payload: TPayload;
  hasContent: (payload: TPayload) => boolean;
  onRestore: (payload: TPayload) => Promise<TPayload | void> | TPayload | void;
};

export function useCadFormDraft<TPayload>({
  enabled,
  formType,
  draftKey,
  payload,
  hasContent,
  onRestore,
}: Options<TPayload>) {
  const loadDraft = useServerFn(loadCadFormDraft);
  const saveDraft = useServerFn(saveCadFormDraft);
  const removeDraft = useServerFn(deleteCadFormDraft);

  const optionsRef = useRef<Options<TPayload>>({
    enabled, formType, draftKey, payload, hasContent, onRestore,
  });
  optionsRef.current = { enabled, formType, draftKey, payload, hasContent, onRestore };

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
  const loadGenerationRef = useRef(0);
  const loadFailedRef = useRef(false);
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

  flushRef.current = async () => {
    const currentOptions = optionsRef.current;
    if (
      !currentOptions.enabled
      || suppressedRef.current
      || statusRef.current === 'conflict'
      || !currentOptions.hasContent(latestPayloadRef.current)
    ) return;

    const snapshot = JSON.stringify(latestPayloadRef.current);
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
      let succeeded = false;
      try {
        const result = await saveDraft({
          data: {
            formType: currentOptions.formType,
            draftKey: currentOptions.draftKey,
            payload: latestPayloadRef.current,
            expectedRevision: revisionRef.current,
          },
        });
        revisionRef.current = result.revision;
        setRevision(result.revision);
        savedSnapshotRef.current = snapshot;
        setLastSavedAt(result.updatedAt);
        updateStatus('saved');
        succeeded = true;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        updateStatus(message.includes('RASCUNHO_CONFLICT') ? 'conflict' : 'error');
      } finally {
        inFlightRef.current = null;
        if (
          succeeded
          && !suppressedRef.current
          && JSON.stringify(latestPayloadRef.current) !== savedSnapshotRef.current
          && currentOptions.hasContent(latestPayloadRef.current)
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
      const draft = await loadDraft({
        data: { formType: currentOptions.formType, draftKey: currentOptions.draftKey },
      });
      if (generation !== loadGenerationRef.current) return;

      if (!draft) {
        updateStatus('idle');
        return;
      }

      const parsed = parseCadFormDraftPayload(currentOptions.formType, draft.payload) as TPayload | null;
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

      revisionRef.current = draft.revision;
      setRevision(draft.revision);
      savedSnapshotRef.current = JSON.stringify(canonicalPayload ?? parsed);
      setLastSavedAt(draft.updatedAt);
      setRestored(true);
      updateStatus('saved');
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
  }, [enabled, formType, draftKey, loadDraft, updateStatus]);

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

    if (!revisionRef.current) {
      if (loadFailedRef.current) return false;
      savedSnapshotRef.current = null;
      setLastSavedAt(null);
      setRestored(false);
      updateStatus('idle');
      return true;
    }

    const currentOptions = optionsRef.current;
    const result = await removeDraft({
      data: {
        formType: currentOptions.formType,
        draftKey: currentOptions.draftKey,
        expectedRevision: revisionRef.current,
      },
    });

    revisionRef.current = null;
    setRevision(null);
    savedSnapshotRef.current = null;
    setLastSavedAt(null);
    setRestored(false);
    updateStatus(result.deleted ? 'idle' : 'conflict');
    return result.deleted;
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
    const flushWhenOnline = () => scheduleRef.current();
    window.addEventListener('online', flushWhenOnline);
    window.addEventListener('pagehide', flushBeforeLeaving);
    window.addEventListener('beforeunload', warnBeforeUnload);
    document.addEventListener('visibilitychange', flushBeforeLeaving);

    return () => {
      window.removeEventListener('online', flushWhenOnline);
      window.removeEventListener('pagehide', flushBeforeLeaving);
      window.removeEventListener('beforeunload', warnBeforeUnload);
      document.removeEventListener('visibilitychange', flushBeforeLeaving);
      if (optionsRef.current.enabled && !suppressedRef.current) void flushRef.current();
    };
  }, [flushBeforeLeaving, warnBeforeUnload]);

  return { ready, status, restored, lastSavedAt, revision, flush, retry, clear, suspend, resume };
}
