"use client";

import { useOwnerVoiceControls } from "@/features/voice/use-voice-controls";
import {
  useGuestVoiceControls,
  type GuestVoiceScope,
} from "@/features/voice/guest-runtime";
import type { VoiceAudience, VoiceControlFacade } from "./types";
export { isVietnameseSpeechVoice as isVietnameseVoice } from "@/features/voice/speech";

export interface UseVoiceControlOptions {
  audience?: VoiceAudience;
  storageKey?: string;
  guestScope?: GuestVoiceScope;
}

/** Presentation adapter; all owner consumers share one Codex runtime.
 * Guest polling cannot establish a live event baseline, so opt-in fails closed.
 */
export function useVoiceControlFacade(
  options: UseVoiceControlOptions = {},
): VoiceControlFacade {
  const owner = options.audience === "owner";
  const controls = useOwnerVoiceControls(owner);
  const guestControls = useGuestVoiceControls(
    owner ? undefined : options.guestScope,
  );
  if (owner)
    return {
      status: controls.state,
      errorMessage: controls.lastErrorCode
        ? "Chưa thể bật giọng nói. Các trạng thái vẫn được cập nhật trên màn hình."
        : null,
      policyPreset: controls.policy,
      isSupported: controls.supportedVietnameseVoice !== false,
      enableFromGesture: controls.enableFromGesture,
      disable: controls.disable,
      testFromGesture: controls.testFromGesture,
      setPolicyPreset: controls.setPolicy,
    };
  return {
    status: guestControls.state,
    errorMessage: guestControls.lastErrorCode
      ? "Thông báo giọng nói chưa sẵn sàng cho phiên này. Vui lòng theo dõi trạng thái trên màn hình."
      : null,
    policyPreset: "off",
    isSupported: guestControls.supportedVietnameseVoice !== false,
    enableFromGesture: guestControls.enableFromGesture,
    disable: guestControls.disable,
    testFromGesture: guestControls.testFromGesture,
  };
}
