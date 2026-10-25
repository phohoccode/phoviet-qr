"use client";
import { useEffect, useSyncExternalStore } from "react";
import { ownerVoiceRuntime, type VoicePolicy } from "./runtime";
import type { VoiceControls } from "./types";

export function useOwnerVoiceControls(active = true): VoiceControls & { policy: VoicePolicy; setPolicy(policy: VoicePolicy): void } {
  const value = useSyncExternalStore(
    ownerVoiceRuntime.subscribe,
    ownerVoiceRuntime.getSnapshot,
    ownerVoiceRuntime.getServerSnapshot,
  );
  useEffect(() => (active ? ownerVoiceRuntime.attach() : undefined), [active]);
  return {
    state: value.state,
    enabled: value.state === "on",
    supportedVietnameseVoice: value.supportedVietnameseVoice,
    lastErrorCode: value.lastErrorCode,
    enableFromGesture: ownerVoiceRuntime.enable,
    disable: ownerVoiceRuntime.disable,
    testFromGesture: ownerVoiceRuntime.test,
    policy: value.policy,
    setPolicy: ownerVoiceRuntime.setPolicy,
  };
}
