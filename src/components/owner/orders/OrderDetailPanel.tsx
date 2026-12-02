"use client";

import React, { useMemo } from "react";
import {
  Clock,
  MapPin,
  ShoppingBag,
  Bell,
  PackageCheck,
  FileText,
  AlertCircle,
  Loader2,
  CheckCircle2,
  XCircle,
  Banknote,
  StickyNote,
  UtensilsCrossed,
  CupSoda,
} from "lucide-react";
import type {
  KitchenStation as ContractKitchenStation,
  OrderDetail,
  OrderLine,
} from "../../../../docs/contracts/types";
import { formatOrderLineVariantLabel } from "@/types/contracts/menu-variants";
import { formatVndPrice } from "@/lib/format/currency";
import { resolveOrderLineStation, STATION_LABELS, type KitchenStation } from "@/lib/orders/station";
import type { StoreProfileConfig } from "@/types/contracts/store-profile";
import { OwnerStatusBadge } from "../OwnerStatusBadge";
import { Badge } from "@/components/ui";
import { isPaymentReviewRequired } from "@/lib/validations/orders";
import { formatReceivedAt } from "./order-time";
import {
  resolveOrderCancellationEligibility,
  CANCELLATION_REASON_LABELS,
  type OwnerOrderCancellationView,
} from "./order-cancellation-types";

import { OrderDetailSkeleton } from "../OwnerTabSkeletons";

export interface OrderDetailPanelProps {
  order:
    | (OrderDetail & { cancellation?: OwnerOrderCancellationView | null })
    | null;
  storeProfile?: StoreProfileConfig;
  isLoadingDetail?: boolean;
  showFullReceivedAt?: boolean;
  isActionPending?: boolean;
  pendingActionType?: "ready" | "complete" | "serve_items" | null;
  pendingActionOrderId?: string | null;
  onMarkReady?: (order: OrderDetail) => Promise<void>;
  onComplete?: (order: OrderDetail) => Promise<void>;
  onServeItems?: (
    order: OrderDetail,
    target: { itemIds?: string[]; station?: ContractKitchenStation },
  ) => Promise<void>;
  onOpenCashConfirm?: (order: OrderDetail) => void;
  onOpenCancel?: (order: OrderDetail) => void | Promise<void>;
  onCloseMobile?: () => void;
  className?: string;
}

