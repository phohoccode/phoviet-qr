import {
  AlertCircle, AlertTriangle, CheckCircle2, Clock, Edit2, KeyRound, Loader2,
  MoreVertical, Plus, Power, QrCode, RefreshCw, Trash2, UtensilsCrossed,
} from "lucide-react";
import type { OwnerTable } from "@/types/contracts/table-qr";
import { canDeleteOwnerTable } from "./table-management-view-model";
import { getTableAuthoritativeStatus, getTableStatusBadgeConfig } from "./table-lifecycle-view-model";
import {
  Badge,
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui";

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
  onAddOrder?: (table: OwnerTable) => void;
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
  onAddOrder,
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
            className={`relative p-3.5 rounded-2xl border flex flex-col justify-between text-left transition-all ${badgeConfig.cardBgClass} ${badgeConfig.cardBorderClass} ${isMenuOpen ? "z-30" : ""}`}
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
                <DropdownMenu
                  open={isMenuOpen}
                  onOpenChange={(next) => onMenuChange(next ? t.id : null)}
                  aria-label={`Tùy chọn cho ${t.label}`}
                  trigger={({ open: menuOpen, onClick, ...triggerAria }) => (
                    <button
                      type="button"
                      onClick={onClick}
                      {...triggerAria}
                      className={`w-9 h-9 -mr-1.5 -mt-1.5 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                        menuOpen
                          ? "bg-slate-100 text-slate-900"
                          : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                      }`}
                      aria-label={`Tùy chọn cho ${t.label}`}
                    >
                      <MoreVertical className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                >
                  {(() => {
                    const canDeleteTable = canDeleteOwnerTable(t);
                    return (
                      <>
                        <DropdownMenuItem
                          onClick={() => onEdit(t)}
                          icon={
                            <Edit2
                              className="w-3.5 h-3.5 text-slate-500"
                              aria-hidden="true"
                            />
                          }
                        >
                          Đổi tên bàn
                        </DropdownMenuItem>

                        <DropdownMenuItem
                          onClick={() => onViewQr(t)}
                          icon={
                            <QrCode
                              className="w-3.5 h-3.5 text-[#35977D]"
                              aria-hidden="true"
                            />
                          }
                        >
                          Mã QR bàn
                        </DropdownMenuItem>

                        <DropdownMenuSeparator />

                        <DropdownMenuItem
                          tone={t.active ? "danger" : "brand"}
                          disabled={isToggling || isOccupied}
                          onClick={() => onToggleActive(t)}
                          icon={<Power className="w-3.5 h-3.5" aria-hidden="true" />}
                        >
                          {isToggling
                            ? "Đang xử lý..."
                            : t.active
                              ? "Ngưng dùng bàn"
                              : "Bật dùng lại"}
                        </DropdownMenuItem>

                        {/* Hỗ trợ chuyển thiết bị (Exclusive Session Recovery) */}
                        {onAddOrder &&
                          !isInactive &&
                          (!isOccupied || t.session?.status === "open") && (
                            <DropdownMenuItem
                              tone="brand"
                              disabled={isOpening}
                              onClick={() => onAddOrder(t)}
                              icon={
                                <Plus
                                  className="w-3.5 h-3.5"
                                  aria-hidden="true"
                                />
                              }
                            >
                              {isOccupied
                                ? "Thêm món vào bàn"
                                : "Mở bàn & Gọi món hộ"}
                            </DropdownMenuItem>
                          )}

                        {onTransfer && isOccupied && (
                          <DropdownMenuItem
                            tone="brand"
                            onClick={() => onTransfer(t)}
                            icon={
                              <RefreshCw
                                className="w-3.5 h-3.5"
                                aria-hidden="true"
                              />
                            }
                          >
                            Hỗ trợ chuyển thiết bị
                          </DropdownMenuItem>
                        )}

                        {/* Kết thúc phiên trống / hết hạn (Lifecycle Fix01) */}
                        {badgeConfig.canEndEmptySession && (
                          <DropdownMenuItem
                            tone="warning"
                            onClick={() => onEndEmptySession(t)}
                            icon={
                              <Clock
                                className="w-3.5 h-3.5 text-amber-700"
                                aria-hidden="true"
                              />
                            }
                          >
                            {authStatus === "expired_empty"
                              ? "Kết thúc phiên hết hạn"
                              : "Kết thúc phiên trống"}
                          </DropdownMenuItem>
                        )}

                        <DropdownMenuSeparator />

                        {/* Xóa bàn trống (HF01) */}
                        <DropdownMenuItem
                          tone="danger"
                          disabled={!canDeleteTable}
                          onClick={() => onDelete(t)}
                          title={
                            isOccupied
                              ? "Không thể xóa bàn đang có khách hoặc phiên hoạt động"
                              : "canDelete" in t && t.canDelete === false
                                ? "Bàn không được phép xóa"
                                : `Xóa ${t.label}`
                          }
                          icon={
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          }
                        >
                          Xóa bàn
                        </DropdownMenuItem>
                      </>
                    );
                  })()}
                </DropdownMenu>
              </div>

              {/* Badges trạng thái bàn: Chữ + Icon + Màu (Dùng chung Badge Neo-Brutalism nhẹ) */}
              <div className="flex flex-wrap items-center gap-1.5 mb-3">
                <Badge
                  variant={badgeConfig.badgeVariant}
                  size="xs"
                  icon={
                    <>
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
                    </>
                  }
                  className="shrink-0"
                >
                  {authStatus === "active_empty"
                    ? "Có khách (0 món)"
                    : badgeConfig.label}
                </Badge>

                {/* QR badge đồng bộ */}
                {matchedQr ? (
                  <Badge variant="brand" size="xs" className="shrink-0">
                    QR active
                  </Badge>
                ) : (
                  <Badge variant="error" size="xs" className="shrink-0">
                    Chưa có QR
                  </Badge>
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
                  className="h-9 sm:h-10 min-h-[36px] px-2 rounded-xl border border-slate-200/80 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 flex items-center justify-center gap-1 whitespace-nowrap transition-colors shadow-2xs"
                  title="Xem mã QR dán bàn"
                >
                  <QrCode
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isOccupied ? "text-[#35977D]" : "text-slate-600"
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
                    className="h-9 sm:h-10 min-h-[36px] px-2 rounded-xl bg-[#E8F4F0] hover:bg-[#D3EDE4] text-xs font-bold text-[#35977D] flex items-center justify-center gap-1 whitespace-nowrap transition-colors shadow-2xs"
                  >
                    <span>Chi tiết</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenSession(t)}
                    disabled={isOpening || isInactive}
                    className={`h-9 sm:h-10 min-h-[36px] px-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap transition-all border-0 ${
                      isInactive
                        ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                        : isOpening
                          ? "bg-[#35977D]/70 text-white cursor-wait"
                          : "bg-[#35977D] hover:bg-[#2B836B] text-white shadow-none"
                    }`}
                    title="Mở phiên bàn mới và nhận mã phiên 6 số"
                  >
                    {isOpening ? (
                      <Loader2
                        className="w-3.5 h-3.5 animate-spin shrink-0"
                        aria-hidden="true"
                      />
                    ) : (
                      <>
                        <KeyRound
                          className="w-3.5 h-3.5 shrink-0"
                          aria-hidden="true"
                        />
                        <span>Mở phiên</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              {onAddOrder && isOccupied && t.session?.status === "open" && (
                <button
                  type="button"
                  onClick={() => onAddOrder(t)}
                  className="w-full h-9 px-2.5 rounded-xl border border-[#35977D]/30 bg-white hover:bg-emerald-50/70 text-xs font-semibold text-[#1D725E] flex items-center justify-center gap-1 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Thêm món</span>
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
