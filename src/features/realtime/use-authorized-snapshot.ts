'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { SnapshotController, type SyncMetric } from './controller';
import { kitchenHintTransport, ownerHintTransport } from './owner-transport';
import type { ConnectionMode, ConnectionViewState, DeliveryBlockReason } from './types';

export interface AuthorizedSnapshotOptions<T> {
  scope: string;
  audience: 'owner' | 'guest' | 'kitchen';
  enabled?: boolean;
  fetchSnapshot: (signal: AbortSignal) => Promise<T>;
  onSnapshot: (snapshot: T) => void;
  onError?: (error: unknown) => void;
  pollMs?: number;
  safetyMs?: number;
  onConnectionModeChange?: (mode: ConnectionMode) => void;
  onMetric?: (metric: SyncMetric, elapsedMs?: number) => void;
  maxFailures?: number;
  stopStatuses?: number[];
  shouldPoll?: (snapshot: T) => boolean;
  onResume?: () => void;
}
export function useAuthorizedSnapshot<T>(options: AuthorizedSnapshotOptions<T>) {
  const callbacks = useRef(options);
  useEffect(() => { callbacks.current = options; });
  const controller = useRef<SnapshotController<T> | null>(null);
  const [state, setState] = useState<ConnectionViewState>({ mode: 'connecting', lastSyncedAt: null, hasLoadedSnapshot: false, isStale: false, retryAvailable: true });
  const { scope, audience, enabled = true, pollMs, safetyMs } = options;
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    let previousMode: ConnectionMode = 'connecting';
    const sync = new SnapshotController<T>({
      fetchSnapshot: signal => callbacks.current.fetchSnapshot(AbortSignal.any([signal, AbortSignal.timeout(15000)])),
      applySnapshot: snapshot => callbacks.current.onSnapshot(snapshot),
      onError: error => callbacks.current.onError?.(error),
      onState: value => {
        if (!active) return;
        if (previousMode !== value.mode) callbacks.current.onConnectionModeChange?.(value.mode);
        previousMode = value.mode;
        setState(value);
      },
      onMetric: (metric, elapsed) => callbacks.current.onMetric?.(metric, elapsed),
      maxFailures: callbacks.current.maxFailures,
      stopStatuses: callbacks.current.stopStatuses,
      shouldPoll: value => callbacks.current.shouldPoll?.(value) ?? true,
      onResume: () => callbacks.current.onResume?.(),
      transport: audience === 'owner' ? ownerHintTransport : audience === 'kitchen' ? kitchenHintTransport : undefined,
      pollMs, safetyMs,
    });
    controller.current = sync;
    const environment = () => sync.environment(navigator.onLine, document.visibilityState === 'visible', true);
    // Defer first fetch: StrictMode setup/cleanup/setup leaves just one request.
    const start = setTimeout(() => sync.start(navigator.onLine, document.visibilityState === 'visible'), 0);
    window.addEventListener('online', environment); window.addEventListener('offline', environment);
    document.addEventListener('visibilitychange', environment);
    return () => {
      active = false; clearTimeout(start); sync.stop(); controller.current = null;
      window.removeEventListener('online', environment); window.removeEventListener('offline', environment);
      document.removeEventListener('visibilitychange', environment);
    };
  }, [scope, audience, enabled, pollMs, safetyMs]);
  const retry = useCallback(() => controller.current?.retry() ?? Promise.resolve(), []);
  const blockedReason: DeliveryBlockReason = audience === 'guest' ? 'GUEST_RT_BLOCKED' : null;
  return { state, retry, lastSyncedAt: state.lastSyncedAt, isStale: state.isStale, blockedReason };
}
