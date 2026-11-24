import {
  AlertCircle, AlertTriangle, CheckCircle2, Clock, Edit2, KeyRound, Loader2,
  MoreVertical, Power, QrCode, RefreshCw, Trash2, UtensilsCrossed,
} from "lucide-react";
import type { OwnerTable } from "@/types/contracts/table-qr";
import { canDeleteOwnerTable } from "./table-management-view-model";
import { getTableAuthoritativeStatus, getTableStatusBadgeConfig } from "./table-lifecycle-view-model";

interface OwnerTableGridProps {
  tables: OwnerTable[];
  hasActiveQr: (tableId: string) => boolean;
  openingTableId: string | null;
  togglingTableId: string | null;
  openMenuTableId: string | null;
  onMenuChange: (tableId: string | null) => void;
  onEdit: (table: OwnerTable) => void;
  onViewQr: (table: OwnerTable) => void;
  onToggleActive: (table: OwnerTable) => void;
  onTransfer?: (table: OwnerTable) => void;
  onEndEmptySession: (table: OwnerTable) => void;
  onDelete: (table: OwnerTable) => void;
  onOpenDetail: (table: OwnerTable) => void;
  onOpenSession: (table: OwnerTable) => void;
}

export function OwnerTableGrid({
  tables,
  hasActiveQr,
  openingTableId,
  togglingTableId,
  openMenuTableId,
  onMenuChange,
  onEdit,
  onViewQr,
  onToggleActive,
  onTransfer,
  onEndEmptySession,
  onDelete,
  onOpenDetail,
  onOpenSession,
}: OwnerTableGridProps) {
  return (
    <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 md:gap-4 pt-1">
      {tables.map((t) => {
        const isOccupied = t.session !== null;
        const isInactive = !t.active;
        const matchedQr = hasActiveQr(t.id);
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
                  <span
                    className={`text-sm truncate block leading-snug ${
                      isInactive
                        ? "text-slate-400 font-semibold"
                        : authStatus === "active_occupied"
                          ? "text-[#1D2522] font-bold"
                          : "text-slate-900 font-semibold"
                    }`}
                  >
                    {t.label}
                  </span>
                </div>

                {/* Menu thao tác phụ của card */}
                <div className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      onMenuChange(isMenuOpen ? null : t.id)
                    }
                    className="w-7 h-7 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-900 flex items-center justify-center transition-colors"
                    aria-label={`Tùy chọn cho ${t.label}`}
                  >
                    <MoreVertical className="w-4 h-4" aria-hidden="true" />
                  </button>

                  {isMenuOpen && (
                    <div
                      className="absolute right-0 top-8 z-20 w-44 bg-white rounded-xl border border-slate-200 shadow-lg py-1 animate-in fade-in zoom-in-95 duration-150 text-xs"
                      role="menu"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onMenuChange(null);
                          onEdit(t);
                        }}
                        className="w-full px-3 py-2 text-left hover:bg-slate-50 text-slate-900 flex items-center gap-2"
                        role="menuitem"
                      >
                        <Edit2
                          className="w-3.5 h-3.5 text-slate-500"
                          aria-hidden="true"
                        />
                        <span>Đổi tên bàn</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          onMenuChange(null);
                          onViewQr(t);
                        }}
                        className="w-full px-3 py-2 text-left hover:bg-slate-50 text-slate-900 flex items-center gap-2"
                        role="menuitem"
                      >
                        <QrCode
                          className="w-3.5 h-3.5 text-[#1B6B56]"
                          aria-hidden="true"
                        />
                        <span>Mã QR bàn</span>
                      </button>

                      <div className="my-1 border-t border-slate-200" />

                      <button
                        type="button"
                        onClick={() => {
                          onMenuChange(null);
                          onToggleActive(t);
                        }}
                        disabled={isToggling || isOccupied}
                        className={`w-full px-3 py-2 text-left flex items-center gap-2 ${
                          isOccupied
                            ? "text-slate-400 cursor-not-allowed"
                            : t.active
                              ? "text-rose-600 hover:bg-rose-50"
                              : "text-[#1B6B56] hover:bg-[#E8F5F0]"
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
                      {onTransfer && isOccupied && (
                        <button
                          type="button"
                          onClick={() => {
                            onMenuChange(null);
                            onTransfer(t);
                          }}
                          className="w-full px-3 py-2 text-left text-xs text-[#1B6B56] hover:bg-[#E8F5F0] flex items-center gap-2"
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
                            onMenuChange(null);
                            onEndEmptySession(t);
                          }}
                          className="w-full px-3 py-2 text-left text-xs text-amber-700 hover:bg-amber-50 flex items-center gap-2"
                          role="menuitem"
                        >
                          <Clock
                            className="w-3.5 h-3.5 text-amber-700"
                            aria-hidden="true"
                          />
                          <span>
                            {authStatus === "expired_empty"
                              ? "Kết thúc phiên hết hạn"
                              : "Kết thúc phiên trống"}
                          </span>
                        </button>
                      )}

                      <div className="my-1 border-t border-slate-200" />

                      {/* Xóa bàn trống (HF01) */}
                      {(() => {
                        const canDeleteTable = canDeleteOwnerTable(t);
                        return (
                          <button
                            type="button"
                            onClick={() => {
                              onMenuChange(null);
                              onDelete(t);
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
                                ? "text-slate-400 cursor-not-allowed"
                                : "text-rose-600 hover:bg-rose-50"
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

              {/* Badges trạng thái bàn: Chữ + Icon + Màu (Đồng bộ 100% dạng pill rounded-full) */}
              <div className="flex flex-wrap items-center gap-1.5 mb-3">
                <span
                  className={`text-[10px] sm:text-[11px] font-medium leading-none px-2 py-0.5 rounded-full border flex items-center gap-1 shrink-0 ${badgeConfig.badgeClass}`}
                >
                  {badgeConfig.iconName === "Power" && (
                    <Power className="w-2.5 h-2.5 shrink-0" />
                  )}
                  {badgeConfig.iconName === "UtensilsCrossed" && (
                    <UtensilsCrossed className="w-2.5 h-2.5 shrink-0" />
                  )}
                  {badgeConfig.iconName === "Clock" && (
                    <Clock className="w-2.5 h-2.5 shrink-0" />
                  )}
                  {badgeConfig.iconName === "CheckCircle2" && (
                    <CheckCircle2 className="w-2.5 h-2.5 shrink-0" />
                  )}
                  {badgeConfig.iconName === "AlertTriangle" && (
                    <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                  )}
                  {badgeConfig.iconName === "AlertCircle" && (
                    <AlertCircle className="w-2.5 h-2.5 shrink-0" />
                  )}
                  <span>
                    {authStatus === "active_empty"
                      ? "Có khách (0 món)"
                      : badgeConfig.label}
                  </span>
                </span>

                {/* QR badge đồng bộ dạng pill */}
                {matchedQr ? (
                  <span className="text-[10px] sm:text-[11px] font-medium leading-none text-[#165B4B] bg-[#E8F4F0] border border-[#C6E7DC] px-2 py-0.5 rounded-full shrink-0">
                    QR active
                  </span>
                ) : (
                  <span className="text-[10px] sm:text-[11px] font-medium leading-none text-rose-600 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-full shrink-0">
                    Chưa có QR
                  </span>
                )}
              </div>
            </div>

            {/* Phần dưới: Nút CTA hành động nhanh */}
            <div
              className={`pt-2 border-t ${
                authStatus === "active_occupied"
                  ? "border-[#E9ECEA]/60"
                  : "border-slate-100"
              } space-y-2`}
            >
              {/* Nếu bàn có khách: Hiển thị tổng tiền tạm tính */}
              {isOccupied && (
                <div className="flex items-center justify-between text-xs">
                  <span
                    className={
                      authStatus === "active_occupied"
                        ? "text-[#727B77]"
                        : "text-slate-500"
                    }
                  >
                    Tạm tính:
                  </span>
                  <span
                    className={`tabular-nums ${
                      authStatus === "active_occupied"
                        ? "font-bold text-[#1D2522]"
                        : (t.session?.totalVnd ?? 0) > 0
                          ? "font-bold text-slate-900 text-sm"
                          : "font-semibold text-slate-400 text-xs"
                    }`}
                  >
                    {(t.session?.totalVnd ?? 0).toLocaleString("vi-VN")} đ
                  </span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-1.5">
                {/* Nút Xem QR: Nền trắng viền mảnh thanh lịch, icon xanh ngọc khi có khách */}
                <button
                  type="button"
                  onClick={() => onViewQr(t)}
                  className="h-9 sm:h-10 min-h-[36px] px-2.5 rounded-xl border border-slate-200/80 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 flex items-center justify-center gap-1.5 transition-colors shadow-2xs"
                  title="Xem mã QR dán bàn"
                >
                  <QrCode
                    className={`w-3.5 h-3.5 ${
                      isOccupied ? "text-[#1B6B56]" : "text-slate-600"
                    }`}
                    aria-hidden="true"
                  />
                  <span>Xem QR</span>
                </button>

                {/* Nút Mở phiên hoặc Xem chi tiết bàn */}
                {isOccupied ? (
                  <button
                    type="button"
                    onClick={() => onOpenDetail(t)}
                    className="h-9 sm:h-10 min-h-[36px] px-2.5 rounded-xl bg-[#E8F4F0] hover:bg-[#D3EDE4] text-xs font-bold text-[#1D725E] flex items-center justify-center gap-1.5 transition-colors shadow-2xs"
                  >
                    <span>Chi tiết</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenSession(t)}
                    disabled={isOpening || isInactive}
                    className={`h-9 sm:h-10 min-h-[36px] px-2.5 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-all border-0 ${
                      isInactive
                        ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                        : isOpening
                          ? "bg-[#1B6B56]/70 text-white cursor-wait"
                          : "bg-[#1B6B56] hover:bg-[#145343] text-white shadow-none"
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
  );
}
