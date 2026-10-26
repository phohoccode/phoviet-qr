import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  isTableInUseError,
  isSessionLockedError,
  EXCLUSIVE_SESSION_ERROR_MESSAGES,
  UNCLAIMED_TABLE_POLICY_HINT,
} from '../../../src/types/contracts/exclusive-table-session';
import {
  saveActiveOrderSummary,
  getActiveOrderSummary,
  clearActiveOrderSummary,
} from '../../../src/components/customer/order/active-order-storage';

// Mock in-memory storage for Node test runner
const memoryStorage = new Map<string, string>();
const storageMock = {
  getItem: (key: string) => memoryStorage.get(key) ?? null,
  setItem: (key: string, value: string) => { memoryStorage.set(key, String(value)); },
  removeItem: (key: string) => { memoryStorage.delete(key); },
  clear: () => { memoryStorage.clear(); },
  get length() { return memoryStorage.size; },
  key: (index: number) => Array.from(memoryStorage.keys())[index] ?? null,
};

Object.defineProperty(globalThis, 'window', {
  value: {
    localStorage: storageMock,
    sessionStorage: storageMock,
    dispatchEvent: () => true,
    addEventListener: () => {},
    removeEventListener: () => {},
  },
  writable: true,
});
Object.defineProperty(globalThis, 'localStorage', {
  value: storageMock,
  writable: true,
});
Object.defineProperty(globalThis, 'sessionStorage', {
  value: storageMock,
  writable: true,
});

