"use client";

import React from "react";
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
  Trash2,
} from "lucide-react";
import type { OrderDetail } from "../../../../docs/contracts/types";
import { formatOrderLineVariantLabel } from "@/types/contracts/menu-variants";
import { OwnerStatusBadge } from "../OwnerStatusBadge";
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
  isLoadingDetail?: boolean;
  showFullReceivedAt?: boolean;
  isActionPending?: boolean;
  pendingActionType?: "ready" | "complete" | null;
  pendingActionOrderId?: string | null;
  onMarkReady?: (order: OrderDetail) => Promise<void>;
  onComplete?: (order: OrderDetail) => Promise<void>;
  onVerifyTakeawayPickup?: (order: OrderDetail) => void;
  onOpenCashConfirm?: (order: OrderDetail) => void;
  onOpenCancel?: (order: OrderDetail) => void;
  onCloseMobile?: () => void;
  className?: string;
}

/**
 * OrderDetailPanel — Panel chi tiết đơn hàng chuẩn Modern Desktop POS:
 * - Header: Mã đơn #004, nhãn bàn/mang đi, thời gian nhận & phương thức thanh toán, status badge
 * - Body: Danh sách món với badge số lượng 1x, giá tiền, thẻ ghi chú amber nổi bật
 * - Footer: Tổng tiền lớn xanh emerald (#35977D) + các nút CTA nghiệp vụ an toàn (CTA chính + Nút Hủy đơn phụ)
 */
