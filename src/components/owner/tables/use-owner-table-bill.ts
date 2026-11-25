import { useCallback, useEffect, useRef, useState } from 'react';
import type { OwnerTable, OwnerQrCode } from '@/types/contracts/table-qr';
import type { TableBillView } from '../../customer/bill/types';
import type { OwnerTableBillSettlementProps } from './billing-types';
import { useAuthorizedSnapshot } from '@/features/realtime/use-authorized-snapshot';
import { ownerHintTransport } from '@/features/realtime/owner-transport';
import { closeEmptyOwnerSession, fetchOwnerSessionBill, settleOwnerSession } from '@/features/owner/api-client';

interface Input {
  tables: OwnerTable[];
  resolveActiveTableQr: (tableId: string) => OwnerQrCode | null;
  onFetchTableBill?: (tableId: string, sessionId: string) => Promise<TableBillView>;
  onTableUpdated?: (table: OwnerTable) => void;
  onRefresh?: () => void;
}

/** Composes authoritative bill reads and owner commands into sheet callbacks. */
export function useOwnerTableBill({ tables, resolveActiveTableQr, onFetchTableBill, onTableUpdated, onRefresh }: Input) {
  const [selectedTableForDetail, setSelectedTableForDetail] = useState<OwnerTable | null>(null);
  const [tableBill, setTableBill] = useState<TableBillView | null>(null);
  const [isLoadingTableBill, setIsLoadingTableBill] = useState(false);
  const [tableBillError, setTableBillError] = useState<string | null>(null);
  const billSession = selectedTableForDetail?.session?.id;
  const readGeneration = useRef(0);
  const manualRefresh = useRef(false);
  const selfClosedSessionIdsRef = useRef<Set<string>>(new Set());
  const isSessionClosedLocally = useCallback(
    (sessionId: string) => selfClosedSessionIdsRef.current.has(sessionId),
    [],
  );
  useEffect(() => {
    readGeneration.current += 1;
    return () => { readGeneration.current += 1; };
  }, [billSession]);

  const { retry: retryBill } = useAuthorizedSnapshot({
    scope: 'owner-bill:' + (billSession ?? ''),
    audience: 'owner',
    transport: ownerHintTransport,
    enabled: Boolean(billSession),
    fetchSnapshot: (signal) => onFetchTableBill
      ? onFetchTableBill(selectedTableForDetail!.id, billSession!)
      : fetchOwnerSessionBill(billSession!, signal),
    onSnapshot: (data) => {
      setTableBill((old) => old?.session.id === data.session.id && old.session.version > data.session.version ? old : data);
      setTableBillError(null);
      setIsLoadingTableBill(false);
    },
    onError: (error) => {
      setTableBillError(error instanceof Error ? error.message : manualRefresh.current ? 'Lỗi tải lại hóa đơn.' : 'Không thể tải hóa đơn.');
      setIsLoadingTableBill(false);
    },
    onConnectionModeChange: (mode) => { if (mode === 'unauthorized') setTableBill(null); },
  });

  const handleOpenTableDetail = (table: OwnerTable) => {
    const qr = resolveActiveTableQr(table.id);
    setSelectedTableForDetail(qr ? { ...table, qr } : table);
    setTableBill(null);
    setIsLoadingTableBill(Boolean(table.session));
    setTableBillError(null);
  };

  const refreshBill = async () => {
    if (!selectedTableForDetail?.session) { onRefresh?.(); return; }
    setIsLoadingTableBill(true);
    const generation = readGeneration.current;
    manualRefresh.current = true;
    try {
      // Reuse the scoped controller so refresh cannot race a second GET path
      // or apply a response after the owner has selected another session.
      await retryBill();
    } finally {
      manualRefresh.current = false;
      if (generation === readGeneration.current) setIsLoadingTableBill(false);
    }
  };

  const projectSession = (sessionId: string, bill: TableBillView) => {
    setTableBill(bill);
    setSelectedTableForDetail((prev) => {
      if (!prev || prev.session?.id !== sessionId) return prev;
      return {
        ...prev,
        session: {
          ...prev.session,
          version: bill.session.version,
          status: bill.session.status,
          paymentStatus: bill.session.paymentStatus,
          orderCount: bill.session.orderCount,
          totalVnd: bill.session.totalVnd,
        },
      };
    });
    const target = tables.find((table) => table.session?.id === sessionId);
    if (target?.session) onTableUpdated?.({
      ...target,
      session: {
        ...target.session,
        version: bill.session.version,
        status: bill.session.status,
        paymentStatus: bill.session.paymentStatus,
        orderCount: bill.session.orderCount,
        totalVnd: bill.session.totalVnd,
      },
    });
  };

  const beginCheckout: NonNullable<OwnerTableBillSettlementProps['onBeginCheckout']> = async (sessionId, expectedVersion, expectedBillVersion, requestId) => {
    const result = await settleOwnerSession(sessionId, {
      requestId: requestId || crypto.randomUUID(), action: 'begin_checkout',
      expectedVersion: Number(expectedVersion), expectedBillVersion: String(expectedBillVersion || ''),
    });
    projectSession(sessionId, result.bill);
    await onRefresh?.();
    return result.bill;
  };
  const cancelCheckout: NonNullable<OwnerTableBillSettlementProps['onCancelCheckout']> = async (sessionId, expectedVersion, requestId) => {
    const result = await settleOwnerSession(sessionId, {
      requestId: requestId || crypto.randomUUID(), action: 'cancel_checkout', expectedVersion: Number(expectedVersion),
    });
    projectSession(sessionId, result.bill);
    await onRefresh?.();
    return result.bill;
  };
  const confirmSettlement: NonNullable<OwnerTableBillSettlementProps['onConfirmSettlement']> = async (sessionId, expectedVersion, paymentMethod, expectedBillVersion, requestId) => {
    const result = await settleOwnerSession(sessionId, {
      requestId: requestId || crypto.randomUUID(), action: 'confirm_received',
      expectedVersion: Number(expectedVersion), expectedBillVersion: String(expectedBillVersion || ''),
      paymentMethod, receivedConfirmed: true, completeOutstanding: true,
    });
    projectSession(sessionId, result.bill);
    await onRefresh?.();
    return result.bill;
  };
  const closeSession: NonNullable<OwnerTableBillSettlementProps['onCloseSession']> = async (sessionId, expectedVersion, requestId) => {
    const result = await settleOwnerSession(sessionId, {
      requestId: requestId || crypto.randomUUID(), action: 'close', expectedVersion: Number(expectedVersion), confirm: true,
    });
    selfClosedSessionIdsRef.current.add(sessionId);
    setTableBill(result.bill);
    const target = tables.find((table) => table.session?.id === sessionId);
    if (target) onTableUpdated?.({ ...target, session: null });
    await onRefresh?.();
    return result.bill;
  };
  const endEmptySession: NonNullable<OwnerTableBillSettlementProps['onEndEmptySession']> = async (tableId, sessionId, version) => {
    const target = tables.find((table) => table.id === tableId);
    await closeEmptyOwnerSession(sessionId, {
      requestId: crypto.randomUUID(), expectedVersion: version,
      reason: target?.session?.pinState === 'expired' ? 'expired' : 'empty', confirm: true,
    });
    selfClosedSessionIdsRef.current.add(sessionId);
    if (target) onTableUpdated?.({ ...target, session: null });
    await onRefresh?.();
  };
  const sessionUpdated: NonNullable<OwnerTableBillSettlementProps['onSessionUpdated']> = (tableId, pinView) => {
    const target = tables.find((table) => table.id === tableId);
    if (target?.session) onTableUpdated?.({ ...target, session: { ...target.session, version: pinView.sessionVersion } });
    onRefresh?.();
  };
  const tableSessionClosed = (tableId: string) => {
    const target = tables.find((table) => table.id === tableId);
    if (target?.session?.id) selfClosedSessionIdsRef.current.add(target.session.id);
    if (target) onTableUpdated?.({ ...target, session: null });
    onRefresh?.();
  };

  return {
    selectedTableForDetail, setSelectedTableForDetail, tableBill, setTableBill,
    isLoadingTableBill, tableBillError, setTableBillError, handleOpenTableDetail,
    refreshBill, beginCheckout, cancelCheckout, confirmSettlement, closeSession,
    endEmptySession, sessionUpdated, tableSessionClosed, isSessionClosedLocally,
  };
}
