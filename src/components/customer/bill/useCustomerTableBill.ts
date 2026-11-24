'use client';
import { useState } from 'react';
import type { TableBillView } from './types';
import { fetchPublicSessionBill, MenuApiError } from '@/features/customer/api-client';
import { useAuthorizedSnapshot } from '@/features/realtime/use-authorized-snapshot';
import type { ConnectionViewState } from '@/features/realtime/types';
import { soundManager } from '@/lib/audio/sound-manager';
import { soundDeduplicator } from '@/lib/audio/sound-deduplicator';

export interface UseCustomerTableBillOptions {
  qrCode: string;
  sessionId?: string;
  initialBill?: TableBillView | null;
  enabled?: boolean;
  refetchIntervalMs?: number;
}
export interface UseCustomerTableBillResult {
  bill: TableBillView | null;
  isLoading: boolean;
  isStale: boolean;
  isPaid: boolean;
  isAccessDenied: boolean;
  errorMessage: string | null;
  errorCode: string | null;
  refetch: () => Promise<void>;
  isBlockedByApi: boolean;
  connectionState: ConnectionViewState;
}
const deniedCodes = new Set(['TABLE_IN_USE','RECEIPT_ACCESS_DENIED','RECEIPT_EXPIRED','UNAUTHORIZED','FORBIDDEN','SESSION_REQUIRED','SESSION_EXPIRED','GUEST_GRANT_EXPIRED']);
export function useCustomerTableBill({ qrCode, sessionId, initialBill = null, enabled = true, refetchIntervalMs = 10000 }: UseCustomerTableBillOptions): UseCustomerTableBillResult {
  const key = qrCode + ':' + (sessionId ?? initialBill?.session.id ?? '');
  const [snapshot, setSnapshot] = useState<{ key: string; bill: TableBillView | null; pinnedSessionId?: string }>({ key, bill: initialBill, pinnedSessionId: sessionId ?? initialBill?.session.id });
  const [fault, setFault] = useState<{ key: string; code: string; message: string } | null>(null);
  const currentFault = fault?.key === key ? fault : null;
  const isAccessDenied = Boolean(currentFault && deniedCodes.has(currentFault.code));
  // Authorization denial must never resurrect an initial paid receipt.
  const bill = isAccessDenied ? null : snapshot.key === key ? snapshot.bill : initialBill;
  // Keep S1 pinned after denial clears its receipt. An explicit retry must not
  // silently resolve the QR's newly opened S2 session instead.
  const pinnedSessionId = sessionId ?? (snapshot.key === key ? snapshot.pinnedSessionId : initialBill?.session.id);

  // Baseline seeding cho hóa đơn đã thanh toán trước đó
  if (initialBill?.session.paymentStatus === 'paid' && initialBill.session.id) {
    soundDeduplicator.seedBaseline([`payment-success:table:${initialBill.session.id}`]);
  }

  const sync = useAuthorizedSnapshot({
    scope: 'guest-bill:' + key, audience: 'guest', enabled: enabled && Boolean(qrCode),
    pollMs: Math.max(6000, refetchIntervalMs),
    fetchSnapshot: signal => fetchPublicSessionBill(qrCode, pinnedSessionId, signal),
    onSnapshot: data => {
      if (pinnedSessionId && data.session.id !== pinnedSessionId) return;
      setSnapshot(previous => {
        const old = previous.key === key ? previous.bill : initialBill;
        if (old?.session.id === data.session.id) {
          if (old.session.paymentStatus === 'paid' && data.session.paymentStatus !== 'paid') return previous;
          if (old.session.version > data.session.version) return previous;
          if ((old.receiptVersion ?? 0) > (data.receiptVersion ?? 0)) return previous;
        }
        return { key, bill: data, pinnedSessionId: data.session.id };
      });
      // Phát âm thanh khi hóa đơn bàn được xác nhận thanh toán thành công
      if (data.session.paymentStatus === 'paid') {
        if (soundDeduplicator.checkAndMark(`payment-success:table:${data.session.id}`)) {
          void soundManager.playPaymentSuccess('customer');
        }
      }
      setFault(null);
    },
    onError: err => {
      const code = err instanceof MenuApiError ? err.error.code : 'NETWORK_ERROR';
      setFault({ key, code, message: err instanceof MenuApiError ? err.error.message : 'Mất kết nối với hệ thống. Đang thử cập nhật lại.' });
      if (deniedCodes.has(code)) setSnapshot(previous => ({ key, bill: null, pinnedSessionId: previous.key === key ? previous.pinnedSessionId : pinnedSessionId }));
    },
  });
  return {
    bill, isLoading: enabled && !sync.state.hasLoadedSnapshot && !currentFault,
    isStale: sync.isStale, isPaid: bill?.session.paymentStatus === 'paid', isAccessDenied,
    errorMessage: currentFault?.message ?? null, errorCode: currentFault?.code ?? null,
    refetch: sync.retry, isBlockedByApi: currentFault?.code === 'RESOURCE_NOT_FOUND', connectionState: sync.state,
  };
}
