import React, { useCallback, useState, useRef, useEffect } from "react";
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
  AlertTriangle,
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
import {
  canDeleteOwnerTable,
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
import {
  getTableAuthoritativeStatus,
  getTableStatusBadgeConfig,
} from "./table-lifecycle-view-model";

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
        <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 pt-1">
          {filteredTables.map((t) => {
            const isOccupied = t.session !== null;
            const isInactive = !t.active;
            const matchedQr = resolveActiveTableQr(t.id);
            const isOpening = openingTableId === t.id;
            const isToggling = togglingTableId === t.id;
            const isMenuOpen = openMenuTableId === t.id;
            const authStatus = getTableAuthoritativeStatus(t);
            const badgeConfig = getTableStatusBadgeConfig(
              authStatus,
              t.session?.orderCount,
            );

            return (
              <div
                key={t.id}
                className={`relative p-3.5 rounded-2xl border flex flex-col justify-between text-left transition-all ${badgeConfig.cardBgClass} ${badgeConfig.cardBorderClass}`}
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

                          {/* Kết thúc phiên trống / hết hạn (Lifecycle Fix01) */}
                          {badgeConfig.canEndEmptySession && (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuTableId(null);
                                setEndEmptySessionError(null);
                                setTableToEndEmptySession(t);
                              }}
                              className="w-full px-3 py-2 text-left text-xs text-[#B54708] hover:bg-[#FFF4ED] flex items-center gap-2"
                              role="menuitem"
                            >
                              <Clock
                                className="w-3.5 h-3.5 text-[#B54708]"
                                aria-hidden="true"
                              />
                              <span>
                                {authStatus === "expired_empty"
                                  ? "Kết thúc phiên hết hạn"
                                  : "Kết thúc phiên trống"}
                              </span>
                            </button>
                          )}

                          <div className="my-1 border-t border-[#E9ECEA]" />

                          {/* Xóa bàn trống (HF01) */}
                          {(() => {
                            const canDeleteTable = canDeleteOwnerTable(t);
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
                                    : "canDelete" in t && t.canDelete === false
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

                  {/* Badges trạng thái bàn: Chữ + Icon + Màu (Authoritative Status) */}
                  <div className="flex flex-wrap items-center gap-1.5 mb-3">
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border flex items-center gap-1 ${badgeConfig.badgeClass} ${badgeConfig.borderClass}`}
                    >
                      {badgeConfig.iconName === "Power" && (
                        <Power className="w-2.5 h-2.5" />
                      )}
                      {badgeConfig.iconName === "UtensilsCrossed" && (
                        <UtensilsCrossed className="w-2.5 h-2.5" />
                      )}
                      {badgeConfig.iconName === "Clock" && (
                        <Clock className="w-2.5 h-2.5" />
                      )}
                      {badgeConfig.iconName === "CheckCircle2" && (
                        <CheckCircle2 className="w-2.5 h-2.5" />
                      )}
                      {badgeConfig.iconName === "AlertTriangle" && (
                        <AlertTriangle className="w-2.5 h-2.5" />
                      )}
                      {badgeConfig.iconName === "AlertCircle" && (
                        <AlertCircle className="w-2.5 h-2.5" />
                      )}
                      <span>{badgeConfig.label}</span>
                    </span>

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
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-dialog-backdrop-in"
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
          <div className="w-full max-w-md bg-white rounded-2xl border border-[#E9ECEA] shadow-xl p-5 sm:p-6 space-y-4 animate-dialog-card-in">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#FEF3F2] border border-[#FECDCA] flex items-center justify-center shrink-0">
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
                  className="w-4 h-4 text-[#B42318] shrink-0 mt-0.5"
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
          onClick={() => !isTransferringDevice && setTableToTransfer(null)}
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

              <label
                className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-all select-none ${
                  transferConfirmed
                    ? "bg-[#E8F4F0]/60 border-[#35977D]"
                    : "bg-[#F7F8F7] border-[#E9ECEA] hover:bg-[#F2F4F3] hover:border-[#C6E7DC]"
                }`}
              >
                <input
                  type="checkbox"
                  checked={transferConfirmed}
                  onChange={(e) => setTransferConfirmed(e.target.checked)}
                  className="qr-checkbox mt-0.5"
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
                  className="w-4 h-4 text-[#B42318] shrink-0 mt-0.5"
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
