"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import type { RealtimeHint } from "@/features/realtime/types";
import { BrowserSpeech } from "./speech";
import { acquireVoiceLeadership } from "./leader";
import { VoiceScheduler } from "./scheduler";
import { selectVoiceEvent, type AuthorizedVoiceSnapshot } from "./selector";
import type { VoiceControls, VoiceEvent, VoiceUiState } from "./types";

export type GuestVoiceScope =
  | { audience: "guest_takeaway"; orderId: string }
  | { audience: "guest_dinein"; sessionId: string; qrCode: string };

interface GuestRuntimeState {
  state: VoiceUiState;
  supportedVietnameseVoice: boolean | null;
  lastErrorCode?: string;
}

const initial: GuestRuntimeState = {
  state: "off",
  supportedVietnameseVoice: null,
};
const TEST_TEXT = "Hệ thống âm thanh Phở Việt đã sẵn sàng.";
const POLL_MS = 12000;

function scopeKey(scope?: GuestVoiceScope): string {
  if (!scope) return "";
  return scope.audience === "guest_takeaway"
    ? `${scope.audience}:${scope.orderId}`
    : `${scope.audience}:${scope.sessionId}:${scope.qrCode}`;
}

function query(scope: GuestVoiceScope): string {
  const params = new URLSearchParams({ audience: scope.audience });
  if (scope.audience === "guest_takeaway") params.set("orderId", scope.orderId);
  else {
    params.set("sessionId", scope.sessionId);
    params.set("qrCode", scope.qrCode);
  }
  return params.toString();
}

interface GuestFeed {
  transport: "AUTHORIZED_EVENT_FEED";
  enabled: boolean;
  principalId: string;
  snapshot: AuthorizedVoiceSnapshot;
  cursor: string;
  events: RealtimeHint[];
}

class GuestVoiceRuntime {
  private value = initial;
  private listeners = new Set<() => void>();
  private speech = new BrowserSpeech();
  private scheduler?: VoiceScheduler;
  private release?: () => void;
  private scope?: GuestVoiceScope;
  private cursor = "";
  private baseline = true;
  private armed = false;
  private starting = false;
  private generation = 0;
  private timer?: ReturnType<typeof setInterval>;