export const OrderDetailPanel: React.FC<OrderDetailPanelProps> = ({
  order,
  isLoadingDetail = false,
  showFullReceivedAt = false,
  isActionPending = false,
  pendingActionType = null,
  pendingActionOrderId = null,
  onMarkReady,
  onComplete,
  onVerifyTakeawayPickup,
  onOpenCashConfirm,
  onOpenCancel,
  className = "",
}) => {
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
  const ticketDisplay =
    order.ticketNo !== null && order.ticketNo !== undefined
      ? `#${String(order.ticketNo).padStart(3, "0")}`
      : `#${order.id.slice(0, 6).toUpperCase()}`;

  const formattedTotal =
    new Intl.NumberFormat("vi-VN").format(order.totalVnd) + " đ";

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
      className={`flex flex-col h-full min-h-0 bg-white lg:rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden ${className}`}
    >
      {/* 1. Header chi tiết phiếu đơn */}
      <div className="p-4 md:p-5 border-b border-slate-100 shrink-0">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <h3 className="text-lg md:text-xl font-bold text-slate-900 tracking-tight tabular-nums">
              {ticketDisplay}
            </h3>
            {isDineIn ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 border-0 text-[11px] font-medium leading-none">
                <MapPin className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                <span>{order.table?.label || "Tại bàn"}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 border-0 text-[11px] font-medium leading-none">
                <ShoppingBag className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                <span>Mang đi</span>
              </span>
            )}
          </div>

          {/* Trạng thái + Nút Hủy đơn */}
          <div className="flex items-center gap-1.5 shrink-0">
            {isHeld &&
              order.status !== "payment_exception" &&
              (order.status as string) !== "exception" && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium leading-none bg-rose-50 text-rose-600 border-0">
                  <AlertCircle
                    className="w-3.5 h-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span>Cần đối soát</span>
                </span>
              )}
            <OwnerStatusBadge status={order.status} />
          </div>
        </div>
        <div className="flex items-center gap-3 mt-2 text-xs text-slate-500 flex-1 justify-between w-full">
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

      {/* 2. Danh sách món ăn trong phiếu đơn */}
      <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-3 focus:outline-none custom-scrollbar">
        <div className="flex items-center justify-between mb-2">
          <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Chi tiết món ({order.itemCount} phần)
          </h4>
        </div>

        <div className="divide-y divide-slate-100">
          {order.lines && order.lines.length > 0 ? (
            order.lines.map((line) => {
              const formattedLineTotal =
                new Intl.NumberFormat("vi-VN").format(line.lineTotalVnd) + " đ";

              return (
                <div
                  key={line.id}
                  className="py-3 first:pt-1 last:pb-1 flex items-start justify-between gap-3"
                >
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <span className="px-2 py-0.5 rounded-lg bg-slate-100 border-0 text-xs font-semibold text-slate-800 shrink-0 mt-0.5 tabular-nums">
                      {line.quantity}×
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900 leading-snug">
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
                        <p className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200/60 text-[11px] font-medium">
                          <StickyNote
                            className="w-3 h-3 shrink-0"
                            aria-hidden="true"
                          />
                          <span>Ghi chú: {line.note}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  <span className="text-sm font-bold text-slate-900 shrink-0 mt-0.5 tabular-nums">
                    {formattedLineTotal}
                  </span>
                </div>
              );
            })
          ) : (
            <p className="text-xs text-slate-400 py-3 text-center">
              Không có chi tiết dòng món
            </p>
          )}
        </div>

        {/* Ghi chú chung của toàn đơn */}
        {order.note && (
          <div className="mt-3 p-3 bg-amber-50/80 border border-amber-200/70 rounded-xl text-xs text-amber-900">
            <p className="font-bold flex items-center gap-1 mb-0.5">
              <AlertCircle
                className="w-3.5 h-3.5 text-amber-700"
                aria-hidden="true"
              />
              <span>Ghi chú từ khách:</span>
            </p>
            <p className="mt-0.5 text-amber-800">{order.note}</p>
          </div>
        )}
      </div>

      {/* 3. Tóm tắt tổng tiền & Hành động chuyển trạng thái */}
      <div className="p-4 md:p-5 border-t border-slate-100 bg-slate-50/50 space-y-3 shrink-0 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] md:pb-5">
        <div className="flex items-center justify-between mb-4">
          <span className="text-sm font-medium text-slate-600">
            Tổng tiền:
          </span>
          <span className="text-2xl md:text-3xl font-bold tracking-tight text-[#35977D] tabular-nums">
            {formattedTotal}
          </span>
        </div>

        {/* =====================================================================
            HÀNH ĐỘNG HỢP LỆ THEO TỪNG TRẠNG THÁI (P3-G02 / P3-C02)
            F08 / P4-C04: Nếu đơn đang bị tạm giữ đối soát thanh toán (isHeld),
            máy chủ chặn toàn bộ chuyển trạng thái (409 PAYMENT_REVIEW_REQUIRED).
            Khóa nút và hiển thị cảnh báo đối soát.
           ===================================================================== */}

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
            {/* 1. Trạng thái ACCEPTED: Tuyệt đối không có nút per-card Start */}
            {order.status === "accepted" && (
              <div className="space-y-2">
                <div className="p-3 rounded-xl bg-slate-100 text-slate-600 text-xs leading-relaxed text-center font-medium">
                  Đơn đang chờ làm. Bấm{" "}
                  <strong className="text-slate-800">
                    &ldquo;Nhận đơn tiếp theo&rdquo;
                  </strong>{" "}
                  ở danh sách để tiếp nhận theo đúng thứ tự.
                </div>
                {canCancelDineIn && (
                  <button
                    type="button"
                    disabled={isActionPending}
                    onClick={() => onOpenCancel?.(order)}
                    className="w-full h-11 px-3 rounded-xl border border-rose-200 text-rose-600 bg-white hover:bg-rose-50 active:scale-[0.99] text-sm font-semibold flex items-center justify-center gap-1.5 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 disabled:opacity-50"
                    aria-label={`Hủy đơn hàng ${ticketDisplay}`}
                    data-testid="order-detail-cancel-button"
                  >
                    <span>Hủy đơn</span>
                  </button>
                )}
              </div>
            )}

            {/* 2. Trạng thái PREPARING: Nút "Đã làm xong" */}
            {order.status === "preparing" && (
              <div className="space-y-2">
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
                      <Bell className="w-4 h-4" aria-hidden="true" />
                      <span>Đã làm xong (Chuyển sang Sẵn sàng)</span>
                    </>
                  )}
                </button>
                {canCancelDineIn && (
                  <button
                    type="button"
                    disabled={isActionPending}
                    onClick={() => onOpenCancel?.(order)}
                    className="w-full h-11 px-3 rounded-xl border border-rose-200 text-rose-600 bg-white hover:bg-rose-50 active:scale-[0.99] text-sm font-semibold flex items-center justify-center gap-1.5 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 disabled:opacity-50"
                    aria-label={`Hủy đơn hàng ${ticketDisplay}`}
                    data-testid="order-detail-cancel-button"
                  >
                    <span>Hủy đơn</span>
                  </button>
                )}
              </div>
            )}

            {/* 3. Trạng thái READY: Phục vụ */}
            {order.status === "ready" && isDineIn && (
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={isActionPending}
                  onClick={() => onComplete?.(order)}
                  className="w-full h-11 bg-[#35977D] hover:bg-[#2B836B] active:scale-[0.99] text-white rounded-xl text-sm font-semibold flex items-center justify-center gap-2 shadow-none transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35977D] disabled:opacity-50"
                  aria-label="Xác nhận đã phục vụ món ra bàn"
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
                      <span>Đã phục vụ ra bàn (Hoàn thành)</span>
                    </>
                  )}
                </button>
                {canCancelDineIn && (
                  <button
                    type="button"
                    disabled={isActionPending}
                    onClick={() => onOpenCancel?.(order)}
                    className="w-full h-11 px-3 rounded-xl border border-rose-200 text-rose-600 bg-white hover:bg-rose-50 active:scale-[0.99] text-sm font-semibold flex items-center justify-center gap-1.5 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 disabled:opacity-50"
                    aria-label={`Hủy đơn hàng ${ticketDisplay}`}
                    data-testid="order-detail-cancel-button"
                  >
                    <span>Hủy đơn</span>
                  </button>
                )}
              </div>
            )}

            {/* Takeaway Ready: Kích hoạt CTA Xác minh mã & Giao món */}
            {order.status === "ready" && !isDineIn && (
              <button
                type="button"
                disabled={isActionPending}
                onClick={() => onVerifyTakeawayPickup?.(order)}
                className="w-full h-11 bg-[#35977D] hover:bg-[#2B836B] active:scale-[0.99] text-white rounded-xl text-sm font-semibold flex items-center justify-center gap-2 shadow-none transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35977D] disabled:opacity-50"
                aria-label="Xác minh mã nhận món và hoàn tất giao món"
              >
                <PackageCheck className="w-4 h-4" aria-hidden="true" />
                <span>Xác minh nhận món & Giao đơn</span>
              </button>
            )}

            {/* 4. Trạng thái COMPLETED: Read-only */}
            {order.status === "completed" && (
              <div className="p-3.5 rounded-xl bg-emerald-500/10 text-[#35977D] text-xs font-bold text-center flex items-center justify-center gap-1.5 border-0">
                <CheckCircle2 className="w-4 h-4 text-[#35977D]" />
                <span>Đơn hàng đã hoàn tất phục vụ</span>
              </div>
            )}

            {/* 5. Trạng thái CANCELLED: Read-only kèm thông tin audit */}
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

            {/* 6. Trạng thái PAYMENT_EXCEPTION: Đối soát */}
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

            {/* 7. Trạng thái PENDING_PAYMENT */}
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

                {/* CTA Xác nhận đã nhận tiền mặt cho đơn Mang đi */}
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
