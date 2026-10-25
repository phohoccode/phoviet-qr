/**
 * REALTIME CONNECTION CONTRACT TYPES — QR Ordering Minimal MVP
 * Tuân thủ đặc tả giao tiếp trạng thái kết nối & đồng bộ dữ liệu Realtime/Fallback (P6-G01 / REALTIME_I01).
 *
 * Chú ý:
 * - Dữ liệu kết nối từ Codex facade / hooks.
 * - Props chỉ nhận các giá trị an toàn, không chứa tokens/secrets/claims/payloads thô.
 */

import type {
  ConnectionMode,
  ConnectionViewState,
} from '@/features/realtime/types';

export type { ConnectionMode, ConnectionViewState };

export interface ConnectionStatusIndicatorProps {
  mode: ConnectionMode;
  lastSyncedAt?: string | null;
  isStale?: boolean;
  onRetry?: () => void;
  retryAvailable?: boolean;
  size?: 'sm' | 'md';
  showLabel?: boolean;
  responsiveMobileIconOnly?: boolean;
  className?: string;
}

export interface ConnectionNoticeProps {
  state: ConnectionViewState;
  onRetry?: () => void;
  onReauthenticate?: () => void;
  reauthLabel?: string;
  customMessage?: string;
  className?: string;
}

/**
 * Định dạng thời gian đồng bộ thành công gần nhất (HH:mm:ss) theo chuẩn tiếng Việt.
 */
export function formatSyncedTime(isoString?: string | null): string | null {
  if (!isoString) return null;
  try {
    const date = new Date(isoString);
    if (isNaN(date.getTime())) return null;
    return new Intl.DateTimeFormat('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(date);
  } catch {
    return null;
  }
}

/**
 * Định dạng thời gian đầy đủ (HH:mm:ss DD/MM/YYYY) cho tooltip accessibility.
 */
export function formatSyncedFullTime(isoString?: string | null): string | null {
  if (!isoString) return null;
  try {
    const date = new Date(isoString);
    if (isNaN(date.getTime())) return null;
    return new Intl.DateTimeFormat('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(date);
  } catch {
    return null;
  }
}
