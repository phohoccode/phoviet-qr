import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import type { OwnerTable } from "@/types/contracts/table-qr";
import { closeEmptyOwnerSession } from "@/features/owner/api-client";
import {
  checkSessionStaleness,
  getLifecycleErrorMessage,
  isStaleLifecycleError,
} from "./table-lifecycle-view-model";
import type { TableBillView } from "../../customer/bill/types";
import type { ToastVariant } from "@/components/ui/Toast";

interface UseTableManagementLifecycleInput {
  tables: OwnerTable[];
  selectedTableForDetail: OwnerTable | null;
  setSelectedTableForDetail: Dispatch<SetStateAction<OwnerTable | null>>;
  setTableBill: Dispatch<SetStateAction<TableBillView | null>>;
  onRefresh?: () => void | Promise<void>;
  onRefreshBill?: () => void | Promise<void>;
  isSessionClosedLocally?: (sessionId: string) => boolean;
  onToast: (type: ToastVariant, message: string, description?: string) => void;
  onTableUpdated?: (table: OwnerTable) => void;
  onEndEmptySession?: (
    tableId: string,
    sessionId: string,
    version: number,
  ) => Promise<void>;
}

/**
 * Owns owner-table lifecycle effects and the empty/expired-session command.
 * Server/API remains authoritative for stale checks, versions and close rules;
 * this hook only coordinates presentation state, retry identity and refreshes.
 */
export function useTableManagementLifecycle({
  tables,
  selectedTableForDetail,
  setSelectedTableForDetail,
  setTableBill,
  onRefresh,
  onRefreshBill,
  isSessionClosedLocally,
  onToast,
  onTableUpdated,
  onEndEmptySession,
}: UseTableManagementLifecycleInput) {
  const [tableToEndEmptySession, setTableToEndEmptySession] = useState<OwnerTable | null>(null);
  const [isEndingEmptySession, setIsEndingEmptySession] = useState(false);
  const [endEmptySessionError, setEndEmptySessionError] = useState<string | null>(null);
  const pendingEndEmptyRequestIdsRef = useRef<Record<string, string>>({});

  useEffect(() => {
    if (!selectedTableForDetail) return;
    const latestTable = tables.find((table) => table.id === selectedTableForDetail.id);
    const staleResult = checkSessionStaleness(
      selectedTableForDetail.session?.id,
      selectedTableForDetail.session?.version,
      latestTable,
    );

    if (staleResult.isStale) {
      const activeSessionId = selectedTableForDetail.session?.id;
      const closedBySelf =
        (staleResult.reason === "session_closed" || staleResult.reason === "table_missing") &&
        Boolean(activeSessionId && isSessionClosedLocally?.(activeSessionId));

      const timer = window.setTimeout(() => {
        if (!closedBySelf) {
          onToast("info", "Bàn vừa thay đổi");
        }
        if (staleResult.reason === "session_closed" || staleResult.reason === "table_missing") {
          setSelectedTableForDetail(null);
          setTableBill(null);
        } else if (latestTable) {
          setSelectedTableForDetail(latestTable);
          void onRefreshBill?.();
        }
      }, 0);
      return () => window.clearTimeout(timer);
    }

    const prevSession = selectedTableForDetail.session;
    const nextSession = latestTable?.session;
    const hasSessionSummaryChanged =
      Boolean(prevSession && nextSession) &&
      (prevSession!.orderCount !== nextSession!.orderCount ||
        prevSession!.totalVnd !== nextSession!.totalVnd ||
        prevSession!.status !== nextSession!.status ||
        prevSession!.paymentStatus !== nextSession!.paymentStatus ||
        selectedTableForDetail.sessionLifecycle?.outstandingOrderCount !==
          latestTable?.sessionLifecycle?.outstandingOrderCount);

    if (!hasSessionSummaryChanged || !latestTable) return;

    const timer = window.setTimeout(() => {
      setSelectedTableForDetail(latestTable);
      void onRefreshBill?.();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [
    isSessionClosedLocally,
    onRefreshBill,
    onToast,
    selectedTableForDetail,
    setSelectedTableForDetail,
    setTableBill,
    tables,
  ]);

  useEffect(() => {
    if (!onRefresh) return;
    let throttleTimer: number | null = null;
    const handleFocus = () => {
      if (throttleTimer) return;
      throttleTimer = window.setTimeout(() => {
        throttleTimer = null;
      }, 3000);
      void onRefresh();
    };
    window.addEventListener("focus", handleFocus);
    return () => {
      window.removeEventListener("focus", handleFocus);
      if (throttleTimer) window.clearTimeout(throttleTimer);
    };
  }, [onRefresh]);

  const handleConfirmEndEmptySession = useCallback(async () => {
    if (
      !tableToEndEmptySession ||
      !tableToEndEmptySession.session ||
      isEndingEmptySession
    ) {
      return;
    }

    const table = tableToEndEmptySession;
    if (!table) return;
    const session = table.session;
    if (!session) return;
    const sessionId = session.id;
    if (!pendingEndEmptyRequestIdsRef.current[sessionId]) {
      pendingEndEmptyRequestIdsRef.current[sessionId] = crypto.randomUUID();
    }
    const requestId = pendingEndEmptyRequestIdsRef.current[sessionId];

    setIsEndingEmptySession(true);
    setEndEmptySessionError(null);

    try {
      if (onEndEmptySession) {
        await onEndEmptySession(table.id, sessionId, session.version);
      } else {
        const reason = session.pinState === "expired" ? "expired" : "empty";
        await closeEmptyOwnerSession(sessionId, {
          requestId,
          expectedVersion: session.version,
          reason,
          confirm: true,
        });
      }
      delete pendingEndEmptyRequestIdsRef.current[sessionId];
      onToast("success", `Đã đóng ${table.label}`);
      setTableToEndEmptySession(null);
      onTableUpdated?.({ ...table, session: null });
      await onRefresh?.();
    } catch (error: unknown) {
      if (isStaleLifecycleError(error)) {
        onToast("info", "Bàn vừa thay đổi");
        setTableToEndEmptySession(null);
        delete pendingEndEmptyRequestIdsRef.current[sessionId];
        void onRefresh?.();
      } else {
        setEndEmptySessionError(getLifecycleErrorMessage(error));
      }
    } finally {
      setIsEndingEmptySession(false);
    }
  }, [
    isEndingEmptySession,
    onEndEmptySession,
    onRefresh,
    onTableUpdated,
    onToast,
    tableToEndEmptySession,
  ]);

  return {
    tableToEndEmptySession,
    setTableToEndEmptySession,
    isEndingEmptySession,
    endEmptySessionError,
    setEndEmptySessionError,
    handleConfirmEndEmptySession,
  };
}