export const OrderDetailPanel: React.FC<OrderDetailPanelProps> = ({
  order,
  storeProfile,
  isLoadingDetail = false,
  showFullReceivedAt = false,
  isActionPending = false,
  pendingActionType = null,
  pendingActionOrderId = null,
  onMarkReady,
  onComplete,
  onOpenCashConfirm,
  onOpenCancel,
  className = "",
}) => {
  const orderLines = order?.lines;
  const stationGroups = useMemo(() => {
    if (!orderLines || orderLines.length === 0) return [];

    if (storeProfile) {
      if (!storeProfile.features.enableStationSplit) {
        const primaryStation =
          storeProfile.kitchen.stations[0] ?? {
            key: storeProfile.kitchen.defaultStationKey,
            label: "Món đặt",
          };
        return [
          {
            station: primaryStation.key,
            label: primaryStation.label,
            items: orderLines,
            unservedCount: orderLines.filter((i) => !i.served).length,
          },
        ];
      }

      const grouped = new Map<string, OrderLine[]>();
      for (const line of orderLines) {
        const st = resolveOrderLineStation(
          {
            station: line.station,
            categoryName: line.categoryName,
            name: line.name,
          },
          storeProfile,
        );
        const list = grouped.get(st);
        if (list) list.push(line);
        else grouped.set(st, [line]);
      }

      const groups: {
        station: KitchenStation;
        label: string;
        items: OrderLine[];
        unservedCount: number;
      }[] = [];

      for (const cfg of storeProfile.kitchen.stations) {
        const items = grouped.get(cfg.key);
        if (items && items.length > 0) {
          groups.push({
            station: cfg.key,
            label: cfg.label,
            items,
            unservedCount: items.filter((i) => !i.served).length,
          });
          grouped.delete(cfg.key);
        }
      }

      for (const [key, items] of grouped.entries()) {
        if (items.length > 0) {
          groups.push({
            station: key,
            label: STATION_LABELS[key] ?? key,
            items,
            unservedCount: items.filter((i) => !i.served).length,
          });
        }
      }

      return groups;
    }

    const food: OrderLine[] = [];
    const drink: OrderLine[] = [];
    for (const line of orderLines) {
      const st = resolveOrderLineStation({
        station: line.station,
        categoryName: line.categoryName,
        name: line.name,
      });
      if (st === "drink") drink.push(line);
      else food.push(line);
    }
    const groups: {
      station: KitchenStation;
      label: string;
      items: OrderLine[];
      unservedCount: number;
    }[] = [];
    if (drink.length > 0) {
      groups.push({
        station: "drink",
        label: STATION_LABELS.drink,
        items: drink,
        unservedCount: drink.filter((i) => !i.served).length,
      });
    }
    if (food.length > 0) {
      groups.push({
        station: "food",
        label: STATION_LABELS.food,
        items: food,
        unservedCount: food.filter((i) => !i.served).length,
      });
    }
    return groups;
  }, [orderLines, storeProfile]);

  if (isLoadingDetail) {
    return <OrderDetailSkeleton className={className} />;
  }

  if (!order) {
    return (
      <div
        className={`h-full min-h-0 flex flex-col items-center justify-center p-8 text-center text-slate-400 bg-white rounded-2xl border border-slate-200/80 overflow-hidden ${className}`}
      >
        <FileText
          className="w-12 h-12 text-slate-200 mb-3"
          aria-hidden="true"
        />
        <p className="text-sm font-bold text-slate-800">Chưa chọn đơn hàng</p>
        <p className="text-xs text-slate-500 mt-1 max-w-xs">
          Chọn một đơn từ danh sách bên trái để xem chi tiết các món và thao tác
          chuyển trạng thái.
        </p>
      </div>
    );
  }

  const isDineIn = order.type === "dine_in";
  const isHeld = isPaymentReviewRequired(order);
  const cancellationEligibility = resolveOrderCancellationEligibility(order);
  const canCancelDineIn = cancellationEligibility.canCancel;
  const isActiveDineIn =
    isDineIn &&
    (order.status === "preparing" ||
      order.status === "accepted" ||
      order.status === "ready");

  const ticketDisplay =
    order.ticketNo !== null && order.ticketNo !== undefined
      ? `#${String(order.ticketNo).padStart(3, "0")}`
      : `#${order.id.slice(0, 6).toUpperCase()}`;

  const formattedTotal = formatVndPrice(order.totalVnd);

  const paymentText = isDineIn
    ? "Thanh toán tại bàn"
    : isHeld
      ? "Đang đối soát thanh toán"
      : order.paymentStatus === "paid"
        ? order.paymentMethod === "cash" || order.payment?.kind === "owner_cash"
          ? "Đã thanh toán Tiền mặt"
          : "Đã thanh toán VietQR"
        : order.cashPaymentRequested
          ? "Yêu cầu trả tiền mặt"
          : "Chưa thanh toán";

  const receivedTimeStr = showFullReceivedAt
    ? formatReceivedAt(order.acceptedAt || order.createdAt)
    : new Date(order.acceptedAt || order.createdAt).toLocaleTimeString(
        "vi-VN",
        {
          hour: "2-digit",
          minute: "2-digit",
        },
      );

  return (
    <div
      className={`flex flex-col flex-1 min-h-0 h-full bg-white lg:rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden ${className}`}
    >
      {/* 1. Header chi tiết phiếu đơn */}
      <div className="p-4 md:p-5 border-b border-slate-100 shrink-0">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <h3 className="text-lg md:text-xl font-bold text-slate-900 tracking-tight tabular-nums">
              {ticketDisplay}
            </h3>
            {isDineIn ? (
              <Badge
                variant="neutral"
                size="sm"
                icon={
                  <MapPin
                    className="w-3.5 h-3.5 text-slate-500"
                    aria-hidden="true"
                  />
                }
              >
                {order.table?.label || "Tại bàn"}
              </Badge>
            ) : (
              <Badge
                variant="neutral"
                size="sm"
                icon={
                  <ShoppingBag
                    className="w-3.5 h-3.5 text-slate-500"
                    aria-hidden="true"
                  />
                }
              >
                Mang đi
              </Badge>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isHeld &&
              order.status !== "payment_exception" &&
              (order.status as string) !== "exception" && (
                <Badge
                  variant="error"
                  size="sm"
                  icon={
                    <AlertCircle
                      className="w-3.5 h-3.5 shrink-0"
                      aria-hidden="true"
                    />
                  }
                >
                  Cần đối soát
                </Badge>
              )}
            <OwnerStatusBadge status={order.status} orderType={order.type} />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-xs text-slate-500 flex-1 justify-between w-full">
          <span className="inline-flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
            <span>
              {order.acceptedAt || !showFullReceivedAt
                ? "Tiếp nhận: "
                : "Tạo lúc: "}
              {receivedTimeStr}
            </span>
          </span>
          <span className="font-medium text-slate-600">{paymentText}</span>
        </div>
      </div>

      {/* 2. Danh sách món ăn phân tách theo Bếp Phở / Quầy Nước (Dì 2) */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-3.5 focus:outline-none custom-scrollbar">
        <div className="flex items-center justify-between">
          <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Chi tiết món ({order.itemCount} phần)
          </h4>
        </div>

        {stationGroups.length > 0 ? (
          stationGroups.map((group) => {
            const isDrink = group.station === "drink" || group.station === "bar";

            return (
              <div
                key={group.station}
                className="space-y-2"
              >
                <div className="flex items-center justify-between gap-2 pb-1 border-b border-slate-200/60">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700">
                    {isDrink ? (
                      <CupSoda
                        className="w-3.5 h-3.5 text-[#35977D]"
                        aria-hidden="true"
                      />
                    ) : (
                      <UtensilsCrossed
                        className="w-3.5 h-3.5 text-[#35977D]"
                        aria-hidden="true"
                      />
                    )}
                    <span>{group.label}</span>
                  </span>
                </div>

                <div className="divide-y divide-slate-200/60">
                  {group.items.map((line) => {
                    const safeLineTotal = Number.isFinite(line.lineTotalVnd)
                      ? line.lineTotalVnd
                      : (line.unitPriceVnd ?? 0) * line.quantity;
                    const formattedLineTotal = formatVndPrice(safeLineTotal);
                    const isLineServed =
                      Boolean(line.served) || order.status === "completed";

                    return (
                      <div
                        key={line.id}
                        className="py-2.5 first:pt-1 last:pb-0.5 flex items-start justify-between gap-3"
                      >
                        <div className="flex items-start gap-2.5 min-w-0 flex-1">
                          <span
                            className={`px-2 py-0.5 rounded-lg text-xs font-semibold shrink-0 mt-0.5 tabular-nums ${
                              isLineServed
                                ? "bg-slate-200 text-slate-400"
                                : "bg-[#E8F4F0] text-[#1D725E]"
                            }`}
                          >
                            {line.quantity}×
                          </span>
                          <div className="min-w-0 flex-1">
                            <p
                              className={`text-sm font-semibold leading-snug ${
                                isLineServed
                                  ? "line-through text-slate-400"
                                  : "text-slate-900"
                              }`}
                            >
                              {formatOrderLineVariantLabel(
                                line.name,
                                line.variantName,
                              )}
                            </p>
                            {line.options && line.options.length > 0 && (
                              <p className="text-xs font-normal text-slate-500 mt-0.5">
                                {line.options.map((o) => o.name).join(", ")}
                              </p>
                            )}
                            {line.note && (
                              <p className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-md bg-amber-100/90 text-amber-950 border border-amber-300 text-[11px] font-bold">
                                <StickyNote
                                  className="w-3 h-3 shrink-0 text-amber-700"
                                  aria-hidden="true"
                                />
                                <span>Ghi chú: {line.note}</span>
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <span className="text-sm font-bold text-slate-900 tabular-nums">
                            {formattedLineTotal}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })
        ) : (
          <p className="text-xs text-slate-400 py-3 text-center">
            Không có chi tiết dòng món
          </p>
        )}

        {/* Ghi chú chung của toàn đơn */}
        {order.note && (
          <div className="mt-3 p-3 bg-amber-100/80 border border-amber-300 rounded-xl text-xs text-amber-950">
            <p className="font-bold flex items-center gap-1 mb-0.5">
              <AlertCircle
                className="w-3.5 h-3.5 text-amber-700"
                aria-hidden="true"
              />
              <span>Ghi chú từ khách:</span>
            </p>
            <p className="mt-0.5 font-semibold text-amber-900">{order.note}</p>
          </div>
        )}
      </div>

      {/* 3. Tóm tắt tổng tiền & Hành động chuyển trạng thái */}
      <div className="p-4 md:p-5 border-t border-slate-100 bg-slate-50/50 space-y-3 shrink-0 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] md:pb-5">
        <div className="flex items-center justify-between mb-4">
          <span className="text-sm font-medium text-slate-600">Tổng tiền:</span>
          <span className="text-2xl md:text-3xl font-bold tracking-tight text-[#35977D] tabular-nums">
            {formattedTotal}
          </span>
        </div>

        {isHeld ? (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 space-y-1.5 text-xs text-rose-700">
            <div className="flex items-center gap-2 font-bold">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>Đơn hàng đang bị tạm giữ để đối soát thanh toán</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Giao dịch của đơn này chưa khớp với thông tin ngân hàng. Vui lòng
              kiểm tra sao kê của quán trước khi tiếp tục chế biến hoặc giao món
              (Mã lỗi: PAYMENT_REVIEW_REQUIRED).
            </p>
          </div>
        ) : (
          <>
            {/* ĐƠN TẠI BÀN ĐANG XỬ LÝ: Rút gọn 1 chạm "Đã lên món" + "Hủy đơn" */}
            {isActiveDineIn && (
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={isActionPending}
                  onClick={() => onComplete?.(order)}
                  className="w-full h-11 bg-[#35977D] hover:bg-[#2B836B] active:scale-[0.99] text-white rounded-xl text-sm font-semibold flex items-center justify-center gap-2 shadow-none transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35977D] disabled:opacity-50"
                  aria-label="Đánh dấu đã lên món hoàn tất phục vụ"
                  data-testid="order-detail-complete-button"
                >
                  {isActionPending &&
                  pendingActionType === "complete" &&
                  (!pendingActionOrderId ||
                    pendingActionOrderId === order.id) ? (
                    <>
                      <Loader2
                        className="w-4 h-4 animate-spin text-white"
                        aria-hidden="true"
                      />
                      <span>Đang cập nhật...</span>
                    </>
                  ) : (
                    <>
                      <PackageCheck className="w-4 h-4" aria-hidden="true" />
                      <span>Đã lên món</span>
                    </>
                  )}
                </button>
                {canCancelDineIn && (
                  <button
                    type="button"
                    disabled={isActionPending}
                    onClick={() => void onOpenCancel?.(order)}
                    className="w-full h-11 px-3 rounded-xl border border-rose-200 text-rose-600 bg-white hover:bg-rose-50 active:scale-[0.99] text-sm font-semibold flex items-center justify-center gap-1.5 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 disabled:opacity-50"
                    aria-label={`Hủy đơn hàng ${ticketDisplay}`}
                    data-testid="order-detail-cancel-button"
                  >
                    <span>Hủy đơn</span>
                  </button>
                )}
              </div>
            )}

            {/* ĐƠN MANG ĐI CHỜ XÁC NHẬN (ACCEPTED) */}
            {!isDineIn && order.status === "accepted" && (
              <div className="p-3 rounded-xl bg-slate-100 text-slate-600 text-xs leading-relaxed text-center font-medium">
                Đơn mang đi đang chờ xác nhận. Bấm{" "}
                <strong className="text-slate-800">
                  &ldquo;Nhận đơn tiếp theo&rdquo;
                </strong>{" "}
                ở danh sách để chuyển vào Bếp theo thứ tự FIFO.
              </div>
            )}

            {/* ĐƠN MANG ĐI ĐANG LÀM (PREPARING) */}
            {!isDineIn && order.status === "preparing" && (
              <button
                type="button"
                disabled={isActionPending}
                onClick={() => onMarkReady?.(order)}
                className="w-full h-11 bg-[#35977D] hover:bg-[#2B836B] active:scale-[0.99] text-white rounded-xl text-sm font-semibold flex items-center justify-center gap-2 shadow-none transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35977D] disabled:opacity-50"
                aria-label="Đánh dấu món đã làm xong và sẵn sàng phục vụ"
                data-testid="order-detail-ready-button"
              >
                {isActionPending &&
                pendingActionType === "ready" &&
                (!pendingActionOrderId || pendingActionOrderId === order.id) ? (
                  <>
                    <Loader2
                      className="w-4 h-4 animate-spin text-white"
                      aria-hidden="true"
                    />
                    <span>Đang cập nhật...</span>
                  </>
                ) : (
                  <>
                    <Bell className="w-4 h-4" aria-hidden="true" />
                    <span>Đã làm xong (Chuyển sang Sẵn sàng)</span>
                  </>
                )}
              </button>
            )}

            {/* Takeaway Ready: Giao món trực tiếp không cần nhập mã */}
            {order.status === "ready" && !isDineIn && (
              <button
                type="button"
                disabled={isActionPending}
                onClick={() => onComplete?.(order)}
                className="w-full h-11 bg-[#35977D] hover:bg-[#2B836B] active:scale-[0.99] text-white rounded-xl text-sm font-semibold flex items-center justify-center gap-2 shadow-none transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35977D] disabled:opacity-50"
                aria-label="Xác nhận đã giao đơn mang đi"
                data-testid="order-detail-complete-takeaway-button"
              >
                {isActionPending &&
                pendingActionType === "complete" &&
                (!pendingActionOrderId || pendingActionOrderId === order.id) ? (
                  <>
                    <Loader2
                      className="w-4 h-4 animate-spin text-white"
                      aria-hidden="true"
                    />
                    <span>Đang cập nhật...</span>
                  </>
                ) : (
                  <>
                    <PackageCheck className="w-4 h-4" aria-hidden="true" />
                    <span>Xác nhận đã giao đơn</span>
                  </>
                )}
              </button>
            )}

            {/* COMPLETED: Read-only */}
            {order.status === "completed" && (
              <div className="p-3.5 rounded-xl bg-emerald-500/10 text-[#35977D] text-xs font-bold text-center flex items-center justify-center gap-1.5 border-0">
                <CheckCircle2 className="w-4 h-4 text-[#35977D]" />
                <span>
                  {isDineIn
                    ? "Đơn hàng đã lên món hoàn tất"
                    : "Đơn hàng đã hoàn tất giao khách"}
                </span>
              </div>
            )}

            {/* CANCELLED: Read-only kèm thông tin audit */}
            {order.status === "cancelled" && (
              <div className="p-3.5 rounded-xl bg-rose-50 text-rose-700 text-xs border border-rose-200 space-y-2">
                <div className="font-bold flex items-center justify-center gap-1.5">
                  <XCircle className="w-4 h-4 text-rose-600" />
                  <span>Đơn hàng này đã bị hủy</span>
                </div>
                {order.cancellation?.record && (
                  <div className="text-[11px] text-slate-600 bg-white/80 p-2.5 rounded-lg border border-rose-200/60 space-y-1">
                    <p>
                      <strong className="text-slate-900">Lý do:</strong>{" "}
                      {CANCELLATION_REASON_LABELS[
                        order.cancellation.record.reasonCode
                      ] || order.cancellation.record.reasonCode}
                    </p>
                    {order.cancellation.record.note && (
                      <p>
                        <strong className="text-slate-900">Ghi chú:</strong>{" "}
                        {order.cancellation.record.note}
                      </p>
                    )}
                    {order.cancellation.record.cancelledAt && (
                      <p className="text-xs text-slate-500">
                        Thời gian:{" "}
                        {new Date(
                          order.cancellation.record.cancelledAt,
                        ).toLocaleString("vi-VN")}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* PAYMENT_EXCEPTION */}
            {order.status === "payment_exception" && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 space-y-1.5 text-xs text-rose-700">
                <div className="flex items-center gap-2 font-bold">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>Giao dịch cần đối soát thanh toán</span>
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  Thanh toán của đơn này chưa khớp với thông tin ngân hàng. Vui
                  lòng kiểm tra tài khoản của quán trước khi tiếp tục. Hãy xử lý
                  theo kết quả thực tế, không xác nhận hoàn tất khi chưa nhận đủ
                  tiền.
                </p>
              </div>
            )}

            {/* PENDING_PAYMENT */}
            {order.status === "pending_payment" && (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5 text-xs text-slate-600">
                <div className="flex items-center gap-2 font-bold text-slate-900">
                  <Clock className="w-4 h-4 text-slate-500 shrink-0" />
                  <span>
                    {order.cashPaymentRequested
                      ? "Khách yêu cầu thanh toán tiền mặt"
                      : "Đang chờ khách thanh toán VietQR"}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  {order.cashPaymentRequested
                    ? "Khách hàng đã chọn thanh toán tiền mặt tại quầy. Hãy thu đủ tiền thực tế trước khi bấm xác nhận."
                    : "Đơn hàng này chưa được xác nhận thanh toán. Hệ thống sẽ tự động đưa đơn vào hàng đợi chế biến ngay khi nhận được thanh toán hợp lệ."}
                </p>

                {order.type === "takeaway" &&
                  order.canConfirmCash !== false && (
                    <button
                      type="button"
                      disabled={isActionPending}
                      onClick={() => onOpenCashConfirm?.(order)}
                      className="w-full mt-1.5 h-11 px-4 rounded-xl bg-[#35977D] hover:bg-[#2B836B] active:scale-[0.99] text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-none transition-all disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-[#35977D]"
                    >
                      <Banknote className="w-4 h-4" />
                      <span>Xác nhận đã nhận tiền mặt</span>
                    </button>
                  )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