  getSnapshot = () => this.value;
  getServerSnapshot = () => initial;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  private update(patch: Partial<GuestRuntimeState>) {
    this.value = { ...this.value, ...patch };
    for (const listener of this.listeners) listener();
  }
  private clear() {
    this.generation++;
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
    this.scheduler?.dispose();
    this.scheduler = undefined;
    this.speech.cancel();
    this.release?.();
    this.release = undefined;
    this.cursor = "";
    this.baseline = true;
  }
  setScope(scope?: GuestVoiceScope) {
    if (scopeKey(scope) === scopeKey(this.scope)) return;
    this.scope = scope;
    this.armed = false;
    this.clear();
    this.update({ state: "off", lastErrorCode: undefined, supportedVietnameseVoice: null });
  }
  attach(scope?: GuestVoiceScope) {
    this.setScope(scope);
    return () => {
      this.armed = false;
      this.clear();
      this.update({ state: "off", lastErrorCode: undefined });
    };
  }
  disable = () => {
    this.armed = false;
    this.clear();
    this.update({ state: "off", lastErrorCode: undefined });
  };
  private fail(error: unknown) {
    const code = error instanceof Error && /^VOICE_[A-Z_]+$/.test(error.message)
      ? error.message
      : "VOICE_FAILED";
    this.armed = false;
    this.clear();
    this.update({
      state: code === "VOICE_NO_VIETNAMESE" || code === "VOICE_UNSUPPORTED" ? "unsupported" : "blocked",
      lastErrorCode: code,
    });
  }
  private async preview() {
    if (!navigator.userActivation?.isActive) throw new Error("VOICE_GESTURE_REQUIRED");
    if (!this.scope) throw new Error("VOICE_DELIVERY_DISABLED");
    const gen = this.generation;
    this.update({ state: "enabling", lastErrorCode: undefined });
    if (!this.speech.supported) throw new Error("VOICE_UNSUPPORTED");
    const supported = await this.speech.loadVoice();
    if (gen !== this.generation) throw new Error("VOICE_CANCELLED");
    this.update({ supportedVietnameseVoice: supported });
    if (!supported) throw new Error("VOICE_NO_VIETNAMESE");
    if (!this.release) {
      const leadership = await acquireVoiceLeadership(scopeKey(this.scope), () => this.fail(new Error("VOICE_LEADER_LOST")));
      if (leadership) this.release = leadership;
    }
    if (!this.release) throw new Error("VOICE_OTHER_TAB");
    await this.speech.speak(TEST_TEXT);
  }
  enable = async () => {
    if (this.starting || !this.scope) return;
    this.starting = true;
    try {
      await this.preview();
      this.armed = true;
      const feed = await this.poll();
      if (!feed.enabled) throw new Error("VOICE_DELIVERY_DISABLED");
      this.scheduler = this.makeScheduler();
      this.update({ state: "on", lastErrorCode: undefined });
      this.timer = setInterval(() => void this.poll().catch(error => this.fail(error)), POLL_MS);
    } catch (error) {
      this.fail(error);
    } finally {
      this.starting = false;
    }
  };
  test = async () => {
    if (this.starting) return;
    this.starting = true;
    const wasArmed = this.armed;
    try {
      await this.preview();
      if (!wasArmed) {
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
  private makeScheduler() {
    return new VoiceScheduler({
      speech: {
        speak: async (text: string, event: VoiceEvent) => {
          if (!this.armed || !this.release || !this.scope) throw new Error("VOICE_UNAUTHORIZED");
          await this.speech.speak(text);
          void event;
        },
        cancel: () => this.speech.cancel(),
      },
    });
  }
  private async poll(): Promise<GuestFeed> {
    const scope = this.scope;
    if (!scope || !this.armed) throw new Error("VOICE_DELIVERY_DISABLED");
    const gen = this.generation;
    const response = await fetch(`/api/public/voice/events?${query(scope)}`, {
      cache: "no-store",
      headers: this.cursor ? { "x-voice-cursor": this.cursor } : undefined,
    });
    if (!response.ok) throw new Error(response.status === 401 || response.status === 403 || response.status === 410 ? "VOICE_UNAUTHORIZED" : "VOICE_FEED_FAILED");
    const body = (await response.json()) as { data?: GuestFeed | null; error?: { code?: string } | null };
    if (!body.data || body.data.transport !== "AUTHORIZED_EVENT_FEED") throw new Error(body.error?.code === "FORBIDDEN" ? "VOICE_UNAUTHORIZED" : "VOICE_FEED_FAILED");
    if (gen !== this.generation || !this.armed) return body.data;
    if (!body.data.enabled) throw new Error("VOICE_DELIVERY_DISABLED");
    this.cursor = body.data.cursor;
    if (this.baseline) {
      this.baseline = false;
      return body.data;
    }
    for (const hint of body.data.events) {
      const event = selectVoiceEvent(hint, body.data.snapshot);
      if (event) this.scheduler?.enqueue(event);
    }
    return body.data;
  }
}

const runtimes = new Map<string, GuestVoiceRuntime>();
function runtimeFor(scope?: GuestVoiceScope) {
  const key = scopeKey(scope) || "none";
  let runtime = runtimes.get(key);
  if (!runtime) {
    runtime = new GuestVoiceRuntime();
    runtimes.set(key, runtime);
  }
  return runtime;
}

export function useGuestVoiceControls(scope?: GuestVoiceScope): VoiceControls {
  const key = scopeKey(scope);
  // `key` is the complete scope identity; the object itself is recreated by callers.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const runtime = useMemo(() => runtimeFor(scope), [key]);
  const value = useSyncExternalStore(runtime.subscribe, runtime.getSnapshot, runtime.getServerSnapshot);
  // `key` is the complete scope identity; the object itself is recreated by callers.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => runtime.attach(scope), [runtime, key]);
  return {
    state: value.state,
    enabled: value.state === "on",
    supportedVietnameseVoice: value.supportedVietnameseVoice,
    lastErrorCode: value.lastErrorCode,
    enableFromGesture: runtime.enable,
    disable: runtime.disable,
    testFromGesture: runtime.test,
  };
}

