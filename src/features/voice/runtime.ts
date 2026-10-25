"use client";

import { ownerHintTransport } from "@/features/realtime/owner-transport";
import type { RealtimeHint } from "@/features/realtime/types";
import { getOwnerOrders } from "@/features/owner/api-client";
import { isPaymentReviewRequired } from "@/lib/validations/orders";
import { BrowserSpeech } from "./speech";
import { acquireVoiceLeadership } from "./leader";
import { VoiceScheduler } from "./scheduler";
import { selectVoiceEvent, type AuthorizedVoiceSnapshot } from "./selector";
import type { VoiceEvent, VoiceUiState } from "./types";

export type VoicePolicy = "orders_only" | "all_eligible" | "off";
export interface RuntimeState {
  state: VoiceUiState;
  supportedVietnameseVoice: boolean | null;
  lastErrorCode?: string;
  policy: VoicePolicy;
}
const initial: RuntimeState = {
  state: "off",
  supportedVietnameseVoice: null,
  policy: "orders_only",
};
const TEST_TEXT = "Hệ thống âm thanh Phở Việt đã sẵn sàng.";
const monotonic = () => performance.now();

/** Exactly one runtime/scheduler per tab. No credentials, snapshots or speech keys in storage. */
class VoiceRuntime {
  private value = initial;
  private listeners = new Set<() => void>();
  private consumers = 0;
  private unsubscribe?: () => void;
  private speech = new BrowserSpeech();
  private scheduler?: VoiceScheduler;
  private release?: () => void;
  private generation = 0;
  private requests = new AbortController();
  private baseline = Infinity;
  private live = false;
  private armed = false;
  private starting = false;
  private hints: RealtimeHint[] = [];
  private processing = false;
  private seen = new Set<string>();
  private visibility = () => {
    if (document.visibilityState !== "visible" || !navigator.onLine)
      this.suspend("VOICE_INACTIVE");
  };
  getSnapshot = () => this.value;
  getServerSnapshot = () => initial;
  subscribe = (callback: () => void) => {
    this.listeners.add(callback);
    return () => {
      this.listeners.delete(callback);
    };
  };
  private update(patch: Partial<RuntimeState>) {
    this.value = { ...this.value, ...patch };
    for (const listener of this.listeners) listener();
  }
  attach = () => {
    if (++this.consumers === 1) {
      try {
        const policy = localStorage.getItem("phoviet_voice_owner_policy");
        if (
          policy === "orders_only" ||
          policy === "all_eligible" ||
          policy === "off"
        )
          this.update({ policy });
      } catch {
        /* Preferences are optional. */
      }
      this.unsubscribe = ownerHintTransport.subscribe(
        (hint) => this.receive(hint),
        (status) => {
          this.live = status === "live";
          if (!this.live)
            this.suspend(
              status === "unauthorized"
                ? "VOICE_UNAUTHORIZED"
                : "VOICE_TRANSPORT",
            );
          else if (this.armed) void this.establishBaseline();
        },
      );
      document.addEventListener("visibilitychange", this.visibility);
      window.addEventListener("offline", this.visibility);
    }
    return () => {
      if (--this.consumers === 0) {
        this.disable();
        this.unsubscribe?.();
        this.unsubscribe = undefined;
        document.removeEventListener("visibilitychange", this.visibility);
        window.removeEventListener("offline", this.visibility);
      }
    };
  };
  private clear() {
    this.generation++;
    this.requests.abort();
    this.requests = new AbortController();
    this.baseline = Infinity;
    this.hints = [];
    this.seen.clear();
    this.scheduler?.dispose();
    this.scheduler = undefined;
    this.speech.cancel();
    this.release?.();
    this.release = undefined;
  }
  private suspend(code: string) {
    this.clear();
    if (this.armed) this.update({ state: "blocked", lastErrorCode: code });
  }
  disable = () => {
    this.armed = false;
    this.clear();
    this.update({ state: "off", lastErrorCode: undefined });
    try {
      localStorage.setItem("phoviet_voice_owner_preference", "off");
    } catch {
      /* Optional. */
    }
  };
  setPolicy = (policy: VoicePolicy) => {
    this.update({ policy });
    try {
      localStorage.setItem("phoviet_voice_owner_policy", policy);
    } catch {
      /* Optional. */
    }
    // Remove pending warnings immediately when the user narrows their preference.
    if (policy === "off") this.disable();
    else if (this.armed) {
      this.scheduler?.clear();
      this.baseline = Date.now();
    }
  };
  private fail(error: unknown) {
    const code =
      error instanceof Error && /^VOICE_[A-Z_]+$/.test(error.message)
        ? error.message
        : "VOICE_FAILED";
    this.suspend(code);
    this.update({
      state:
        code === "VOICE_NO_VIETNAMESE" || code === "VOICE_UNSUPPORTED"
          ? "unsupported"
          : "blocked",
      lastErrorCode: code,
    });
  }
  private async preview() {
    if (!navigator.userActivation?.isActive)
      throw new Error("VOICE_GESTURE_REQUIRED");
    const generation = this.generation;
    this.update({ state: "enabling", lastErrorCode: undefined });
    if (!this.speech.supported) throw new Error("VOICE_UNSUPPORTED");
    const supported = await this.speech.loadVoice(this.requests.signal);
    if (generation !== this.generation) throw new Error("VOICE_CANCELLED");
    this.update({ supportedVietnameseVoice: supported });
    if (!supported) throw new Error("VOICE_NO_VIETNAMESE");
    this.release ??=
      (await acquireVoiceLeadership("owner", () =>
        this.suspend("VOICE_LEADER_LOST"),
      )) ?? undefined;
    if (generation !== this.generation) {
      this.release?.();
      this.release = undefined;
      throw new Error("VOICE_CANCELLED");
    }
    if (!this.release) throw new Error("VOICE_OTHER_TAB");
    await this.speech.speak(TEST_TEXT);
  }
  enable = async () => {
    if (this.starting) return;
    this.starting = true;
    try {
      await this.preview();
      this.armed = true;
      try {
        localStorage.setItem("phoviet_voice_owner_preference", "on");
      } catch {
        /* Optional. */
      }
      await this.establishBaseline();
    } catch (error) {
      this.fail(error);
    } finally {
      this.starting = false;
    }
  };
  test = async () => {
    if (this.starting || this.scheduler?.isSpeaking)
      throw new Error("VOICE_BUSY");
    this.starting = true;
    const wasArmed = this.armed;
    try {
      this.scheduler?.clear();
      this.baseline = Infinity;
      await this.preview();
      if (wasArmed) await this.establishBaseline();
      else {
        this.release?.();
        this.release = undefined;
        this.update({ state: "off" });
      }
    } catch (error) {
      this.fail(error);
      throw new Error(this.value.lastErrorCode ?? "VOICE_FAILED");
    } finally {
      this.starting = false;
    }
  };
  private async establishBaseline() {
    const scope = ownerHintTransport.getScope();
    if (
      !this.armed ||
      !this.live ||
      !scope?.voiceEnabled ||
      scope.expiresAt * 1000 <= Date.now()
    ) {
      this.suspend("VOICE_DELIVERY_DISABLED");
      return;
    }
    const gen = this.generation;
    try {
      const snapshot = await getOwnerOrders(
        { limit: 1 },
        AbortSignal.any([this.requests.signal, AbortSignal.timeout(10000)]),
      );
      if (gen !== this.generation || !this.armed) return;
      if (
        snapshot.storeId !== scope.storeId ||
        ownerHintTransport.getScope() !== scope
      )
        throw new Error("VOICE_UNAUTHORIZED");
      this.release ??=
        (await acquireVoiceLeadership(
          scope.principalId + ":" + scope.storeId,
          () => this.suspend("VOICE_LEADER_LOST"),
        )) ?? undefined;
      if (gen !== this.generation) {
        this.release?.();
        this.release = undefined;
        return;
      }
      if (!this.release) throw new Error("VOICE_OTHER_TAB");
      this.scheduler?.dispose();
      this.scheduler = new VoiceScheduler({
        now: monotonic,
        speech: {
          speak: async (_text, event) => {
            const current = ownerHintTransport.getScope();
            if (
              gen !== this.generation ||
              !this.armed ||
              !this.live ||
              !this.release ||
              current !== scope ||
              current.expiresAt * 1000 <= Date.now()
            )
              throw new Error("VOICE_UNAUTHORIZED");
            // Revalidate every member of a delayed batch. Drop the whole sentence if its count is stale.
            const ids = event.orderIds ?? [event.aggregateId];
            const fresh: VoiceEvent[] = [];
            for (const id of ids) {
              const hint: RealtimeHint = {
                eventId: event.eventId,
                aggregateId: id,
                aggregateType: "order",
                type:
                  event.kind === "payment_exception"
                    ? "payment.review_required"
                    : "order.accepted",
                  version:
                    event.orderVersions?.[id] ??
                    (id === event.aggregateId ? event.version : 0),
                occurredAt: event.occurredAt,
              };
              const selected = await this.select(hint, scope);
              if (!selected) throw new Error("VOICE_STALE");
              fresh.push(selected);
            }
            if (
              gen !== this.generation ||
              this.value.policy === "off" ||
              (event.kind === "payment_exception" &&
                this.value.policy !== "all_eligible")
            )
              return;
            const text =
              fresh.length > 1
                ? `Có ${fresh.length} đơn mới trong hàng đợi.`
                : fresh[0].text;
            try {
              await this.speech.speak(text);
            } catch (error) {
              this.fail(error);
              throw error;
            }
          },
          cancel: () => this.speech.cancel(),
        },
      });
      this.baseline = Date.now();
      this.seen.clear();
      this.update({ state: "on", lastErrorCode: undefined });
    } catch (error) {
      if (gen === this.generation) this.fail(error);
    }
  }
  private async select(
    hint: RealtimeHint,
    scope: NonNullable<ReturnType<typeof ownerHintTransport.getScope>>,
  ) {
    const response = await getOwnerOrders(
      { orderId: hint.aggregateId, limit: 1 },
      AbortSignal.any([this.requests.signal, AbortSignal.timeout(10000)]),
    );
    const order = response.detail;
    if (
      !order ||
      response.storeId !== scope.storeId ||
      order.storeId !== scope.storeId
    )
      return null;
    const snapshot: AuthorizedVoiceSnapshot = {
      principalId: scope.principalId,
      storeId: scope.storeId,
      audience: "owner",
      order: {
        id: order.id,
        channel: order.type,
        status: order.status,
        version: order.version,
        ticketNo: order.ticketNo ?? undefined,
        tableLabel: order.table?.label,
        ownerStoreId: order.storeId,
        paymentStatus: order.payment.status,
        paymentIntentStatus: order.payment.intentStatus ?? undefined,
        reconciliationRequired: order.payment.reconciliationRequired,
        paymentReviewRequired:
          isPaymentReviewRequired(order) ||
          order.status === "payment_exception",
      },
    };
    return selectVoiceEvent(hint, snapshot);
  }
  private receive(hint: RealtimeHint) {
    if (
      !this.armed ||
      !this.live ||
      this.value.state !== "on" ||
      this.value.policy === "off" ||
      ![
        "order.accepted",
        "payment.exception",
        "payment.review_required",
      ].includes(hint.type) ||
      (hint.type !== "order.accepted" &&
        this.value.policy !== "all_eligible") ||
      Date.parse(hint.occurredAt) <= this.baseline ||
      Date.now() - Date.parse(hint.occurredAt) > 120000 ||
      Date.parse(hint.occurredAt) > Date.now() + 5000 ||
      this.seen.has(hint.eventId)
    )
      return;
    this.seen.add(hint.eventId);
    if (this.seen.size > 512)
      this.seen.delete(this.seen.values().next().value!);
    if (this.hints.length >= 100) this.hints.shift();
    this.hints.push(hint);
    void this.drain();
  }
  private async drain() {
    if (this.processing) return;
    this.processing = true;
    try {
      while (this.hints.length) {
        const hint = this.hints.shift()!;
        const scope = ownerHintTransport.getScope();
        const gen = this.generation;
        if (!scope || !this.armed) continue;
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            const event = await this.select(hint, scope);
            if (gen !== this.generation) break;
            if (event) {
              event.createdAt = monotonic();
              this.scheduler?.enqueue(event);
              break;
            }
          } catch (error) {
            const status = (error as { status?: number }).status;
            if ([401, 403, 404, 410].includes(status ?? 0)) {
              this.suspend("VOICE_UNAUTHORIZED");
              break;
            }
          }
          if (attempt < 2)
            await new Promise((resolve) =>
              setTimeout(resolve, attempt ? 400 : 150),
            );
          if (gen !== this.generation) break;
        }
      }
    } finally {
      this.processing = false;
    }
  }
}

export const ownerVoiceRuntime = new VoiceRuntime();
