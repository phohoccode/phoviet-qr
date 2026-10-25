import { parseRealtimeHint, type ConnectionViewState, type RealtimeHint } from './types';

export type TransportState = 'connecting' | 'live' | 'reconnecting' | 'fallback' | 'unauthorized';
export interface HintTransport {
  subscribe(onHint: (hint: RealtimeHint) => void, onState: (state: TransportState) => void): () => void;
}
export type SyncMetric = 'snapshot_ok' | 'snapshot_failed' | 'fallback_activated' | 'hint_coalesced' | 'subscribed';
export interface SnapshotControllerOptions<T> {
  fetchSnapshot: (signal: AbortSignal) => Promise<T>;
  applySnapshot: (snapshot: T) => void;
  onError?: (error: unknown) => void;
  onState: (state: ConnectionViewState) => void;
  transport?: HintTransport;
  pollMs?: number;
  safetyMs?: number;
  onMetric?: (metric: SyncMetric, elapsedMs?: number) => void;
  maxFailures?: number;
  stopStatuses?: number[];
  shouldPoll?: (snapshot: T) => boolean;
  onResume?: () => void;
}

/** GET-only invalidation coordinator. No notification, mutation or state-from-hint API.
 * One request and one poll timer per scope, with a trailing refresh when a hint
 * arrives during an in-flight snapshot. Destroy discards every late response.
 */
export class SnapshotController<T> {
  private state: ConnectionViewState = { mode: 'connecting', lastSyncedAt: null, hasLoadedSnapshot: false, isStale: false, retryAvailable: true };
  private stopped = true;
  private unauthorized = false;
  private online = true;
  private visible = true;
  private live = false;
  private joinSequence = 0;
  private dirty = false;
  private failures = 0;
  private suspended = false;
  private poll?: ReturnType<typeof setTimeout>;
  private debounce?: ReturnType<typeof setTimeout>;
  private unsubscribe?: () => void;
  private request?: AbortController;
  private pending?: Promise<void>;
  private seen = new Map<string, number>();
  constructor(private options: SnapshotControllerOptions<T>) {}

