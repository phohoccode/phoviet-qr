import {
  PRIORITY_WEIGHT,
  VOICE_BATCH_WINDOW_MS,
  VOICE_EVENT_TTL_MS,
  VOICE_MAX_PENDING,
  VOICE_NORMAL_MAX_WAIT_MS,
  type VoiceEvent,
} from "./types";

export interface SpeechAdapter {
  speak(text: string, event: VoiceEvent): Promise<void>;
  cancel?(): void;
}
export interface VoiceSchedulerOptions {
  speech: SpeechAdapter;
  now?: () => number;
  maxPending?: number;
  batchWindowMs?: number;
  ttlMs?: number;
}
export interface VoiceSchedulerMetrics {
  enqueued: number;
  spoken: number;
  batched: number;
  dropped: number;
  deduped: number;
  errors: number;
}

/** Single-tab, deterministic scheduler. Speech is injected so Web Speech remains a client-only adapter. */
export class VoiceScheduler {
  private readonly speech: SpeechAdapter;
  private readonly now: () => number;
  private readonly maxPending: number;
  private readonly batchWindow: number;
  private readonly ttl: number;
  private queue: VoiceEvent[] = [];
  private active = false;
  private disposed = false;
  private readyAt = new Map<string, number>();
  private transport = new Map<string, number>();
  private semantic = new Map<string, number>();
  private batchTimer?: ReturnType<typeof setTimeout>;
  readonly metrics: VoiceSchedulerMetrics = {
    enqueued: 0,
    spoken: 0,
    batched: 0,
    dropped: 0,
    deduped: 0,
    errors: 0,
  };
  constructor(options: VoiceSchedulerOptions) {
    this.speech = options.speech;
    this.now = options.now ?? (() => performance.now());
    this.maxPending = Math.max(
      1,
      Math.min(VOICE_MAX_PENDING, options.maxPending ?? VOICE_MAX_PENDING),
    );
    this.batchWindow = options.batchWindowMs ?? VOICE_BATCH_WINDOW_MS;
    this.ttl = options.ttlMs ?? VOICE_EVENT_TTL_MS;
  }
  get pending(): readonly VoiceEvent[] {
    return this.queue;
  }
  get isSpeaking(): boolean {
    return this.active;
  }
  enqueue(event: VoiceEvent): boolean {
    if (this.disposed) return false;
    const at = this.now();
    event = { ...event, createdAt: at };
    for (const [key, time] of this.transport)
      if (at - time > this.ttl) this.transport.delete(key);
    for (const [key, time] of this.semantic)
      if (at - time > this.ttl) this.semantic.delete(key);
    const transportKey = `${event.principalId}:${event.audience}:${event.eventId}`;
    if (
      this.transport.has(transportKey) ||
      this.semantic.has(event.semanticKey)
    ) {
      this.metrics.deduped++;
      return false;
    }
    this.transport.set(transportKey, at);
    this.semantic.set(event.semanticKey, at);
    this.metrics.enqueued++;
    while (this.transport.size > 512)
      this.transport.delete(this.transport.keys().next().value!);
    while (this.semantic.size > 512)
      this.semantic.delete(this.semantic.keys().next().value!);
    if (
      event.kind === "order_accepted" &&
      event.audience === "owner" &&
      event.priority === "normal"
    ) {
      const prior = this.queue.find(
        (q) =>
          (q.kind === "order_accepted" || q.kind === "accepted_batch") &&
          q.audience === event.audience &&
          q.principalId === event.principalId &&
          q.storeId === event.storeId &&
          at - q.createdAt < this.batchWindow,
      );
      if (prior) {
        const ids = new Set([
          ...(prior.orderIds ?? [prior.aggregateId]),
          event.aggregateId,
        ]);
        if (ids.size > 512) {
          this.metrics.dropped++;
          return false;
        }
        prior.orderIds = [...ids];
        prior.orderVersions = {
          ...(prior.orderVersions ?? { [prior.aggregateId]: prior.version }),
          [event.aggregateId]: event.version,
        };
        if (ids.size > 1) {
          prior.kind = "accepted_batch";
          prior.text = `Có ${ids.size} đơn mới trong hàng đợi.`;
        }
        this.metrics.batched++;
        void this.pump();
        return true;
      }
    }
    if (this.queue.length >= this.maxPending) {
      const similarCritical =
        event.priority === "critical" &&
        this.queue.find(
          (q) =>
            q.priority === "critical" &&
            q.kind === event.kind &&
            q.principalId === event.principalId &&
            q.audience === event.audience &&
            q.storeId === event.storeId,
        );
      if (similarCritical) {
        this.metrics.batched++;
        return true;
      }
      let candidate = -1;
      for (let i = this.queue.length - 1; i >= 0; i--)
        if (
          PRIORITY_WEIGHT[this.queue[i].priority] <=
            PRIORITY_WEIGHT[event.priority] &&
          this.queue[i].priority !== "critical"
        ) {
          candidate = i;
          break;
        }
      if (
        candidate < 0 ||
        PRIORITY_WEIGHT[this.queue[candidate].priority] >
          PRIORITY_WEIGHT[event.priority]
      ) {
        this.metrics.dropped++;
        return false;
      }
      const removed = this.queue.splice(candidate, 1)[0];
      this.readyAt.delete(removed.eventId);
      this.metrics.dropped++;
    }
    this.queue.push(event);
    if (
      event.kind === "order_accepted" &&
      event.priority === "normal" &&
      event.audience === "owner"
    )
      this.readyAt.set(event.eventId, at + this.batchWindow);
    this.queue.sort(
      (a, b) =>
        PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority] ||
        a.createdAt - b.createdAt,
    );
    void this.pump();
    return true;
  }
  private async pump() {
    if (this.active || this.disposed) return;
    clearTimeout(this.batchTimer);
    this.batchTimer = undefined;
    while (this.queue.length && !this.disposed) {
      const now = this.now();
      this.queue = this.queue.filter((e) => {
        const fresh =
          now - e.createdAt <= this.ttl &&
          !(
            ["normal", "low"].includes(e.priority) &&
            now - e.createdAt > VOICE_NORMAL_MAX_WAIT_MS
          );
        if (!fresh) {
          this.metrics.dropped++;
          this.readyAt.delete(e.eventId);
        }
        return fresh;
      });
      if (!this.queue.length) break;
      const index = this.queue.findIndex(
        (e) => (this.readyAt.get(e.eventId) ?? 0) <= now,
      );
      if (index < 0) {
        const wait = Math.max(
          1,
          Math.min(
            ...this.queue.map(
              (e) => (this.readyAt.get(e.eventId) ?? now) - now,
            ),
          ),
        );
        this.batchTimer = setTimeout(() => void this.pump(), wait);
        return;
      }
      const next = this.queue.splice(index, 1)[0];
      if (!next) break;
      this.readyAt.delete(next.eventId);
      this.active = true;
      try {
        next.status = "speaking";
        await this.speech.speak(next.text, next);
        next.status = "spoken";
        this.metrics.spoken++;
      } catch (error) {
        if (error instanceof Error && error.message === "VOICE_STALE") {
          next.status = "dropped";
          this.metrics.dropped++;
        } else {
          next.status = "error";
          this.metrics.errors++;
        }
      } finally {
        this.active = false;
      }
    }
  }
  flush(): Promise<void> {
    return this.pump();
  }
  clear(): void {
    clearTimeout(this.batchTimer);
    this.queue = [];
    this.readyAt.clear();
    this.speech.cancel?.();
  }
  dispose(): void {
    this.disposed = true;
    clearTimeout(this.batchTimer);
    this.clear();
  }
}

