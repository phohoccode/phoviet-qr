import type { CreateOrderV1Input } from '../../../../docs/contracts/types';

const PENDING_ORDER_STORAGE_PREFIX = 'pv_pending_order_';

export interface PersistedPendingIntent {
  qrCode: string;
  clientRequestId: string;
  menuRevision: string;
  items: Array<{
    menuItemId: string;
    quantity: number;
    optionIds: string[];
    note: null; // Explicit privacy-safe: tuyệt đối không lưu ghi chú người dùng vào storage
  }>;
  timestamp: number;
}

export function savePendingIntentToStorage(payload: CreateOrderV1Input): void {
  if (typeof window === 'undefined' || !payload.qrCode) return;
  try {
    const safeIntent: PersistedPendingIntent = {
      qrCode: payload.qrCode,
      clientRequestId: payload.clientRequestId,
      menuRevision: payload.menuRevision,
      items: payload.items.map((it) => ({
        menuItemId: it.menuItemId,
        quantity: it.quantity,
        optionIds: [...it.optionIds],
        note: null,
      })),
      timestamp: Date.now(),
    };
    window.sessionStorage.setItem(
      `${PENDING_ORDER_STORAGE_PREFIX}${payload.qrCode}`,
      JSON.stringify(safeIntent)
    );
  } catch {
    // Ignore storage quota / private browsing errors
  }
}

export function clearPendingIntentFromStorage(qrCode?: string): void {
  if (typeof window === 'undefined' || !qrCode) return;
  try {
    window.sessionStorage.removeItem(`${PENDING_ORDER_STORAGE_PREFIX}${qrCode}`);
  } catch {
    // Ignore errors
  }
}

export function loadPendingIntentFromStorage(qrCode?: string): PersistedPendingIntent | null {
  if (typeof window === 'undefined' || !qrCode) return null;
  try {
    const raw = window.sessionStorage.getItem(`${PENDING_ORDER_STORAGE_PREFIX}${qrCode}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedPendingIntent;
    if (Date.now() - parsed.timestamp > 15 * 60 * 1000) {
      clearPendingIntentFromStorage(qrCode);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
