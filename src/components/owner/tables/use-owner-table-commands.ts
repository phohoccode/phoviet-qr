import { useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { OwnerSessionOpenedView } from '@contracts';
import type { OwnerTable, OwnerQrCode } from '@/types/contracts/table-qr';
import type { TableManagementViewProps } from './TableManagementView';
import { openOwnerTableSession, updateOwnerTable, deleteOwnerTable, MenuApiError } from '@/features/owner/api-client';
import type { ToastVariant } from '@/components/ui/Toast';

type Input = Pick<TableManagementViewProps,
  'onRefresh' | 'onTableUpdated' | 'onDeleteTable' | 'onTableDeleted'
> & {
  resolveActiveTableQr: (tableId: string) => OwnerQrCode | null;
  setOpenMenuTableId: Dispatch<SetStateAction<string | null>>;
  showToast: (type: ToastVariant, message: string, description?: string) => void;
};

/** Table administration request identity, conflicts and presentation errors. */
export function useOwnerTableCommands({
  resolveActiveTableQr, setOpenMenuTableId, showToast,
  onRefresh, onTableUpdated, onDeleteTable, onTableDeleted,
}: Input) {
  const [openingTableId, setOpeningTableId] = useState<string | null>(null);
  const [openedSessionView, setOpenedSessionView] =
    useState<OwnerSessionOpenedView | null>(null);
  const [openSessionError, setOpenSessionError] = useState<{
    tableId: string;
    message: string;
  } | null>(null);

  const [togglingTableId, setTogglingTableId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Idempotent Request IDs qua các lần retry (UI-02)
  const pendingOpenSessionRequestIdsRef = useRef<Record<string, string>>({});
  const pendingToggleRequestIdsRef = useRef<Record<string, string>>({});

  const [tableToDelete, setTableToDelete] = useState<OwnerTable | null>(null);
  const [isDeletingTable, setIsDeletingTable] = useState(false);
  const [deleteTableError, setDeleteTableError] = useState<string | null>(null);
  const handleConfirmDeleteTable = async () => {
    if (!tableToDelete) return;
    setIsDeletingTable(true);
    setDeleteTableError(null);

    try {
      if (onDeleteTable) {
        await onDeleteTable(tableToDelete.id);
      } else {
        await deleteOwnerTable(tableToDelete.id);
      }
      onTableDeleted?.(tableToDelete.id);
      onRefresh?.();
      showToast("success", `Đã xóa ${tableToDelete.label}`);
      setTableToDelete(null);
    } catch (err: unknown) {
      if (err instanceof MenuApiError) {
        if (err.status === 409) {
          const msg = "Bàn đang được sử dụng hoặc còn giao dịch chưa hoàn tất.";
          setDeleteTableError(msg);
          showToast("warning", "Bàn đang có khách");
          onRefresh?.();
          return;
        }
        if (err.status === 401 || err.status === 403) {
          const msg = "Bạn không có quyền xóa bàn này.";
          setDeleteTableError(msg);
          showToast("error", "Không có quyền");
          return;
        }
        const msg = err.error?.message || "Không thể xóa bàn. Vui lòng thử lại.";
        setDeleteTableError(msg);
        showToast("error", "Không thể xóa bàn");
      } else {
        const msg =
          err instanceof Error
            ? err.message
            : "Lỗi kết nối khi xóa bàn. Vui lòng thử lại.";
        setDeleteTableError(msg);
        showToast("error", "Mất kết nối mạng");
      }
    } finally {
      setIsDeletingTable(false);
    }
  };

  // Gọi R12 POST /api/owner/tables/:id/sessions để mở phiên bàn mới bằng typed client
  const handleOpenTableSession = async (
    table: OwnerTable,
    options?: { openModal?: boolean },
  ): Promise<OwnerTable | null> => {
    setOpeningTableId(table.id);
    setOpenSessionError(null);
    setActionError(null);

    // Giữ nguyên command requestId qua retry / timeout (UI-02)
    if (!pendingOpenSessionRequestIdsRef.current[table.id]) {
      pendingOpenSessionRequestIdsRef.current[table.id] = crypto.randomUUID();
    }
    const requestId = pendingOpenSessionRequestIdsRef.current[table.id];

    try {
      const opened = await openOwnerTableSession(table.id, { requestId });

      // Thành công -> xóa requestId chờ
      delete pendingOpenSessionRequestIdsRef.current[table.id];

      // Cập nhật lại table state
      const currentActiveQr = resolveActiveTableQr(table.id);
      const updatedTable: OwnerTable = {
        ...table,
        qr: currentActiveQr ?? table.qr,
        session: opened.session,
      };
      onTableUpdated?.(updatedTable);

      if (options?.openModal !== false) {
        setOpenedSessionView(opened);
      }
      return updatedTable;
    } catch (err: unknown) {
      if (err instanceof MenuApiError) {
        if (err.status === 409) {
          delete pendingOpenSessionRequestIdsRef.current[table.id];
          const message = "Bàn đã được mở hoặc vừa có thay đổi. Vui lòng tải lại.";
          setOpenSessionError({ tableId: table.id, message });
          showToast("warning", message);
          onRefresh?.();
          return null;
        }
        const message = err.error.message || "Không thể mở phiên bàn.";
        setOpenSessionError({ tableId: table.id, message });
        showToast("error", message);
      } else {
        // Giữ lại requestId khi lỗi mạng để thử lại an toàn (UI-02)
        const message = "Lỗi mạng khi mở phiên bàn. Vui lòng bấm thử lại.";
        setOpenSessionError({ tableId: table.id, message });
        showToast("error", message);
      }
      return null;
    } finally {
      setOpeningTableId(null);
    }
  };

  // Bật / tắt bàn (PATCH /api/owner/tables/:id với expectedUpdatedAt nguyên bản từ DB)
  const handleToggleTableActive = async (table: OwnerTable) => {
    if (table.session !== null) {
      const message = `Không thể ngưng sử dụng ${table.label} khi bàn đang có phiên hoạt động hoặc chờ thanh toán.`;
      setActionError(message);
      showToast("warning", message);
      return;
    }

    setTogglingTableId(table.id);
    setActionError(null);

    // Giữ nguyên command requestId qua retry / timeout (UI-02)
    if (!pendingToggleRequestIdsRef.current[table.id]) {
      pendingToggleRequestIdsRef.current[table.id] = crypto.randomUUID();
    }
    const requestId = pendingToggleRequestIdsRef.current[table.id];
    const nextActive = !table.active;

    try {
      const updatedTable = await updateOwnerTable(table.id, {
        active: nextActive,
        expectedUpdatedAt: table.updatedAt,
        requestId,
      });

      // Thành công -> xóa requestId chờ
      delete pendingToggleRequestIdsRef.current[table.id];
      onTableUpdated?.(updatedTable);
      showToast(
        "success",
        nextActive
          ? `Đã mở sử dụng ${table.label}`
          : `Đã ngưng sử dụng ${table.label}`,
      );
    } catch (err: unknown) {
      if (err instanceof MenuApiError) {
        delete pendingToggleRequestIdsRef.current[table.id];
        const field = err.error.details?.field;
        const code = err.error.code;

        if (code === "INVALID_STATE_TRANSITION" && field === "activeSession") {
          const message =
            "Không thể thay đổi trạng thái khi bàn đang có phiên mở hoặc chờ thanh toán.";
          setActionError(message);
          showToast("warning", message);
        } else if (
          code === "INVALID_STATE_TRANSITION" &&
          field === "expectedUpdatedAt"
        ) {
          const message =
            "Dữ liệu bàn đã bị thay đổi bởi phiên khác. Đang làm mới...";
          setActionError(message);
          showToast("warning", message);
          onRefresh?.();
        } else {
          const message =
            err.error.message || "Không thể thay đổi trạng thái bàn.";
          setActionError(message);
          showToast("error", message);
        }
      } else {
        // Giữ lại requestId khi lỗi mạng để thử lại an toàn (UI-02)
        const message =
          "Lỗi mạng khi thay đổi trạng thái bàn. Vui lòng thử lại.";
        setActionError(message);
        showToast("error", message);
      }
    } finally {
      setTogglingTableId(null);
      setOpenMenuTableId(null);
    }
  };

  return {
    openingTableId, openedSessionView, setOpenedSessionView, openSessionError,
    setOpenSessionError, togglingTableId, actionError, setActionError,
    tableToDelete, setTableToDelete, isDeletingTable, deleteTableError,
    setDeleteTableError, handleConfirmDeleteTable, handleOpenTableSession,
    handleToggleTableActive,
  };
}
