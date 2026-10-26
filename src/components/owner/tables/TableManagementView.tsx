import React, { useState, useRef, useCallback } from "react";
import { useAuthorizedSnapshot } from "@/features/realtime/use-authorized-snapshot";
import {
  Plus,
  RefreshCw,
  QrCode,
  Edit2,
  KeyRound,
  Loader2,
  Power,
  Search,
  MoreVertical,
  UtensilsCrossed,
  Clock,
  Trash2,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import type { OwnerSessionOpenedView } from "../../../../docs/contracts/types";
import type { OwnerTable, OwnerQrCode } from "@/types/contracts/table-qr";
import {
  openOwnerTableSession,
  updateOwnerTable,
  deleteOwnerTable,
  fetchOwnerSessionBill,
  settleOwnerSession,
  MenuApiError,
} from "@/features/owner/api-client";
import { AddEditTableDialog } from "./AddEditTableDialog";
import { TableQrModal } from "./TableQrModal";
import { TableSessionOpenedDialog } from "../TableSessionDialog";
import { TableBillSettlementSheet } from "./TableBillSettlementSheet";
import type {
  TableBillView,
  TablePaymentMethod,
} from "../../customer/bill/types";
import { OwnerErrorState } from "../OwnerErrorState";
import { OwnerEmptyState } from "../OwnerEmptyState";
import { TablesGridSkeleton } from "../OwnerTabSkeletons";

export interface TableManagementViewProps {
  tables: OwnerTable[];
  qrCodes: OwnerQrCode[];
  storeName?: string;
  isLoading?: boolean;
  errorMessage?: string | null;
  onRefresh?: () => void;
  onTableCreated?: (table: OwnerTable, createdQrPath?: string | null) => void;
  onTableUpdated?: (table: OwnerTable) => void;
  // Owner HF01 Delete Table props
  onDeleteTable?: (tableId: string) => Promise<boolean | void>;
  onTableDeleted?: (tableId: string) => void;
  // P2-HF01 PIN lifecycle props
  onRevealTablePin?: (
    tableId: string,
  ) => Promise<{ pin: string; isLegacy?: boolean }>;
  onRotateTablePin?: (tableId: string) => Promise<{ pin: string }>;
  onMigrateLegacyTablePin?: (tableId: string) => Promise<{ pin: string }>;
  // Phase 5 Dine-in Settlement props
  onFetchTableBill?: (
    tableId: string,
    sessionId: string,
  ) => Promise<TableBillView>;
  onBeginTableCheckout?: (
    sessionId: string,
    expectedVersion: string | number,
    expectedBillVersion?: string,
    requestId?: string,
  ) => Promise<TableBillView | void>;
  onCancelTableCheckout?: (
    sessionId: string,
    expectedVersion: string | number,
    requestId?: string,
  ) => Promise<TableBillView | void>;
  onConfirmTableSettlement?: (
    sessionId: string,
    expectedVersion: string | number,
    paymentMethod: TablePaymentMethod,
    expectedBillVersion?: string,
    requestId?: string,
  ) => Promise<TableBillView | void>;
  onCloseTableSession?: (
    sessionId: string,
    expectedVersion: string | number,
    requestId?: string,
  ) => Promise<TableBillView | void>;
  onNavigateToOrders?: () => void;
  // Exclusive Session Owner Recovery props
  onTransferDevice?: (
    tableId: string,
    sessionId: string,
    input: {
      challenge: string;
      expectedVersion: number;
      reason: string;
      confirm: true;
    },
  ) => Promise<void>;
}

/**
 * TableManagementView — Trình quản lý toàn diện cho Tab Bàn trong Dashboard Chủ quán.
 * - Danh sách bàn dạng lưới chuẩn Minimal Emerald POS (1 cột mobile, 2-3 cột tablet, 4-6 cột desktop).
 * - Tình trạng bàn: Đang trống / Có khách / Đang thanh toán / Ngưng sử dụng.
 * - Tình trạng QR: Đã có QR / Chưa có QR / QR bị khóa.
 * - CTA Thêm bàn, Sửa nhãn, Xem QR, In QR, Mở phiên bàn (R12), Bật/Tắt bàn, Xóa bàn trống (HF01).
 */
export const TableManagementView: React.FC<TableManagementViewProps> = ({
  tables,
  qrCodes,
  storeName = "PHỞ VIỆT QR",
  isLoading = false,
  errorMessage = null,
  onRefresh,
  onTableCreated,
  onTableUpdated,
  onDeleteTable,
  onTableDeleted,
  onRevealTablePin,
  onRotateTablePin,
  onMigrateLegacyTablePin,
  onFetchTableBill,
  onBeginTableCheckout,
  onCancelTableCheckout,
  onConfirmTableSettlement,
  onCloseTableSession,
  onNavigateToOrders,
  onTransferDevice,
}) => {
  // Bộ lọc & tìm kiếm
  const [searchQuery, setSearchQuery] = useState("");
  const [filterMode, setFilterMode] = useState<
    "all" | "empty" | "occupied" | "inactive"
  >("all");

  // Modals state
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [tableToEdit, setTableToEdit] = useState<OwnerTable | null>(null);
  const [selectedTableForQr, setSelectedTableForQr] =
    useState<OwnerTable | null>(null);
  const [selectedTableForDetail, setSelectedTableForDetail] =
    useState<OwnerTable | null>(null);

  // Helper đồng bộ mã QR đang hoạt động (active, chưa thu hồi) của bàn
  const getActiveTableQr = useCallback(
    (tableId?: string | null): OwnerQrCode | null => {
      if (!tableId) return null;

      // 1. Tìm trong qrCodes danh sách QR có type === 'table', đúng tableId, active !== false, và chưa thu hồi (!retiredAt)
      const matchingQrs = qrCodes.filter(
        (q) =>
          q.type === "table" &&
          q.table?.id === tableId &&
          q.active !== false &&
          !q.retiredAt,
      );
      if (matchingQrs.length > 0) {
        return matchingQrs[matchingQrs.length - 1];
      }

      // 2. Fallback sang đối tượng bàn tương ứng trong danh sách tables
      const matchedTable = tables.find((t) => t.id === tableId);
      if (
        matchedTable?.qr &&
        matchedTable.qr.active !== false &&
        !matchedTable.qr.retiredAt
      ) {
        return matchedTable.qr;
      }

      // 3. Fallback cấp 3: nếu vẫn chưa có, lấy QR active bất kỳ của bàn trong qrCodes
      const anyActive = qrCodes.find(
        (q) =>
          q.type === "table" && q.table?.id === tableId && q.active !== false,
      );
      if (anyActive) return anyActive;

      return matchedTable?.qr ?? null;
    },
    [qrCodes, tables],
  );

  // Phase 5 Hóa đơn bàn state
  const [tableBill, setTableBill] = useState<TableBillView | null>(null);
  const [isLoadingTableBill, setIsLoadingTableBill] = useState(false);
  const [tableBillError, setTableBillError] = useState<string | null>(null);

  const billSession = selectedTableForDetail?.session?.id;
  useAuthorizedSnapshot({
    scope: "owner-bill:" + (billSession ?? ""),
    audience: "owner",
    enabled: Boolean(billSession),
    fetchSnapshot: (signal) =>
      onFetchTableBill
        ? onFetchTableBill(selectedTableForDetail!.id, billSession!)
        : fetchOwnerSessionBill(billSession!, signal),
    onSnapshot: (data) => {
      setTableBill((old) =>
        old?.session.id === data.session.id &&
        old.session.version > data.session.version
          ? old
          : data,
      );
      setTableBillError(null);
      setIsLoadingTableBill(false);
    },
    onError: (err) => {
      setTableBillError(
        err instanceof Error ? err.message : "Không thể tải hóa đơn.",
      );
      setIsLoadingTableBill(false);
    },
    onConnectionModeChange: (mode) => {
      if (mode === "unauthorized") setTableBill(null);
    },
  });
  const handleOpenTableDetail = (table: OwnerTable) => {
    const currentActiveQr = getActiveTableQr(table.id);
    setSelectedTableForDetail(
      currentActiveQr ? { ...table, qr: currentActiveQr } : table,
    );
    setTableBill(null);
    setIsLoadingTableBill(Boolean(table.session));
    setTableBillError(null);
  };

  // Mở phiên bàn (R12)
  const [openingTableId, setOpeningTableId] = useState<string | null>(null);
  const [openedSessionView, setOpenedSessionView] =
    useState<OwnerSessionOpenedView | null>(null);
  const [openSessionError, setOpenSessionError] = useState<{
    tableId: string;
    message: string;
  } | null>(null);

  // Action Menu dropdown cho từng bàn
  const [openMenuTableId, setOpenMenuTableId] = useState<string | null>(null);

  // Bật/tắt bàn
  const [togglingTableId, setTogglingTableId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Idempotent Request IDs qua các lần retry (UI-02)
  const pendingOpenSessionRequestIdsRef = useRef<Record<string, string>>({});
  const pendingToggleRequestIdsRef = useRef<Record<string, string>>({});

  // Exclusive Session Owner Recovery state
  const [tableToTransfer, setTableToTransfer] = useState<OwnerTable | null>(
    null,
  );
  const [transferChallenge, setTransferChallenge] = useState("");
  const [transferReason, setTransferReason] = useState(
    "Khách đổi thiết bị / hết pin",
  );
  const [transferConfirmed, setTransferConfirmed] = useState(false);
  const [isTransferringDevice, setIsTransferringDevice] = useState(false);
  const [transferDeviceError, setTransferDeviceError] = useState<string | null>(
    null,
  );

  const handleConfirmTransferDevice = async () => {
    if (!tableToTransfer || !tableToTransfer.session || isTransferringDevice)
      return;
    const trimmedChallenge = transferChallenge.trim();
    if (!/^[A-Za-z0-9_-]{43}$/.test(trimmedChallenge)) {
      setTransferDeviceError(
        "Mã ghép đôi không hợp lệ. Vui lòng nhập đúng chuỗi 43 ký tự base64url do khách cung cấp.",
      );
      return;
    }
    const trimmedReason = transferReason.trim();
    if (trimmedReason.length < 5 || trimmedReason.length > 500) {
      setTransferDeviceError(
        "Vui lòng nhập lý do chuyển thiết bị (từ 5 đến 500 ký tự).",
      );
      return;
    }
    if (!transferConfirmed) {
      setTransferDeviceError(
        "Vui lòng tích chọn xác nhận đã kiểm tra trực tiếp tại bàn.",
      );
      return;
    }

    setIsTransferringDevice(true);
    setTransferDeviceError(null);
    try {
      if (onTransferDevice) {
        await onTransferDevice(tableToTransfer.id, tableToTransfer.session.id, {
          challenge: trimmedChallenge,
          expectedVersion: tableToTransfer.session.version,
          reason: trimmedReason,
          confirm: true,
        });
      }
      setToast({
        type: "success",
        message: `Đã chuyển quyền thiết bị thành công cho ${tableToTransfer.label}. Khách mới đã trở thành thiết bị đại diện.`,
      });
      setTableToTransfer(null);
      setTransferChallenge("");
      setTransferReason("Khách đổi thiết bị / hết pin");
      setTransferConfirmed(false);
      await onRefresh?.();
    } catch (err: unknown) {
      setTransferDeviceError(
        err instanceof Error
          ? err.message
          : "Không thể chuyển thiết bị. Vui lòng thử lại.",
      );
    } finally {
      setIsTransferringDevice(false);
    }
  };

  // Lọc bàn
  const filteredTables = tables.filter((t) => {
    const matchesSearch = t.label
      .toLowerCase()
      .includes(searchQuery.toLowerCase().trim());
    if (!matchesSearch) return false;

    if (filterMode === "all") return true;
    if (filterMode === "empty") return t.active && t.session === null;
    if (filterMode === "occupied") return t.active && t.session !== null;
    if (filterMode === "inactive") return !t.active;
    return true;
  });

  // Xóa bàn trống (Giao diện A - Owner HF01)
  const [tableToDelete, setTableToDelete] = useState<OwnerTable | null>(null);
  const [isDeletingTable, setIsDeletingTable] = useState(false);
  const [deleteTableError, setDeleteTableError] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    type: "success" | "error" | "info";
    message: string;
  } | null>(null);
  const toastTimerRef = useRef<NodeJS.Timeout | null>(null);

  const showToast = (type: "success" | "error" | "info", message: string) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ type, message });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 4000);
  };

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
      showToast("success", `Đã xóa ${tableToDelete.label} thành công.`);
      setTableToDelete(null);
    } catch (err: unknown) {
      if (err instanceof MenuApiError) {
        if (err.status === 409) {
          const msg = "Bàn đang được sử dụng hoặc còn giao dịch chưa hoàn tất.";
          setDeleteTableError(msg);
          showToast("error", msg);
          onRefresh?.();
          return;
        }
        if (err.status === 401 || err.status === 403) {
          const msg = "Bạn không có quyền xóa bàn này.";
          setDeleteTableError(msg);
          showToast("error", msg);
          return;
        }
        const msg = err.error?.message || "Không thể xóa bàn trên máy chủ.";
        setDeleteTableError(msg);
        showToast("error", msg);
      } else {
        const msg =
          err instanceof Error
            ? err.message
            : "Lỗi kết nối khi xóa bàn. Vui lòng thử lại.";
        setDeleteTableError(msg);
        showToast("error", msg);
      }
    } finally {
      setIsDeletingTable(false);
    }
  };

  // Gọi R12 POST /api/owner/tables/:id/sessions để mở phiên bàn mới bằng typed client
  const handleOpenTableSession = async (table: OwnerTable) => {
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
      const currentActiveQr = getActiveTableQr(table.id);
      onTableUpdated?.({
        ...table,
        qr: currentActiveQr ?? table.qr,
        session: opened.session,
      });

      setOpenedSessionView(opened);
    } catch (err: unknown) {
      if (err instanceof MenuApiError) {
        if (err.status === 409) {
          delete pendingOpenSessionRequestIdsRef.current[table.id];
          setOpenSessionError({
            tableId: table.id,
            message: "Bàn đã có phiên đang mở hoặc xung đột yêu cầu.",
          });
          onRefresh?.();
          return;
        }
        setOpenSessionError({
          tableId: table.id,
          message: err.error.message || "Không thể mở phiên bàn.",
        });
      } else {
        // Giữ lại requestId khi lỗi mạng để thử lại an toàn (UI-02)
        setOpenSessionError({
          tableId: table.id,
          message: "Lỗi mạng khi mở phiên bàn. Vui lòng bấm thử lại.",
        });
      }
    } finally {
      setOpeningTableId(null);
    }
  };

  // Bật / tắt bàn (PATCH /api/owner/tables/:id với expectedUpdatedAt nguyên bản từ DB)
  const handleToggleTableActive = async (table: OwnerTable) => {
    if (table.session !== null) {
      setActionError(
        `Không thể ngưng sử dụng ${table.label} khi bàn đang có phiên hoạt động hoặc chờ thanh toán.`,
      );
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
    } catch (err: unknown) {
      if (err instanceof MenuApiError) {
        delete pendingToggleRequestIdsRef.current[table.id];
        const field = err.error.details?.field;
        const code = err.error.code;

        if (code === "INVALID_STATE_TRANSITION" && field === "activeSession") {
          setActionError(
            "Không thể thay đổi trạng thái khi bàn đang có phiên mở hoặc chờ thanh toán.",
          );
        } else if (
          code === "INVALID_STATE_TRANSITION" &&
          field === "expectedUpdatedAt"
        ) {
          setActionError(
            "Dữ liệu bàn đã bị thay đổi bởi phiên khác. Đang làm mới...",
          );
          onRefresh?.();
        } else {
          setActionError(
            err.error.message || "Không thể thay đổi trạng thái bàn.",
          );
        }
      } else {
        // Giữ lại requestId khi lỗi mạng để thử lại an toàn (UI-02)
        setActionError(
          "Lỗi mạng khi thay đổi trạng thái bàn. Vui lòng thử lại.",
        );
      }
    } finally {
      setTogglingTableId(null);
      setOpenMenuTableId(null);
    }
  };

  const occupiedCount = tables.filter((t) => t.session !== null).length;
  const emptyCount = tables.filter(
    (t) => t.active && t.session === null,
  ).length;

  return (
    <div className="flex-1 flex flex-col gap-4">
      {/* 1. Header chính: Tiêu đề + Thống kê + CTA Thêm bàn */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-[#E9ECEA]">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-base sm:text-lg font-bold text-[#1D2522]">
              Quản lý bàn
            </h3>
            <span className="text-xs font-bold px-2.5 py-0.5 bg-[#E8F4F0] text-[#1D725E] rounded-full">
              {tables.length} bàn
            </span>
          </div>
          <p className="text-xs text-[#727B77] mt-0.5">
            Quản lý nhãn bàn, xem và tải mã QR công khai, mở phiên phục vụ
            khách.
          </p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={isLoading}
              className="h-10 px-3 rounded-xl border border-[#E9ECEA] bg-white hover:bg-[#F7F8F7] text-xs font-semibold text-[#1D2522] flex items-center gap-1.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-[#35977D] ${isLoading ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">Làm mới</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsAddOpen(true)}
            className="flex-1 sm:flex-none h-10 px-4 rounded-xl bg-[#1D725E] hover:bg-[#165B4B] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-all shadow-sm active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Thêm bàn</span>
          </button>
        </div>
      </div>

      {/* Thông báo lỗi thao tác chung */}
      {actionError && (
        <div
          role="alert"
          className="p-3 bg-[#FEF3F2] border border-[#FECDCA] rounded-xl text-xs text-[#912018] flex items-center justify-between gap-2 animate-in fade-in"
        >
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="text-[#912018] hover:underline font-semibold shrink-0"
          >
            Đóng
          </button>
        </div>
      )}

      {/* 2. Thanh công cụ tìm kiếm và lọc trạng thái bàn */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
        {/* Tìm kiếm */}
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-[#A0A8A5] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm theo tên bàn..."
            className="w-full h-10 pl-9 pr-3.5 rounded-xl border border-[#E9ECEA] bg-[#F7F8F7] text-xs text-[#1D2522] placeholder:text-[#A0A8A5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#35977D] transition-all"
          />
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button
            type="button"
            onClick={() => setFilterMode("all")}
            className={`h-8 px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
              filterMode === "all"
                ? "bg-[#1D725E] text-white"
                : "bg-white border border-[#E9ECEA] text-[#55605C] hover:bg-[#F7F8F7]"
            }`}
          >
            Tất cả ({tables.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode("occupied")}
            className={`h-8 px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
              filterMode === "occupied"
                ? "bg-[#1D725E] text-white"
                : "bg-white border border-[#E9ECEA] text-[#55605C] hover:bg-[#F7F8F7]"
            }`}
          >
            Có khách ({occupiedCount})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode("empty")}
            className={`h-8 px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
              filterMode === "empty"
                ? "bg-[#1D725E] text-white"
                : "bg-white border border-[#E9ECEA] text-[#55605C] hover:bg-[#F7F8F7]"
            }`}
          >
            Đang trống ({emptyCount})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode("inactive")}
            className={`h-8 px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
              filterMode === "inactive"
                ? "bg-[#1D725E] text-white"
                : "bg-white border border-[#E9ECEA] text-[#55605C] hover:bg-[#F7F8F7]"
            }`}
          >
            Ngưng dùng ({tables.filter((t) => !t.active).length})
          </button>
        </div>
      </div>

      {/* Thông báo lỗi mở phiên bàn */}
      {openSessionError && (
        <div
          role="alert"
          className="p-3 bg-[#FEF3F2] border border-[#FECDCA] rounded-xl text-xs text-[#912018] flex items-center justify-between gap-2 animate-in fade-in"
        >
          <span>{openSessionError.message}</span>
          <button
            type="button"
            onClick={() => setOpenSessionError(null)}
            className="text-[#912018] hover:underline font-semibold shrink-0"
          >
            Đóng
          </button>
        </div>
      )}

      {/* Lỗi nạp dữ liệu */}
      {!isLoading && errorMessage && (
        <OwnerErrorState
          title="Không thể tải sơ đồ bàn"
          description={errorMessage}
          onRetry={onRefresh}
        />
      )}

      {/* Danh sách rỗng */}
      {!isLoading && !errorMessage && tables.length === 0 && (
        <OwnerEmptyState
          title="Chưa có bàn nào trong quán"
          description="Hãy tạo bàn phục vụ đầu tiên để bắt đầu in mã QR và đón khách."
        />
      )}

      {/* Không tìm thấy kết quả theo bộ lọc */}
      {!isLoading &&
        !errorMessage &&
        tables.length > 0 &&
        filteredTables.length === 0 && (
          <div className="p-8 text-center bg-[#F7F8F7] rounded-2xl border border-dashed border-[#E9ECEA] space-y-2">
            <p className="text-xs font-semibold text-[#1D2522]">
              Không có bàn nào phù hợp
            </p>
            <p className="text-xs text-[#727B77]">
              Thử thay đổi từ khóa tìm kiếm hoặc bỏ chọn bộ lọc.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setFilterMode("all");
              }}
              className="mt-2 h-8 px-3 rounded-lg bg-white border border-[#E9ECEA] text-xs font-semibold text-[#1D2522] hover:bg-[#F7F8F7]"
            >
              Đặt lại bộ lọc
            </button>
          </div>
        )}

      {/* 3. Lưới các bàn phục vụ hoặc Skeleton */}
      {isLoading ? (
        <TablesGridSkeleton />
      ) : !errorMessage && filteredTables.length > 0 ? (
        <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 pt-1">
          {filteredTables.map((t) => {
            const isOccupied = t.session !== null;
            const isCheckoutPending = t.session?.status === "checkout_pending";
            const isInactive = !t.active;
            const matchedQr = getActiveTableQr(t.id);
            const isOpening = openingTableId === t.id;
            const isToggling = togglingTableId === t.id;
            const isMenuOpen = openMenuTableId === t.id;

            return (
              <div
                key={t.id}
                className={`relative p-3.5 rounded-2xl border flex flex-col justify-between text-left transition-all ${
                  isInactive
                    ? "bg-[#F7F8F7]/70 border-[#E9ECEA] opacity-75"
                    : isOccupied
                      ? isCheckoutPending
                        ? "bg-[#FEF6EE]/60 border-[#F9DBAF] shadow-xs"
                        : "bg-[#E8F4F0]/60 border-[#35977D] shadow-xs"
                      : "bg-white border-[#E9ECEA] hover:border-[#C6E7DC]"
                }`}
              >
                {/* Phần trên: Tên bàn + Status Badges + Action Dropdown */}
                <div>
                  <div className="flex items-start justify-between gap-1.5 mb-2">
                    <div className="min-w-0">
                      <span className="text-sm font-bold text-[#1D2522] truncate block">
                        {t.label}
                      </span>
                    </div>

                    {/* Menu thao tác phụ của card */}
                    <div className="relative shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenMenuTableId(isMenuOpen ? null : t.id)
                        }
                        className="w-7 h-7 rounded-lg hover:bg-[#F1F3F2] text-[#727B77] hover:text-[#1D2522] flex items-center justify-center transition-colors"
                        aria-label={`Tùy chọn cho ${t.label}`}
                      >
                        <MoreVertical className="w-4 h-4" aria-hidden="true" />
                      </button>

                      {isMenuOpen && (
                        <div
                          className="absolute right-0 top-8 z-20 w-44 bg-white rounded-xl border border-[#E9ECEA] shadow-lg py-1 animate-in fade-in zoom-in-95 duration-150 text-xs"
                          role="menu"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuTableId(null);
                              setTableToEdit(t);
                            }}
                            className="w-full px-3 py-2 text-left hover:bg-[#F7F8F7] text-[#1D2522] flex items-center gap-2"
                            role="menuitem"
                          >
                            <Edit2
                              className="w-3.5 h-3.5 text-[#727B77]"
                              aria-hidden="true"
                            />
                            <span>Đổi tên bàn</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuTableId(null);
                              setSelectedTableForQr(t);
                            }}
                            className="w-full px-3 py-2 text-left hover:bg-[#F7F8F7] text-[#1D2522] flex items-center gap-2"
                            role="menuitem"
                          >
                            <QrCode
                              className="w-3.5 h-3.5 text-[#35977D]"
                              aria-hidden="true"
                            />
                            <span>Mã QR bàn</span>
                          </button>

                          <div className="my-1 border-t border-[#E9ECEA]" />

                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuTableId(null);
                              handleToggleTableActive(t);
                            }}
                            disabled={isToggling || isOccupied}
                            className={`w-full px-3 py-2 text-left flex items-center gap-2 ${
                              isOccupied
                                ? "text-[#A0A8A5] cursor-not-allowed"
                                : t.active
                                  ? "text-[#B42318] hover:bg-[#FEF3F2]"
                                  : "text-[#1D725E] hover:bg-[#E8F4F0]"
                            }`}
                            role="menuitem"
                          >
                            <Power className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>
                              {isToggling
                                ? "Đang xử lý..."
                                : t.active
                                  ? "Ngưng dùng bàn"
                                  : "Bật dùng lại"}
                            </span>
                          </button>

                          {/* Hỗ trợ chuyển thiết bị (Exclusive Session Recovery) */}
                          {onTransferDevice && isOccupied && (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuTableId(null);
                                setTransferDeviceError(null);
                                setTransferChallenge("");
                                setTransferReason(
                                  "Khách đổi thiết bị / hết pin",
                                );
                                setTransferConfirmed(false);
                                setTableToTransfer(t);
                              }}
                              className="w-full px-3 py-2 text-left text-xs text-[#1D725E] hover:bg-[#E8F4F0] flex items-center gap-2"
                              role="menuitem"
                            >
                              <RefreshCw
                                className="w-3.5 h-3.5"
                                aria-hidden="true"
                              />
                              <span>Hỗ trợ chuyển thiết bị</span>
                            </button>
                          )}

                          <div className="my-1 border-t border-[#E9ECEA]" />

                          {/* Xóa bàn trống (HF01) */}
                          {(() => {
                            const canDeleteTable =
                              !isOccupied &&
                              (t as { canDelete?: boolean }).canDelete !==
                                false;
                            return (
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuTableId(null);
                                  setDeleteTableError(null);
                                  setTableToDelete(t);
                                }}
                                disabled={!canDeleteTable}
                                title={
                                  isOccupied
                                    ? "Không thể xóa bàn đang có khách hoặc phiên hoạt động"
                                    : (t as { canDelete?: boolean })
                                          .canDelete === false
                                      ? "Bàn không được phép xóa"
                                      : `Xóa ${t.label}`
                                }
                                className={`w-full px-3 py-2 text-left flex items-center gap-2 ${
                                  !canDeleteTable
                                    ? "text-[#A0A8A5] cursor-not-allowed"
                                    : "text-[#B42318] hover:bg-[#FEF3F2]"
                                }`}
                                role="menuitem"
                              >
                                <Trash2
                                  className="w-3.5 h-3.5"
                                  aria-hidden="true"
                                />
                                <span>Xóa bàn</span>
                              </button>
                            );
                          })()}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Badges trạng thái bàn: Chữ + Icon + Màu (Chuẩn TET I02) */}
                  <div className="flex flex-wrap items-center gap-1.5 mb-3">
                    {isInactive ? (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#F1F3F2] text-[#727B77] flex items-center gap-1">
                        <Power className="w-2.5 h-2.5" />
                        <span>Ngưng dùng</span>
                      </span>
                    ) : isOccupied ? (
                      (t.session as { status?: string } | null)?.status === "closed" ? (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#F1F3F2] text-[#55605C] border border-[#DDE2E0] flex items-center gap-1">
                          <CheckCircle2 className="w-2.5 h-2.5 text-[#727B77]" />
                          <span>Đã đóng / chờ mở phiên</span>
                        </span>
                      ) : isCheckoutPending ? (
                        (t.session as { paymentStatus?: string })?.paymentStatus === "paid" ? (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#FEF6EE] text-[#8A4D00] border border-[#F9DBAF] flex items-center gap-1">
                            <Clock className="w-2.5 h-2.5 text-[#B54708]" />
                            <span>Đã thanh toán · Chờ giải phóng</span>
                          </span>
                        ) : (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#FEE4E2] text-[#B42318] border border-[#FECDCA] flex items-center gap-1 animate-pulse">
                            <Clock className="w-2.5 h-2.5" />
                            <span>Đang thanh toán / Chờ thanh toán</span>
                          </span>
                        )
                      ) : (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#E8F4F0] text-[#1D725E] border border-[#C6E7DC] flex items-center gap-1">
                          <UtensilsCrossed className="w-2.5 h-2.5" />
                          <span>
                            {t.session?.orderCount && t.session.orderCount > 0
                              ? `Đang phục vụ (${t.session.orderCount} món)`
                              : "Đang phục vụ · Có khách (0 món)"}
                          </span>
                        </span>
                      )
                    ) : (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#F7F8F7] text-[#727B77] border border-[#E9ECEA] flex items-center gap-1">
                        <UtensilsCrossed className="w-2.5 h-2.5 text-[#A0A8A5]" />
                        <span>Trống / chưa có đơn</span>
                      </span>
                    )}

                    {/* QR badge */}
                    {matchedQr ? (
                      <span className="text-[10px] font-medium text-[#727B77] flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#35977D]" />
                        <span>QR active</span>
                      </span>
                    ) : (
                      <span className="text-[10px] font-medium text-[#B42318] flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#FDA29B]" />
                        <span>Chưa có QR</span>
                      </span>
                    )}
                  </div>
                </div>

                {/* Phần dưới: Nút CTA hành động nhanh */}
                <div className="pt-2 border-t border-[#E9ECEA]/60 space-y-2">
                  {/* Nếu bàn có khách: Hiển thị tổng tiền tạm tính */}
                  {isOccupied && (
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#727B77]">Tạm tính:</span>
                      <span className="font-bold text-[#1D2522]">
                        {(t.session?.totalVnd ?? 0).toLocaleString("vi-VN")} đ
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-1.5">
                    {/* Nút Xem QR */}
                    <button
                      type="button"
                      onClick={() => setSelectedTableForQr(t)}
                      className="h-9 sm:h-10 min-h-[36px] px-2.5 rounded-xl border border-[#E9ECEA] bg-white hover:bg-[#F7F8F7] text-xs font-semibold text-[#1D2522] flex items-center justify-center gap-1.5 transition-colors shadow-2xs"
                      title="Xem mã QR dán bàn"
                    >
                      <QrCode
                        className="w-3.5 h-3.5 text-[#35977D]"
                        aria-hidden="true"
                      />
                      <span>Xem QR</span>
                    </button>

                    {/* Nút Mở phiên hoặc Xem chi tiết bàn */}
                    {isOccupied ? (
                      <button
                        type="button"
                        onClick={() => handleOpenTableDetail(t)}
                        className="h-9 sm:h-10 min-h-[36px] px-2.5 rounded-xl bg-[#E8F4F0] hover:bg-[#D3EDE4] text-xs font-bold text-[#1D725E] flex items-center justify-center gap-1.5 transition-colors shadow-2xs"
                      >
                        <span>Chi tiết</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleOpenTableSession(t)}
                        disabled={isOpening || isInactive}
                        className={`h-9 sm:h-10 min-h-[36px] px-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                          isInactive
                            ? "bg-[#E9ECEA] text-[#A0A8A5] cursor-not-allowed"
                            : isOpening
                              ? "bg-[#1D725E]/70 text-white cursor-wait"
                              : "bg-[#1D725E] hover:bg-[#165B4B] text-white shadow-2xs"
                        }`}
                        title="Mở phiên bàn mới và nhận mã phiên 6 số"
                      >
                        {isOpening ? (
                          <Loader2
                            className="w-3.5 h-3.5 animate-spin"
                            aria-hidden="true"
                          />
                        ) : (
                          <>
                            <KeyRound
                              className="w-3.5 h-3.5"
                              aria-hidden="true"
                            />
                            <span>Mở phiên</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {/* =====================================================================
          HỘP THOẠI MODAL (Add / Edit / QR / Session Detail)
         ===================================================================== */}
      {/* Modal Thêm bàn */}
      {isAddOpen && (
        <AddEditTableDialog
          isOpen={isAddOpen}
          mode="create"
          onClose={() => setIsAddOpen(false)}
          onSuccess={(created, qrPath) => {
            onTableCreated?.(created, qrPath);
          }}
          onViewQr={(tbl) => setSelectedTableForQr(tbl)}
        />
      )}

      {/* Modal Sửa nhãn bàn */}
      {tableToEdit && (
        <AddEditTableDialog
          isOpen={Boolean(tableToEdit)}
          mode="edit"
          tableToEdit={tableToEdit}
          onClose={() => setTableToEdit(null)}
          onSuccess={(updated) => {
            onTableUpdated?.(updated);
          }}
        />
      )}

      {/* Modal Xem / Tải / In mã QR của bàn */}
      {selectedTableForQr && (
        <TableQrModal
          table={selectedTableForQr}
          qrCode={
            getActiveTableQr(selectedTableForQr.id) ?? selectedTableForQr.qr
          }
          storeName={storeName}
          isOpen={Boolean(selectedTableForQr)}
          onClose={() => setSelectedTableForQr(null)}
          onQrRotated={(newQr) => {
            setSelectedTableForQr((prev) =>
              prev ? { ...prev, qr: newQr } : null,
            );
            onTableUpdated?.({
              ...selectedTableForQr,
              qr: newQr,
            });
            onRefresh?.();
          }}
        />
      )}

      {/* Modal Mở phiên bàn thành công (R12 Private Result) */}
      {openedSessionView && (
        <TableSessionOpenedDialog
          openedView={openedSessionView}
          qrCode={getActiveTableQr(openedSessionView.table.id)}
          onClose={() => setOpenedSessionView(null)}
        />
      )}

      {/* Sheet Chi tiết phiên bàn & Hóa đơn chốt tiền (Phase 5) */}
      {selectedTableForDetail && (
        <TableBillSettlementSheet
          isOpen={Boolean(selectedTableForDetail)}
          table={selectedTableForDetail}
          bill={tableBill}
          isLoadingBill={isLoadingTableBill}
          billErrorMessage={tableBillError}
          onRefreshBill={async () => {
            if (selectedTableForDetail?.session) {
              setIsLoadingTableBill(true);
              try {
                const b = onFetchTableBill
                  ? await onFetchTableBill(
                      selectedTableForDetail.id,
                      selectedTableForDetail.session.id,
                    )
                  : await fetchOwnerSessionBill(
                      selectedTableForDetail.session.id,
                    );
                setTableBill(b);
              } catch (err) {
                setTableBillError(
                  err instanceof Error ? err.message : "Lỗi tải lại hóa đơn.",
                );
              } finally {
                setIsLoadingTableBill(false);
              }
            } else {
              onRefresh?.();
            }
          }}
          qrCode={
            getActiveTableQr(selectedTableForDetail.id) ??
            (selectedTableForDetail.qr?.active !== false &&
            !selectedTableForDetail.qr?.retiredAt
              ? selectedTableForDetail.qr
              : null)
          }
          onClose={() => {
            setSelectedTableForDetail(null);
            setTableBill(null);
            setTableBillError(null);
          }}
          onBeginCheckout={
            onBeginTableCheckout ||
            (async (
              sessionId,
              expectedVersion,
              expectedBillVersion,
              requestId,
            ) => {
              const res = await settleOwnerSession(sessionId, {
                requestId: requestId || crypto.randomUUID(),
                action: "begin_checkout",
                expectedVersion: Number(expectedVersion),
                expectedBillVersion: String(expectedBillVersion || ""),
              });
              return res.bill;
            })
          }
          onCancelCheckout={
            onCancelTableCheckout ||
            (async (sessionId, expectedVersion, requestId) => {
              const res = await settleOwnerSession(sessionId, {
                requestId: requestId || crypto.randomUUID(),
                action: "cancel_checkout",
                expectedVersion: Number(expectedVersion),
              });
              return res.bill;
            })
          }
          onConfirmSettlement={
            onConfirmTableSettlement ||
            (async (
              sessionId,
              expectedVersion,
              paymentMethod,
              expectedBillVersion,
              requestId,
            ) => {
              const res = await settleOwnerSession(sessionId, {
                requestId: requestId || crypto.randomUUID(),
                action: "confirm_received",
                expectedVersion: Number(expectedVersion),
                expectedBillVersion: String(expectedBillVersion || ""),
                paymentMethod,
                receivedConfirmed: true,
              });
              return res.bill;
            })
          }
          onCloseSession={
            onCloseTableSession ||
            (async (sessionId, expectedVersion, requestId) => {
              const res = await settleOwnerSession(sessionId, {
                requestId: requestId || crypto.randomUUID(),
                action: "close",
                expectedVersion: Number(expectedVersion),
                confirm: true,
              });
              return res.bill;
            })
          }
          onNavigateToOrders={onNavigateToOrders}
          onRevealPin={onRevealTablePin}
          onRotatePin={onRotateTablePin}
          onMigrateLegacyPin={onMigrateLegacyTablePin}
          onSessionUpdated={(tableId, pinView) => {
            const targetTable = tables.find((t) => t.id === tableId);
            if (targetTable && targetTable.session) {
              onTableUpdated?.({
                ...targetTable,
                session: {
                  ...targetTable.session,
                  version: pinView.sessionVersion,
                  pinState: "active",
                },
              });
            }
            onRefresh?.();
          }}
          onTableSessionClosed={(tableId) => {
            const targetTable = tables.find((t) => t.id === tableId);
            if (targetTable) {
              onTableUpdated?.({
                ...targetTable,
                session: null,
              });
            }
            onRefresh?.();
          }}
        />
      )}

      {/* Dialog xác nhận Xóa bàn trống (AlertDialog) */}
      {tableToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-table-title"
          aria-describedby="delete-table-desc"
        >
          <div
            className="fixed inset-0 -z-10"
            onClick={() => !isDeletingTable && setTableToDelete(null)}
            aria-hidden="true"
          />
          <div className="w-full max-w-md bg-white rounded-2xl border border-[#E9ECEA] shadow-xl p-5 sm:p-6 space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#FEF3F2] border border-[#FECDCA] flex items-center justify-center flex-shrink-0">
                <Trash2 className="w-5 h-5 text-[#B42318]" aria-hidden="true" />
              </div>
              <div>
                <h3
                  id="delete-table-title"
                  className="text-base font-bold text-[#1D2522]"
                >
                  Bạn muốn xóa {tableToDelete.label}?
                </h3>
                <p className="text-xs text-[#727B77]">
                  Hành động này sẽ xóa bàn khỏi hệ thống
                </p>
              </div>
            </div>

            <div
              id="delete-table-desc"
              className="space-y-2 text-xs text-[#55605C] bg-[#F7F8F7] p-3 rounded-xl border border-[#E9ECEA]"
            >
              <p>
                Mã QR của <strong>{tableToDelete.label}</strong> sẽ ngừng hoạt
                động. Khách hàng sẽ không thể quét mã để xem menu hoặc đặt món
                nữa.
              </p>
              <p className="text-[11px] text-[#727B77]">
                Lịch sử các đơn hàng cũ và hóa đơn liên quan đến bàn này vẫn
                được lưu trữ nguyên vẹn để đối soát.
              </p>
            </div>

            {deleteTableError && (
              <div className="p-3 rounded-xl bg-[#FEF3F2] border border-[#FECDCA] flex items-start gap-2 text-xs text-[#912018]">
                <AlertCircle
                  className="w-4 h-4 text-[#B42318] flex-shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>{deleteTableError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={isDeletingTable}
                onClick={() => setTableToDelete(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#F1F3F2] hover:bg-[#E9ECEA] text-[#55605C] transition-colors focus:outline-none focus:ring-2 focus:ring-[#35977D]"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={isDeletingTable}
                onClick={handleConfirmDeleteTable}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-[#B42318] hover:bg-[#912018] text-white flex items-center gap-1.5 transition-colors shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#B42318] disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isDeletingTable ? (
                  <>
                    <Loader2
                      className="w-3.5 h-3.5 animate-spin"
                      aria-hidden="true"
                    />
                    <span>Đang xóa...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Xóa bàn</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Hỗ trợ chuyển thiết bị (Exclusive Session Recovery) */}
      {tableToTransfer && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-dialog-backdrop-in"
          role="dialog"
          aria-modal="true"
          aria-labelledby="transfer-device-title"
          aria-describedby="transfer-device-desc"
        >
          <div
            className="w-full max-w-md bg-white rounded-3xl p-6 shadow-xl border border-[#E9ECEA] space-y-4 animate-dialog-card-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#E8F4F0] text-[#1D725E] flex items-center justify-center shrink-0 shadow-xs">
                <RefreshCw className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h3
                  id="transfer-device-title"
                  className="text-base font-bold text-[#1D2522]"
                >
                  Chuyển thiết bị cho {tableToTransfer.label}
                </h3>
                <p className="text-xs text-[#727B77]">
                  Hỗ trợ khi khách bị mất kết nối, đổi điện thoại hoặc hết pin
                </p>
              </div>
            </div>

            <div
              id="transfer-device-desc"
              className="space-y-2 text-xs text-[#55605C] bg-[#F7F8F7] p-3.5 rounded-2xl border border-[#E9ECEA]"
            >
              <p className="font-semibold text-[#1D2522]">
                Khi xác nhận chuyển thiết bị:
              </p>
              <ul className="space-y-1.5 list-disc list-inside text-[#55605C]">
                <li>
                  Quyền gọi món của thiết bị cũ sẽ bị{" "}
                  <strong>thu hồi ngay lập tức</strong>.
                </li>
                <li>
                  Thiết bị mới sau khi quét QR / nhập mã PIN sẽ trở thành thiết
                  bị đại diện mới của bàn.
                </li>
                <li>
                  Toàn bộ các món ăn và lượt gọi trước đó vẫn được lưu giữ an
                  toàn trong hóa đơn bàn.
                </li>
              </ul>
            </div>

            <div className="space-y-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="transfer-challenge-input"
                    className="block text-xs font-semibold text-[#1D2522]"
                  >
                    Mã ghép đôi khách hàng (Bắt buộc, 43 ký tự)
                  </label>
                  <span
                    className={`text-[11px] font-mono ${transferChallenge.trim().length === 43 ? "text-[#1D725E] font-bold" : "text-[#727B77]"}`}
                  >
                    {transferChallenge.trim().length}/43
                  </span>
                </div>
                <input
                  id="transfer-challenge-input"
                  type="text"
                  value={transferChallenge}
                  onChange={(e) => setTransferChallenge(e.target.value.trim())}
                  placeholder="Dán hoặc nhập chính xác mã 43 ký tự do khách cung cấp..."
                  className="w-full px-3 py-2 rounded-xl border border-[#E9ECEA] bg-white text-xs font-mono tracking-wider text-[#1D2522] focus:outline-none focus:ring-2 focus:ring-[#35977D]"
                />
                <p className="text-[11px] text-[#727B77]">
                  Mã hiển thị trên màn hình &quot;Nhờ quán hỗ trợ&quot; của
                  thiết bị khách mới.
                </p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="transfer-reason-input"
                  className="block text-xs font-semibold text-[#1D2522]"
                >
                  Lý do chuyển thiết bị (Bắt buộc, 5–500 ký tự)
                </label>
                <input
                  id="transfer-reason-input"
                  type="text"
                  value={transferReason}
                  onChange={(e) => setTransferReason(e.target.value)}
                  placeholder="Ví dụ: Khách đổi điện thoại, máy cũ hết pin..."
                  maxLength={500}
                  className="w-full px-3 py-2 rounded-xl border border-[#E9ECEA] bg-white text-xs text-[#1D2522] focus:outline-none focus:ring-2 focus:ring-[#35977D]"
                />
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#F7F8F7] border border-[#E9ECEA] cursor-pointer hover:bg-[#F2F4F3] transition-colors">
                <input
                  type="checkbox"
                  checked={transferConfirmed}
                  onChange={(e) => setTransferConfirmed(e.target.checked)}
                  className="mt-0.5 rounded text-[#1D725E] focus:ring-[#1D725E]"
                />
                <span className="text-xs text-[#55605C] leading-relaxed">
                  Tôi xác nhận đã đối chiếu trực tiếp với khách tại bàn và đồng
                  ý chuyển quyền đại diện cho thiết bị mới.
                </span>
              </label>
            </div>

            {transferDeviceError && (
              <div className="p-3 rounded-xl bg-[#FEF3F2] border border-[#FECDCA] flex items-start gap-2 text-xs text-[#912018]">
                <AlertCircle
                  className="w-4 h-4 text-[#B42318] flex-shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>{transferDeviceError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={isTransferringDevice}
                onClick={() => setTableToTransfer(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#F1F3F2] hover:bg-[#E9ECEA] text-[#55605C] transition-colors focus:outline-none focus:ring-2 focus:ring-[#35977D]"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={isTransferringDevice}
                onClick={handleConfirmTransferDevice}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-[#1D725E] hover:bg-[#165B4B] text-white flex items-center gap-1.5 transition-colors shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#1D725E] disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isTransferringDevice ? (
                  <>
                    <Loader2
                      className="w-3.5 h-3.5 animate-spin"
                      aria-hidden="true"
                    />
                    <span>Đang chuyển...</span>
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Xác nhận chuyển thiết bị</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Thông báo Toast nổi Sonner-style */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-2xl shadow-xl text-xs font-semibold tracking-wide border animate-in slide-in-from-bottom-2 duration-200 ${
            toast.type === "success"
              ? "bg-[#1D2522] text-white border-[#35977D]/40"
              : toast.type === "error"
                ? "bg-[#B42318] text-white border-[#FECDCA]/40"
                : "bg-[#1D2522] text-white border-[#E9ECEA]"
          }`}
        >
          {toast.type === "success" ? (
            <CheckCircle2
              className="w-4 h-4 text-[#35977D] shrink-0"
              aria-hidden="true"
            />
          ) : (
            <AlertCircle
              className="w-4 h-4 text-white shrink-0"
              aria-hidden="true"
            />
          )}
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="ml-2 text-white/70 hover:text-white"
            aria-label="Đóng thông báo"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
};
