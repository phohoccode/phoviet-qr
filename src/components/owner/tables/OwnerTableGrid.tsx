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
    <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 pt-1">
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
                  <span className="text-sm font-bold text-[#1D2522] truncate block">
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
                          onMenuChange(null);
                          onEdit(t);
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
                          onMenuChange(null);
                          onViewQr(t);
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
                          onMenuChange(null);
                          onToggleActive(t);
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
                      {onTransfer && isOccupied && (
                        <button
                          type="button"
                          onClick={() => {
                            onMenuChange(null);
                            onTransfer(t);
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
                            onMenuChange(null);
                            onEndEmptySession(t);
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
                  <span className="text-[10px] font-semibold text-[#165B4B] bg-[#E8F4F0] border border-[#C6E7DC] px-2 py-0.5 rounded-full">
                    QR active
                  </span>
                ) : (
                  <span className="text-[10px] font-semibold text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] px-2 py-0.5 rounded-full">
                    Chưa có QR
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
                  onClick={() => onViewQr(t)}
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
  );
}