  start(online = true, visible = true) {
    this.stopped = false; this.online = online; this.visible = visible;
    if (online) { this.attach(); void this.refresh(); }
    else this.emit({ mode: 'offline', isStale: true });
  }
  stop() {
    this.stopped = true;
    this.request?.abort();
    this.unsubscribe?.(); this.unsubscribe = undefined;
    clearTimeout(this.poll); clearTimeout(this.debounce);
    this.seen.clear();
  }
  private emit(patch: Partial<ConnectionViewState>) {
    this.state = { ...this.state, ...patch };
    if (!this.stopped) this.options.onState(this.state);
  }
  private attach() {
    if (this.stopped || this.unauthorized || !this.online || this.unsubscribe) return;
    if (!this.options.transport) {
      this.emit({ mode: 'fallback' }); this.options.onMetric?.('fallback_activated'); return;
    }
    this.unsubscribe = this.options.transport.subscribe(h => this.hint(h), mode => {
      if (this.stopped || this.unauthorized || !this.online) return;
      this.live = mode === 'live';
      if (mode === 'unauthorized') { this.deny(); return; }
      if (mode === 'live') {
        this.joinSequence++;
        this.emit({ mode: this.state.hasLoadedSnapshot ? 'reconnecting' : 'connecting' });
        this.options.onMetric?.('subscribed');
        // Join -> full snapshot closes the snapshot-before-subscribe gap.
        this.dirty = true; void this.refresh();
      } else {
        this.emit({ mode });
        this.options.onMetric?.('fallback_activated');
        // Polling already starts before the WS handshake; never wait for WS.
        this.schedule(this.options.pollMs ?? 6000);
      }
    });
    if (this.unauthorized) { this.unsubscribe(); this.unsubscribe = undefined; }
  }
  private deny() {
    this.unauthorized = true; this.live = false; this.dirty = false;
    this.request?.abort();
    clearTimeout(this.poll); clearTimeout(this.debounce);
    this.unsubscribe?.(); this.unsubscribe = undefined;
    this.seen.clear();
    this.emit({ mode: 'unauthorized', isStale: true, retryAvailable: false });
  }
  environment(online: boolean, visible: boolean, force = false) {
    if (this.stopped || this.unauthorized) return;
    const resume = online && visible && (!this.online || !this.visible);
    this.online = online; this.visible = visible;
    if (!online) {
      this.live = false; this.request?.abort();
      this.unsubscribe?.(); this.unsubscribe = undefined;
      clearTimeout(this.poll); clearTimeout(this.debounce);
      this.emit({ mode: 'offline', isStale: true });
    } else {
      this.attach();
      if (resume || (force && visible)) {
        this.options.onResume?.(); this.failures = 0; this.suspended = false;
        this.queueRefresh();
      }
    }
  }
  hint(raw: unknown) {
    if (this.stopped || this.unauthorized || !this.online || !this.live) return;
    const hint = parseRealtimeHint(raw);
    if (!hint) return;
    const now = Date.now();
    for (const [key, at] of this.seen) if (now - at > 120000) this.seen.delete(key);
    const semantic = `${hint.aggregateType}:${hint.aggregateId}:${hint.type === 'order.created' ? 'order.accepted' : hint.type}:${hint.version}`;
    if (this.seen.has(hint.eventId) || this.seen.has(semantic)) return;
    this.seen.set(hint.eventId, now); this.seen.set(semantic, now);
    while (this.seen.size > 512) this.seen.delete(this.seen.keys().next().value!);
    // No version watermark: distinct topics with a shared version remain valid.
    if (!this.visible) { this.dirty = true; return; }
    this.options.onMetric?.('hint_coalesced'); this.queueRefresh();
  }
  private queueRefresh() {
    if (this.debounce) return;
    this.debounce = setTimeout(() => {
      this.debounce = undefined; this.dirty = true; void this.refresh();
    }, 200);
  }
  private schedule(ms: number) {
    clearTimeout(this.poll);
    if (this.stopped || this.unauthorized || this.suspended || !this.online) return;
    this.poll = setTimeout(() => {
      this.poll = undefined;
      if (this.visible) void this.refresh();
      else this.schedule(30000);
    }, ms);
  }
  refresh = (): Promise<void> => {
    if (this.stopped || this.unauthorized || !this.online) return Promise.resolve();
    if (this.pending) { this.dirty = true; return this.pending; }
    clearTimeout(this.poll);
    this.dirty = false;
    const controller = new AbortController();
    this.request = controller;
    const started = Date.now();
    const joinSequence = this.joinSequence;
    let waitMs = this.live ? (this.options.safetyMs ?? 30000) : (this.options.pollMs ?? 6000);
    this.pending = (async () => {
      try {
        const snapshot = await this.options.fetchSnapshot(controller.signal);
        if (this.stopped || this.unauthorized || controller.signal.aborted) return;
        this.options.applySnapshot(snapshot);
        this.suspended = this.options.shouldPoll?.(snapshot) === false;
        this.failures = 0;
        // A response started before the join cannot establish its baseline.
        const mode = this.live ? (joinSequence === this.joinSequence ? 'live' : 'reconnecting') : 'fallback';
        this.emit({ mode, lastSyncedAt: new Date().toISOString(), hasLoadedSnapshot: true, isStale: false });
        this.options.onMetric?.('snapshot_ok', Date.now() - started);
      } catch (error) {
        if (this.stopped || controller.signal.aborted) return;
        this.options.onError?.(error);
        const fault = error as { status?: number; retryAfterSeconds?: number };
        this.options.onMetric?.('snapshot_failed');
        if ([401, 403, 410, ...(this.options.stopStatuses ?? [])].includes(fault.status ?? 0)) { this.deny(); return; }
        this.failures++;
        if (this.options.maxFailures && this.failures >= this.options.maxFailures) this.suspended = true;
        waitMs = Math.max((fault.retryAfterSeconds ?? 0) * 1000,
          Math.min(60000, 6000 * 2 ** Math.min(this.failures, 3)));
        this.emit({ mode: 'error', isStale: true });
      } finally {
        this.pending = undefined; this.request = undefined;
        if (!this.stopped && !this.unauthorized) {
          if (this.dirty && this.failures === 0 && this.online) { this.dirty = false; this.queueRefresh(); }
          this.schedule(waitMs);
        }
      }
    })();
    return this.pending;
  };
  /** Explicit GET after user restores authorization; never retries a mutation. */
  retry = (): Promise<void> => {
    this.unauthorized = false; this.suspended = false; this.failures = 0;
    this.options.onResume?.();
    this.attach();
    return this.refresh();
  };
}
