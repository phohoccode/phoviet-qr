import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import type { OwnerTable } from "@/types/contracts/table-qr";
import { closeEmptyOwnerSession } from "@/features/owner/api-client";
import {
  checkSessionStaleness,
  getLifecycleErrorMessage,
  isStaleLifecycleError,
} from "./table-lifecycle-view-model";
import type { TableBillView } from "../../customer/bill/types";

type ToastType = "success" | "error" | "info";

interface UseTableManagementLifecycleInput {
  tables: OwnerTable[];
  selectedTableForDetail: OwnerTable | null;
  setSelectedTableForDetail: Dispatch<SetStateAction<OwnerTable | null>>;
  setTableBill: Dispatch<SetStateAction<TableBillView | null>>;
  onRefresh?: () => void | Promise<void>;
  onToast: (type: ToastType, message: string) => void;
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
    if (!staleResult.isStale) return;

    const timer = window.setTimeout(() => {
      onToast("info", staleResult.message || "Trạng thái bàn đã thay đổi ở thiết bị khác.");
      if (staleResult.reason === "session_closed" || staleResult.reason === "table_missing") {
        setSelectedTableForDetail(null);
        setTableBill(null);
      } else if (latestTable) {
        setSelectedTableForDetail(latestTable);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [onToast, selectedTableForDetail, setSelectedTableForDetail, setTableBill, tables]);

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
      onToast("success", `Đã kết thúc phiên của ${table.label}. Bàn đã sẵn sàng mở phiên mới.`);
      setTableToEndEmptySession(null);
      onTableUpdated?.({ ...table, session: null });
      await onRefresh?.();
    } catch (error: unknown) {
      if (isStaleLifecycleError(error)) {
        onToast("info", "Trạng thái bàn đã thay đổi ở thiết bị khác.");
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
