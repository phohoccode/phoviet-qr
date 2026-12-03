import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Plus,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import type { OwnerTable, OwnerQrCode } from "@/types/contracts/table-qr";
import type {
  TableBillView,
  TablePaymentMethod,
} from "../../customer/bill/types";
import type { StoreBankTransferSettingsView } from "@/lib/validations/bank-transfer-settings";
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
import { useTableManagementLifecycle } from "./use-table-management-lifecycle";
import { useOwnerTableBill } from "./use-owner-table-bill";
import { useOwnerTableCommands } from "./use-owner-table-commands";
import { useOwnerTableRecovery } from "./use-owner-table-recovery";
import { Badge, Input, Toast, useToastState } from "@/components/ui";

import { TableQrModal } from "./TableQrModal";
import { TableBillSettlementSheet } from "./TableBillSettlementSheet";
import { TableReceiptPrintView } from "./TableReceiptPrintView";
import { useReceiptPrintSettings } from "./use-receipt-print-settings";
import type { PrintableReceiptData } from "./receipt-view-model";
import { AddEditTableDialog } from "./AddEditTableDialog";
import { TableSessionOpenedDialog } from "../TableSessionDialog";
import { DeleteTableDialog } from "./DeleteTableDialog";
import { TransferTableDeviceDialog } from "./TransferTableDeviceDialog";
import { CloseEmptySessionDialog } from "./CloseEmptySessionDialog";
import { OwnerAddTableOrderDrawer } from "./OwnerAddTableOrderDrawer";
import type { OwnerAddTableOrderResult } from "@/lib/validations/owner-table-orders";

export interface TableManagementViewProps {
  tables: OwnerTable[];
  qrCodes: OwnerQrCode[];
  storeName?: string;
  receiptFooter?: string | null;
  isLoading?: boolean;
  isRefreshing?: boolean;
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
  bankTransferSettings?: StoreBankTransferSettingsView | null;
  onNavigateToSettings?: () => void;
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
  storeName = "ĐẶT MÓN QR",
  receiptFooter,
  isLoading = false,
  isRefreshing = false,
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
  bankTransferSettings,
  onNavigateToSettings,
  onTransferDevice,
  onEndEmptySession,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [filterMode, setFilterMode] = useState<TableFilterMode>("all");
  const { settings: receiptPrintSettings } = useReceiptPrintSettings();
  const [printableReceipt, setPrintableReceipt] = useState<{
    data: PrintableReceiptData;
    token: number;
  } | null>(null);
  const printTokenRef = useRef(0);

  const handlePrintReceipt = (data: PrintableReceiptData) => {
    printTokenRef.current += 1;
    setPrintableReceipt({ data, token: printTokenRef.current });
  };

