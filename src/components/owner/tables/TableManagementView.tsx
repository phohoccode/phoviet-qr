import { TransferTableDeviceDialog } from "./TransferTableDeviceDialog";
import { DeleteTableDialog } from "./DeleteTableDialog";
import React, { useCallback, useState, useRef, useEffect } from "react";
import {
  Plus,
  RefreshCw,
  Search,
  AlertCircle,
  CheckCircle2,
  X,
} from "lucide-react";
import type { OwnerTable, OwnerQrCode } from "@/types/contracts/table-qr";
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
import { OwnerTableGrid } from "./OwnerTableGrid";
import {
  filterOwnerTables,
  getActiveTableQr,
  getOwnerTableCounts,
  type TableFilterMode,
} from "./table-management-view-model";
import { CloseEmptySessionDialog } from "./CloseEmptySessionDialog";
import { useTableManagementLifecycle } from "./use-table-management-lifecycle";
import { useOwnerTableBill } from "./use-owner-table-bill";
import { useOwnerTableCommands } from "./use-owner-table-commands";
import { useOwnerTableRecovery } from "./use-owner-table-recovery";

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
  // Lifecycle Fix01: Kết thúc phiên trống / hết hạn an toàn
  onEndEmptySession?: (
    tableId: string,
    sessionId: string,
    version: number,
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
  onEndEmptySession,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [filterMode, setFilterMode] = useState<TableFilterMode>("all");

  // Modals state
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [tableToEdit, setTableToEdit] = useState<OwnerTable | null>(null);
  const [selectedTableForQr, setSelectedTableForQr] =
    useState<OwnerTable | null>(null);
  const resolveActiveTableQr = (tableId?: string | null) =>
    getActiveTableQr(tableId, qrCodes, tables);

  // Phase 5 Hóa đơn bàn state
  const {
    selectedTableForDetail,
    setSelectedTableForDetail,
    tableBill,
    setTableBill,
    isLoadingTableBill,
    tableBillError,
    setTableBillError,
    handleOpenTableDetail,
    refreshBill,
    beginCheckout,
    cancelCheckout,
    confirmSettlement,
    closeSession,
    endEmptySession,
    sessionUpdated,
    tableSessionClosed,
  } = useOwnerTableBill({
    tables,
    resolveActiveTableQr,
    onFetchTableBill,
    onTableUpdated,
    onRefresh,
  });

  // Action Menu dropdown cho từng bàn
  const [openMenuTableId, setOpenMenuTableId] = useState<string | null>(null);

  // Lọc bàn
  const filteredTables = filterOwnerTables(tables, searchQuery, filterMode);

  const [toast, setToast] = useState<{
    type: "success" | "error" | "info";
    message: string;
  } | null>(null);
  const toastTimerRef = useRef<NodeJS.Timeout | null>(null);
  useEffect(
    () => () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    },
    [],
  );

  const showToast = useCallback(
    (type: "success" | "error" | "info", message: string) => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      setToast({ type, message });
      toastTimerRef.current = setTimeout(() => {
        setToast(null);
      }, 4000);
    },
    [setToast],
  );

  const {
    tableToTransfer,
    setTableToTransfer,
    transferChallenge,
    setTransferChallenge,
    transferReason,
    setTransferReason,
    transferConfirmed,
    setTransferConfirmed,
    isTransferringDevice,
    transferDeviceError,
    setTransferDeviceError,
    handleConfirmTransferDevice,
  } = useOwnerTableRecovery({ onTransferDevice, onRefresh, setToast });

  const {
    openingTableId,
    openedSessionView,
    setOpenedSessionView,
    openSessionError,
    setOpenSessionError,
    togglingTableId,
    actionError,
    setActionError,
    tableToDelete,
    setTableToDelete,
    isDeletingTable,
    deleteTableError,
    setDeleteTableError,
    handleConfirmDeleteTable,
    handleOpenTableSession,
    handleToggleTableActive,
  } = useOwnerTableCommands({
    resolveActiveTableQr,
    setOpenMenuTableId,
    showToast,
    onRefresh,
    onTableUpdated,
    onDeleteTable,
    onTableDeleted,
  });

  const {
    tableToEndEmptySession,
    setTableToEndEmptySession,
    isEndingEmptySession,
    endEmptySessionError,
    setEndEmptySessionError,
    handleConfirmEndEmptySession,
  } = useTableManagementLifecycle({
    tables,
    selectedTableForDetail,
    setSelectedTableForDetail,
    setTableBill,
    onRefresh,
    onToast: showToast,
    onTableUpdated,
    onEndEmptySession,
  });

  const {
    occupied: occupiedCount,
    empty: emptyCount,
    inactive: inactiveCount,
  } = getOwnerTableCounts(tables);

  const handleOpenTransferDialog = (table: OwnerTable) => {
    setTransferDeviceError(null);
    setTransferChallenge("");
    setTransferReason("Khách đổi thiết bị / hết pin");
    setTransferConfirmed(false);
    setTableToTransfer(table);
  };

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
              aria-label="Làm mới danh sách bàn"
              className="h-9 px-3 rounded-lg border border-[#E9ECEA] bg-white hover:bg-[#F7F8F7] text-xs font-semibold text-[#1D2522] flex items-center gap-1.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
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
            className="flex-1 sm:flex-none h-9 px-3.5 rounded-lg bg-[#1D725E] hover:bg-[#165B4B] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-all shadow-sm active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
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
          <Search className="w-3.5 h-3.5 text-[#A0A8A5] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm theo tên bàn..."
            className="w-full h-8 pl-8 pr-3 rounded-lg border border-[#E9ECEA] bg-[#F7F8F7] text-xs text-[#1D2522] placeholder:text-[#A0A8A5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#35977D] transition-all"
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
            Ngưng dùng ({inactiveCount})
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
        <OwnerTableGrid
          tables={filteredTables}
          hasActiveQr={(id) => Boolean(resolveActiveTableQr(id))}
          openingTableId={openingTableId}
          togglingTableId={togglingTableId}
          openMenuTableId={openMenuTableId}
          onMenuChange={setOpenMenuTableId}
          onEdit={setTableToEdit}
          onViewQr={setSelectedTableForQr}
          onToggleActive={handleToggleTableActive}
          onTransfer={onTransferDevice ? handleOpenTransferDialog : undefined}
          onEndEmptySession={(table) => {
            setEndEmptySessionError(null);
            setTableToEndEmptySession(table);
          }}
          onDelete={(table) => {
            setDeleteTableError(null);
            setTableToDelete(table);
          }}
          onOpenDetail={handleOpenTableDetail}
          onOpenSession={handleOpenTableSession}
        />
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
            resolveActiveTableQr(selectedTableForQr.id) ?? selectedTableForQr.qr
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
          qrCode={resolveActiveTableQr(openedSessionView.table.id)}
          onClose={() => setOpenedSessionView(null)}
        />
      )}

      {/* Sheet Chi tiết phiên bàn & Hóa đơn chốt tiền (Phase 5) */}
      {selectedTableForDetail && (
        <TableBillSettlementSheet
          key={selectedTableForDetail.id}
          isOpen={Boolean(selectedTableForDetail)}
          table={selectedTableForDetail}
          bill={tableBill}
          isLoadingBill={isLoadingTableBill}
          billErrorMessage={tableBillError}
          onRefreshBill={refreshBill}
          qrCode={
            resolveActiveTableQr(selectedTableForDetail.id) ??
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
          onBeginCheckout={onBeginTableCheckout || beginCheckout}
          onCancelCheckout={onCancelTableCheckout || cancelCheckout}
          onConfirmSettlement={onConfirmTableSettlement || confirmSettlement}
          onCloseSession={onCloseTableSession || closeSession}
          onNavigateToOrders={onNavigateToOrders}
          onRevealPin={onRevealTablePin}
          onRotatePin={onRotateTablePin}
          onMigrateLegacyPin={onMigrateLegacyTablePin}
          onEndEmptySession={onEndEmptySession || endEmptySession}
          onSessionUpdated={sessionUpdated}
          onTableSessionClosed={tableSessionClosed}
        />
      )}

      {/* Dialog xác nhận Xóa bàn trống (AlertDialog) */}
      {tableToDelete && (
        <DeleteTableDialog
          table={tableToDelete}
          isDeletingTable={isDeletingTable}
          deleteTableError={deleteTableError}
          onClose={() => setTableToDelete(null)}
          handleConfirmDeleteTable={handleConfirmDeleteTable}
        />
      )}

      {/* Modal Hỗ trợ chuyển thiết bị (Exclusive Session Recovery) */}
      {tableToTransfer && (
        <TransferTableDeviceDialog
          table={tableToTransfer}
          isTransferringDevice={isTransferringDevice}
          transferChallenge={transferChallenge}
          setTransferChallenge={setTransferChallenge}
          transferReason={transferReason}
          setTransferReason={setTransferReason}
          transferConfirmed={transferConfirmed}
          setTransferConfirmed={setTransferConfirmed}
          transferDeviceError={transferDeviceError}
          onClose={() => setTableToTransfer(null)}
          handleConfirmTransferDevice={handleConfirmTransferDevice}
        />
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
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Dialog xác nhận Kết thúc phiên trống / hết hạn (Lifecycle Fix01) */}
      {tableToEndEmptySession && (
        <CloseEmptySessionDialog
          isOpen={Boolean(tableToEndEmptySession)}
          table={tableToEndEmptySession}
          isSubmitting={isEndingEmptySession}
          errorMessage={endEmptySessionError}
          onClose={() => {
            setTableToEndEmptySession(null);
            setEndEmptySessionError(null);
          }}
          onConfirm={handleConfirmEndEmptySession}
        />
      )}
    </div>
  );
};
