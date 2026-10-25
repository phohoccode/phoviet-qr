'use client';

/**
 * VOICE CONTROL FACADE & PRESENTATION TYPES (VOICE — I02 — GEMINI)
 * 
 * Chuẩn hóa kiểu dữ liệu cho giao diện điều khiển giọng nói tiếng Việt:
 * - 6 trạng thái State Machine: 'off' | 'enabling' | 'on' | 'blocked' | 'unsupported' | 'error'
 * - Đối tượng sử dụng: 'owner' (Chủ quán) | 'guest' (Khách hàng)
 * - Tùy chọn sự kiện nhận thông báo (Policy Presets): 'all_eligible' | 'orders_only' | 'off'
 * - Negative constraints: Tuyệt đối không chứa PIN, pickup code, token, STK ngân hàng.
 */

export type VoiceControlStatus =
  | 'off'
  | 'enabling'
  | 'on'
  | 'blocked'
  | 'unsupported'
  | 'error';

export type VoiceAudience = 'owner' | 'guest';

export type VoicePolicyPreset = 'all_eligible' | 'orders_only' | 'off';

export interface VoiceControlFacade {
  status: VoiceControlStatus;
  errorMessage?: string | null;
  policyPreset?: VoicePolicyPreset;
  isSupported: boolean;
  enableFromGesture: () => Promise<void> | void;
  disable: () => void;
  testFromGesture?: (customText?: string) => Promise<void> | void;
  setPolicyPreset?: (preset: VoicePolicyPreset) => void;
}

export interface VoiceControlPillProps {
  facade?: VoiceControlFacade;
  status?: VoiceControlStatus;
  onToggle?: () => void;
  onEnable?: () => void;
  onDisable?: () => void;
  size?: 'sm' | 'md';
  compactOnMobile?: boolean;
  audience?: VoiceAudience;
  className?: string;
  ariaLabel?: string;
}

export interface VoiceNotificationSettingsCardProps {
  facade?: VoiceControlFacade;
  className?: string;
}

