/**
 * Web Push P01 Types & Contracts for Owner Dashboard
 * Phở Việt QR Ordering — Gemini UI-UX Layer
 * Consumes Codex contract P01-v1 from src/types/contracts/push.ts
 */

import type { PushDeviceState, PushPreferences } from "@/types/contracts/push";

export type { PushDeviceState, PushPreferences };

export type WebPushStatus =
  | 'checking'
  | 'unsupported'
  | 'ios_not_standalone'
  | 'default'
  | 'subscribing'
  | 'active'
  | 'denied'
  | 'error';

export interface WebPushDeviceInfo {
  isIos: boolean;
  isStandalone: boolean;
  isSupported: boolean;
  isSecureContext: boolean;
  permission: NotificationPermission | 'unsupported';
  browserLabel?: string;
}

export interface WebPushConfig {
  configured: boolean;
  enabled?: boolean;
  vapidPublicKey?: string;
  keyId?: string;
  isBlockedNotice?: string;
}

export interface WebPushSubscriptionResult {
  success: boolean;
  deviceState?: PushDeviceState;
  message?: string;
}

export interface WebPushUnsubscribeResult {
  success: boolean;
  removed?: boolean;
  message?: string;
}

export interface WebPushTestResult {
  success: boolean;
  eventId?: string;
  message: string;
}

export interface OwnerWebPushAdapter {
  getConfig: (signal?: AbortSignal) => Promise<WebPushConfig>;
  getDeviceState: (signal?: AbortSignal) => Promise<PushDeviceState | null>;
  subscribe: (
    subscription: PushSubscriptionJSON,
    signal?: AbortSignal
  ) => Promise<WebPushSubscriptionResult>;
  unsubscribe: (endpoint?: string, signal?: AbortSignal) => Promise<WebPushUnsubscribeResult>;
  sendTestNotification: (
    requestId?: string,
    signal?: AbortSignal
  ) => Promise<WebPushTestResult>;
  updatePreferences?: (
    preferences: Partial<PushPreferences>,
    signal?: AbortSignal
  ) => Promise<WebPushSubscriptionResult>;
}