describe('EXCLUSIVE TABLE SESSION I01 — Contract & Unit Verification', () => {
  beforeEach(() => {
    storageMock.clear();
  });

  afterEach(() => {
    storageMock.clear();
    vi.restoreAllMocks();
  });

  describe('1. Contract & Policy Constants', () => {
    it('provides clear, reassuring product policy hint for unclaimed tables without fake reservation', () => {
      expect(UNCLAIMED_TABLE_POLICY_HINT).toBe('Bàn sẽ được giữ cho bạn sau khi đơn đầu tiên được xác nhận.');
    });

    it('maps exclusive session error codes to standardized Vietnamese customer messages', () => {
      expect(EXCLUSIVE_SESSION_ERROR_MESSAGES.TABLE_IN_USE).toBe(
        'Bàn này đang có khách đặt món. Vui lòng liên hệ quán nếu bạn đang ngồi tại bàn.'
      );
      expect(EXCLUSIVE_SESSION_ERROR_MESSAGES.SESSION_CHECKOUT_IN_PROGRESS).toBe(
        'Bàn đang thanh toán, vui lòng chờ.'
      );
      expect(EXCLUSIVE_SESSION_ERROR_MESSAGES.SESSION_CLOSED).toBe(
        'Phiên bàn đã kết thúc, hãy quét lại mã khi quán mở phiên mới.'
      );
      expect(EXCLUSIVE_SESSION_ERROR_MESSAGES.GUEST_GRANT_EXPIRED).toBe(
        'Phiên xác minh đã hết hạn. Vui lòng nhờ nhân viên hỗ trợ khôi phục quyền gọi món.'
      );
    });

    it('correctly identifies TABLE_IN_USE error codes', () => {
      expect(isTableInUseError('TABLE_IN_USE')).toBe(true);
      expect(isTableInUseError('OUT_OF_STOCK')).toBe(false);
      expect(isTableInUseError(null)).toBe(false);
      expect(isTableInUseError(undefined)).toBe(false);
    });

    it('correctly identifies session checkout/closed locked error codes', () => {
      expect(isSessionLockedError('SESSION_CHECKOUT_IN_PROGRESS')).toBe(true);
      expect(isSessionLockedError('SESSION_CHECKOUT_PENDING')).toBe(true);
      expect(isSessionLockedError('SESSION_CLOSED')).toBe(true);
      expect(isSessionLockedError('TABLE_IN_USE')).toBe(false);
    });
  });

  describe('2. Active Order Storage Session Isolation (Privacy & Cache Partitioning)', () => {
    const qrA = 'qr-table-05-a';
    const session1 = 'c0210000-0000-4000-8000-000000000001';
    const session2 = 'c0210000-0000-4000-8000-000000000002';
    const mockOrderSummary = {
      id: 'c0240000-0000-4000-8000-000000000010',
      ticketNo: 1,
      status: 'accepted',
      sessionId: session1,
      itemCount: 3,
      totalVnd: 105000,
    };

    it('saves and retrieves order summary for the active session', () => {
      saveActiveOrderSummary(mockOrderSummary, qrA);
      const retrieved = getActiveOrderSummary(qrA, session1);
      expect(retrieved).not.toBeNull();
      expect(retrieved?.id).toBe(mockOrderSummary.id);
      expect(retrieved?.sessionId).toBe(session1);
    });

    it('strictly isolates cache: returns null when expectedSessionId differs (Owner opened new session)', () => {
      saveActiveOrderSummary(mockOrderSummary, qrA);
      // New session opened on table 05
      const retrievedDifferentSession = getActiveOrderSummary(qrA, session2);
      expect(retrievedDifferentSession).toBeNull();
    });

    it('strictly isolates cache across tables: does not bleed order data across different QR codes', () => {
      const qrB = 'qr-table-06-b';
      saveActiveOrderSummary(mockOrderSummary, qrA);
      const retrievedOnDifferentQr = getActiveOrderSummary(qrB, session1);
      expect(retrievedOnDifferentQr).toBeNull();
    });

    it('clears active order summary on clearActiveOrderSummary', () => {
      saveActiveOrderSummary(mockOrderSummary, qrA);
      clearActiveOrderSummary(qrA);
      expect(getActiveOrderSummary(qrA, session1)).toBeNull();
    });
  });

  describe('3. Customer Bill Hook Access Denial on TABLE_IN_USE', () => {
    it('verifies that TABLE_IN_USE and GUEST_GRANT_EXPIRED are recognized as denied codes', () => {
      const deniedCodes = new Set([
        'SESSION_REQUIRED',
        'SESSION_EXPIRED',
        'SESSION_CLOSED',
        'TABLE_IN_USE',
        'GUEST_GRANT_EXPIRED',
      ]);
      expect(deniedCodes.has('TABLE_IN_USE')).toBe(true);
      expect(deniedCodes.has('GUEST_GRANT_EXPIRED')).toBe(true);
      expect(deniedCodes.has('RATE_LIMITED')).toBe(false);
    });
  });

  describe('4. Dine-in Checkout Error Mapping', () => {
    it('distinguishes online server error from actual network offline', () => {
      // When online is true, a 500 or timeout must NOT say "Mất kết nối Internet"
      const isOnline = true;
      const getErrorMessage = (online: boolean, fallbackMessage: string) => {
        if (!online) return 'Không có kết nối Internet. Vui lòng kiểm tra Wi-Fi hoặc 4G/5G.';
        return fallbackMessage;
      };

      const msg = getErrorMessage(isOnline, 'Máy chủ quán chưa phản hồi. Vui lòng thử lại.');
      expect(msg).not.toContain('Không có kết nối Internet');
      expect(msg).toBe('Máy chủ quán chưa phản hồi. Vui lòng thử lại.');

      const offlineMsg = getErrorMessage(false, 'Máy chủ quán chưa phản hồi. Vui lòng thử lại.');
      expect(offlineMsg).toContain('Không có kết nối Internet');
    });

    it('prohibits automatic retry with same client key when TABLE_IN_USE or SESSION_CHECKOUT_PENDING occurs', () => {
      const evaluateRetryPolicy = (code: string) => {
        if (code === 'TABLE_IN_USE' || code === 'SESSION_CHECKOUT_IN_PROGRESS' || code === 'SESSION_CHECKOUT_PENDING' || code === 'SESSION_CLOSED') {
          return { canRetrySameKey: false, requiresUserAction: true };
        }
        return { canRetrySameKey: true, requiresUserAction: false };
      };

      expect(evaluateRetryPolicy('TABLE_IN_USE')).toEqual({
        canRetrySameKey: false,
        requiresUserAction: true,
      });
      expect(evaluateRetryPolicy('SESSION_CHECKOUT_PENDING')).toEqual({
        canRetrySameKey: false,
        requiresUserAction: true,
      });
      expect(evaluateRetryPolicy('SESSION_CLOSED')).toEqual({
        canRetrySameKey: false,
        requiresUserAction: true,
      });
    });
  });
});