  useEffect(() => {
    if (!printableReceipt) return;
    document.body.setAttribute("data-print-mode", "receipt");

    const paperSize = receiptPrintSettings.paperSize;
    const paperWidthMm = paperSize === "k58" ? 58 : 80;
    const styleEl = document.createElement("style");
    styleEl.id = "receipt-page-style";
    document.head.appendChild(styleEl);

    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      document.body.removeAttribute("data-print-mode");
      styleEl.remove();
    };
    const handleAfterPrint = () => cleanup();
    window.addEventListener("afterprint", handleAfterPrint);
    const rafId = window.requestAnimationFrame(() => {
      const receiptEl = document.getElementById("receipt-printable-area");
      let pageHeightMm = 120;
      if (receiptEl) {
        const prevStyle = receiptEl.getAttribute("style");
        receiptEl.style.display = "block";
        receiptEl.style.position = "fixed";
        receiptEl.style.left = "-9999px";
        receiptEl.style.top = "0";
        receiptEl.style.width = `${paperWidthMm}mm`;
        receiptEl.style.padding =
          paperSize === "k58" ? "2.5mm 3mm" : "3.5mm 4mm";
        receiptEl.style.boxSizing = "border-box";
        const measuredPx = receiptEl.getBoundingClientRect().height;
        if (prevStyle === null) {
          receiptEl.removeAttribute("style");
        } else {
          receiptEl.setAttribute("style", prevStyle);
        }
        if (measuredPx > 0) {
          pageHeightMm = Math.max(60, Math.ceil((measuredPx * 25.4) / 96) + 4);
        }
      }
      styleEl.textContent = `@page { size: ${paperWidthMm}mm ${pageHeightMm}mm; margin: 0; }`;
      window.print();
    });
    const fallbackTimer = window.setTimeout(cleanup, 60000);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(fallbackTimer);
      window.removeEventListener("afterprint", handleAfterPrint);
      cleanup();
    };
  }, [printableReceipt, receiptPrintSettings.paperSize]);

  // Modals state
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [tableToEdit, setTableToEdit] = useState<OwnerTable | null>(null);
  const [selectedTableForQr, setSelectedTableForQr] =
    useState<OwnerTable | null>(null);
  const [tableToAddOrder, setTableToAddOrder] = useState<OwnerTable | null>(
    null,
  );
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
    isSessionClosedLocally,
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

  const { toast, showToast, setToast, dismissToast } = useToastState();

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
    togglingTableId,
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

  const handleOpenAddOrderForTable = async (table: OwnerTable) => {
    setOpenMenuTableId(null);
    if (table.session?.status === "open") {
      setTableToAddOrder(table);
      return;
    }
    if (!table.session && table.active) {
      const opened = await handleOpenTableSession(table, { openModal: false });
      if (opened?.session?.status === "open") {
        setTableToAddOrder(opened);
      }
    }
  };

  const handleOwnerOrderAdded = (result: OwnerAddTableOrderResult) => {
    const targetTable = tableToAddOrder;
    setTableToAddOrder(null);

    if (targetTable) {
      const nextSession = {
        ...(targetTable.session ?? {}),
        id: result.bill.session.id,
        status: result.bill.session.status,
        openedAt: result.bill.session.openedAt,
        closedAt: result.bill.session.closedAt,
        orderCount: result.bill.session.orderCount,
        totalVnd: result.bill.session.totalVnd,
        paymentStatus: result.bill.session.paymentStatus,
        version: result.bill.session.version,
        pinState: result.bill.session.pinState,
      };
      const updatedTable: OwnerTable = {
        ...targetTable,
        session: nextSession,
      };
      onTableUpdated?.(updatedTable);
      if (selectedTableForDetail?.id === targetTable.id) {
        setSelectedTableForDetail(updatedTable);
        setTableBill(result.bill);
        setTableBillError(null);
      }
    }

    onRefresh?.();
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("owner:refresh-orders"));
    }

    const modeLabel =
      result.order.status === "completed"
        ? "đã cộng vào hóa đơn bàn"
        : "đã gửi xuống bếp KDS";
    showToast(
      "success",
      `Đã thêm ${result.order.itemCount} món vào ${result.bill.table.label}`,
      `Phiếu #${result.order.ticketNo} · ${modeLabel}`,
    );
  };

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
    onRefreshBill: refreshBill,
    isSessionClosedLocally,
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

  const showInitialSkeleton = isLoading && tables.length === 0;
  const isRefreshPending = isLoading || isRefreshing;

  return (
    <div className="flex-1 h-full min-h-0 overflow-hidden flex flex-col gap-3 sm:gap-4">
      {/* 1. Header chính: Tiêu đề + Thống kê + CTA Thêm bàn */}
      <div className="shrink-0 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-lg md:text-xl font-bold tracking-tight text-slate-900">
              Quản lý bàn
            </h3>
            <Badge variant="neutral" size="sm" className="tabular-nums">
              {tables.length} bàn
            </Badge>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Quản lý nhãn bàn, xem và tải mã QR công khai, mở phiên phục vụ
            khách.
          </p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={isRefreshPending}
              aria-label="Làm mới danh sách bàn"
              className="h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700 flex items-center gap-2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35977D]"
            >
              <RefreshCw
                className={`w-4 h-4 text-[#35977D] ${isRefreshPending ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span>Làm mới</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsAddOpen(true)}
            className="flex-1 sm:flex-none h-10 px-4 rounded-xl bg-[#35977D] hover:bg-[#2B836B] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-all shadow-none active:scale-[0.99] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35977D]"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Thêm bàn</span>
          </button>
        </div>
      </div>

      {/* 2. Thanh công cụ tìm kiếm và lọc trạng thái bàn */}
      <div className="shrink-0 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 min-w-0">
        {/* Tìm kiếm */}
        <Input
          type="text"
          containerClassName="flex-1 w-full sm:max-w-sm min-w-0"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Tìm theo tên bàn..."
          aria-label="Tìm theo tên bàn"
          leftIcon={<Search className="w-4 h-4" aria-hidden="true" />}
          rightIcon={
            searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="w-6 h-6 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-all"
                title="Xóa từ khóa"
                aria-label="Xóa tìm kiếm"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : undefined
          }
        />

        {/* Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5 min-w-0 max-w-full">
          <button
            type="button"
            onClick={() => setFilterMode("all")}
            className={`h-9 sm:h-10 px-3 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors tabular-nums ${
              filterMode === "all"
                ? "bg-[#35977D] text-white shadow-none"
                : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
            }`}
          >
            Tất cả ({tables.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode("occupied")}
            className={`h-9 sm:h-10 px-3 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors tabular-nums ${
              filterMode === "occupied"
                ? "bg-[#35977D] text-white shadow-none"
                : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
            }`}
          >
            Có khách ({occupiedCount})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode("empty")}
            className={`h-9 sm:h-10 px-3 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors tabular-nums ${
              filterMode === "empty"
                ? "bg-[#35977D] text-white shadow-none"
                : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
            }`}
          >
            Đang trống ({emptyCount})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode("inactive")}
            className={`h-9 sm:h-10 px-3 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors tabular-nums ${
              filterMode === "inactive"
                ? "bg-[#35977D] text-white shadow-none"
                : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
            }`}
          >
            Ngưng dùng ({inactiveCount})
          </button>
        </div>
      </div>

      {/* 3. Vùng cuộn riêng cho danh sách thẻ bàn & trạng thái nạp */}
      <div className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden overscroll-x-none pr-1 pb-4 custom-scrollbar">
        {/* Lỗi nạp dữ liệu */}
        {!showInitialSkeleton && errorMessage && tables.length === 0 && (
          <OwnerErrorState
            title="Không thể tải sơ đồ bàn"
            description={errorMessage}
            onRetry={onRefresh}
          />
        )}

        {!showInitialSkeleton && errorMessage && tables.length > 0 && (
          <div
            role="alert"
            className="mb-3 p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-600 flex items-center justify-between gap-2"
          >
            <span>{errorMessage}</span>
            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                className="text-rose-700 hover:underline font-semibold shrink-0"
              >
                Thử lại
              </button>
            )}
          </div>
        )}

        {/* Danh sách rỗng */}
        {!showInitialSkeleton && !errorMessage && tables.length === 0 && (
          <OwnerEmptyState
            title="Chưa có bàn nào trong quán"
            description="Hãy tạo bàn phục vụ đầu tiên để bắt đầu in mã QR và đón khách."
          />
        )}

        {/* Không tìm thấy kết quả theo bộ lọc */}
        {!showInitialSkeleton &&
          tables.length > 0 &&
          filteredTables.length === 0 && (
            <div className="p-8 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200 space-y-2">
              <p className="text-xs font-semibold text-slate-900">
                Không có bàn nào phù hợp
              </p>
              <p className="text-xs text-slate-500">
                Thử thay đổi từ khóa tìm kiếm hoặc bỏ chọn bộ lọc.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setFilterMode("all");
                }}
                className="mt-2 h-8 px-3 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Đặt lại bộ lọc
              </button>
            </div>
          )}

        {/* Lưới các bàn phục vụ hoặc Skeleton (chỉ hiện skeleton khi chưa có dữ liệu bàn ban đầu) */}
        {showInitialSkeleton ? (
          <TablesGridSkeleton />
        ) : filteredTables.length > 0 ? (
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
            onOpenSession={(t) => void handleOpenTableSession(t)}
            onAddOrder={(t) => void handleOpenAddOrderForTable(t)}
          />
        ) : null}
      </div>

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
          bankTransferSettings={bankTransferSettings}
          onNavigateToSettings={onNavigateToSettings}
          onPrintReceipt={handlePrintReceipt}
          onOpenAddOrder={() => void handleOpenAddOrderForTable(selectedTableForDetail)}
          onRevealPin={onRevealTablePin}
          onRotatePin={onRotateTablePin}
          onMigrateLegacyPin={onMigrateLegacyTablePin}
          onEndEmptySession={onEndEmptySession || endEmptySession}
          onSessionUpdated={sessionUpdated}
          onTableSessionClosed={tableSessionClosed}
          onNotify={showToast}
        />
      )}

      {/* Drawer Chủ quán thêm món hộ vào bàn đang mở */}
      {tableToAddOrder && tableToAddOrder.session && (
        <OwnerAddTableOrderDrawer
          key={`${tableToAddOrder.id}:${tableToAddOrder.session.id}`}
          isOpen={Boolean(tableToAddOrder)}
          table={tableToAddOrder}
          sessionId={tableToAddOrder.session.id}
          onClose={() => setTableToAddOrder(null)}
          onOrderAdded={handleOwnerOrderAdded}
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

      {/* Thông báo Toast nổi chuẩn iOS Dynamic Island */}
      <Toast toast={toast} onDismiss={dismissToast} />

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

      {/* Mẫu in nhiệt hóa đơn / phiếu tạm tính K80 & K58 (portal trực tiếp vào body để trang in co vừa đúng nội dung) */}
      {printableReceipt &&
        typeof document !== "undefined" &&
        createPortal(
          <TableReceiptPrintView
            receipt={printableReceipt.data}
            storeName={storeName}
            receiptFooter={receiptFooter}
            paperSize={receiptPrintSettings.paperSize}
          />,
          document.body,
        )}
    </div>
  );
};
