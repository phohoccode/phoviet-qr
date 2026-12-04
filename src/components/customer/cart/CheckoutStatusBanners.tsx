import { AlertCircle, AlertTriangle, ArrowRight, Clock, Lock, RefreshCw } from "lucide-react";
import type { DineInCheckoutInstance } from "../order/useDineInCheckout";
import type { SubmitAvailability } from "../../shared/admission-types";
import type { TableUnverifiedReason } from "../table-entry-state";

interface CheckoutStatusBannersProps {
  checkout: Pick<DineInCheckoutInstance, "error" | "status" | "retryUncertainOrder">;
  isTakeaway: boolean;
  isPaused: boolean;
  isOverloaded: boolean;
  isRateLimited: boolean;
  isMenuChanged: boolean;
  isTableInUse: boolean;
  countdown: number;
  submitAvailability?: SubmitAvailability;
  admissionMessage?: string | null;
  unverifiedReason?: TableUnverifiedReason;
  onBackToCart?: () => void;
  onConfirmPriceChanges?: () => void;
  canConfirmPriceChanges?: boolean;
  onGoToVerifyTable?: () => void;
  onRefreshTableStatus?: () => void;
}

export function CheckoutStatusBanners({
  checkout,
  isTakeaway,
  isPaused,
  isOverloaded,
  isRateLimited,
  isMenuChanged,
  isTableInUse,
  countdown,
  submitAvailability,
  admissionMessage,
  unverifiedReason = "pin_required",
  onBackToCart,
  onConfirmPriceChanges,
  canConfirmPriceChanges = false,
  onGoToVerifyTable,
  onRefreshTableStatus,
}: CheckoutStatusBannersProps) {
  return (
    <>
      {/* Cảnh báo tạm dừng nhận đơn theo chế độ phục vụ */}
      {isPaused && (
        <div
          role="status"
          aria-live="polite"
          className="p-3.5 rounded-xl bg-[#FEF6EE] border border-[#F9DBAF] flex items-start gap-2.5 text-xs text-[#8A4D00]"
        >
          <AlertCircle
            className="w-4 h-4 text-[#B54708] shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="flex-1">
            <p className="font-bold text-[#B54708]">
              {isTakeaway
                ? "Quán đang tạm dừng nhận đơn mang đi"
                : "Quán đang tạm dừng nhận đơn tại bàn"}
            </p>
            <p className="text-[11px] mt-0.5 text-[#8A4D00] leading-relaxed">
              {admissionMessage ||
                (submitAvailability?.state === "paused"
                  ? submitAvailability.message
                  : null) ||
                "Hiện tại quán đang tạm ngưng tiếp nhận đơn mới. Quý khách vui lòng kiểm tra lại sau hoặc liên hệ nhân viên."}
            </p>
          </div>
        </div>
      )}

      {/* Cảnh báo quá tải / HTTP 503 / STORE_AT_CAPACITY */}
      {isOverloaded && (
        <div
          role="status"
          aria-live="polite"
          className="p-3.5 rounded-xl bg-[#FEF3F2] border border-[#FECDCA] flex items-start gap-2.5 text-xs text-[#B42318]"
        >
          <AlertCircle
            className="w-4 h-4 text-[#D92D20] shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="flex-1">
            <p className="font-bold text-[#D92D20]">Quán đang bận</p>
            <p className="text-[11px] mt-0.5 text-[#B42318] leading-relaxed">
              Vui lòng kiểm tra trạng thái đơn trước khi đặt lại.
            </p>
          </div>
        </div>
      )}

      {/* Cảnh báo giới hạn tần suất thao tác (HTTP 429 Rate Limiting) */}
      {isRateLimited && (
        <div
          role="status"
          aria-live="polite"
          className="p-3.5 rounded-xl bg-[#FEF6EE] border border-[#F9DBAF] flex items-start gap-2.5 text-xs text-[#8A4D00]"
        >
          <Clock
            className="w-4 h-4 text-[#B54708] shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="flex-1">
            <p className="font-bold text-[#B54708]">Bạn thao tác hơi nhanh</p>
            <p className="text-[11px] mt-0.5 text-[#8A4D00] leading-relaxed">
              Vui lòng thử lại sau
              {countdown > 0 ? ` (${countdown} giây)` : ""}.
            </p>
          </div>
        </div>
      )}

      {/* Cảnh báo thay đổi giá món hoặc tình trạng hết hàng (PRICE_CHANGED / ITEM_UNAVAILABLE) */}
      {isMenuChanged && (
        <div
          role="status"
          aria-live="polite"
          className="p-3.5 rounded-xl bg-[#FEF3F2] border border-[#FECDCA] text-xs text-[#B42318] space-y-2"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-[#D92D20] shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-bold text-[#D92D20]">Thực đơn đã thay đổi</p>
              <p className="text-[11px] mt-0.5 text-[#B42318] leading-relaxed">
                {checkout.error?.message ||
                  "Giá món ăn hoặc tình trạng món đã được cập nhật. Vui lòng xem lại giỏ hàng trước khi tiếp tục."}
              </p>
            </div>
          </div>
          {onConfirmPriceChanges && canConfirmPriceChanges ? (
            <button
              type="button"
              onClick={onConfirmPriceChanges}
              className="w-full h-9 rounded-lg bg-[#D92D20] hover:bg-[#B42318] text-white text-xs font-bold transition-colors flex items-center justify-center gap-1.5 shadow-xs"
            >
              <span>Cập nhật theo thực đơn mới</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : onBackToCart ? (
            <button
              type="button"
              onClick={onBackToCart}
              className="w-full h-9 rounded-lg bg-[#D92D20] hover:bg-[#B42318] text-white text-xs font-bold transition-colors flex items-center justify-center gap-1.5 shadow-xs"
            >
              <span>Xem lại giỏ hàng</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : null}
        </div>
      )}

      {/* Cảnh báo Bàn đang được sử dụng (TABLE_IN_USE) */}
      {isTableInUse && (
        <div
          role="alert"
          aria-live="polite"
          className="p-4 rounded-2xl bg-[#FEF6EE] border border-[#F9DBAF] space-y-3 animate-dialog-card-in"
        >
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#FFF4E5] text-[#B54708] flex items-center justify-center shrink-0 shadow-xs">
              <Lock className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="flex-1">
              <p className="font-bold text-sm text-[#8A4D00]">
                Bàn đang có khách dùng
              </p>
              <p className="text-xs text-[#8A4D00] mt-0.5 leading-relaxed">
                Bàn này đã có người đặt món. Nếu đi cùng nhóm, bạn có thể nhờ
                người đã đặt gọi thêm hoặc liên hệ nhân viên.
              </p>
            </div>
          </div>

          {onBackToCart && (
            <div className="pt-2 border-t border-[#F9DBAF]/60 flex items-center gap-2">
              <button
                type="button"
                onClick={onBackToCart}
                className="flex-1 h-9 rounded-xl bg-white hover:bg-[#F7F8F7] border border-[#F9DBAF] text-xs font-bold text-[#8A4D00] transition-colors"
              >
                Xem giỏ hàng
              </button>
            </div>
          )}
        </div>
      )}

      {/* Lỗi thông thường khác từ checkout hook */}
      {checkout.error &&
        !isMenuChanged &&
        !isRateLimited &&
        !isOverloaded &&
        !isTableInUse && (
          <div className="p-3.5 rounded-xl bg-[#FEF3F2] border border-[#FECDCA] text-xs text-[#B42318] space-y-2">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-[#D92D20] shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="font-bold">Lỗi gửi đơn đặt món</p>
                <p className="text-[11px] mt-0.5 text-[#B42318] leading-relaxed">
                  {checkout.error.code === "SESSION_REQUIRED" &&
                  unverifiedReason !== "pin_required"
                    ? unverifiedReason === "location_required"
                      ? "Vui lòng xác nhận vị trí tại quán để tiếp tục."
                      : unverifiedReason === "session_unopened"
                        ? "Bàn chưa mở lượt phục vụ. Vui lòng nhờ nhân viên mở bàn."
                        : "Vui lòng kiểm tra lại trạng thái bàn trước khi đặt món."
                    : checkout.error.message}
                </p>
              </div>
            </div>

            {checkout.error.isSessionError &&
              (unverifiedReason === "pin_required" ||
              unverifiedReason === "location_required"
                ? onGoToVerifyTable && (
                    <button
                      type="button"
                      onClick={onGoToVerifyTable}
                      className="text-xs font-bold text-[#D92D20] underline hover:text-[#912018] inline-flex items-center gap-1"
                    >
                      <span>
                        {unverifiedReason === "location_required"
                          ? "Xác nhận vị trí bàn"
                          : "Nhập lại mã PIN bàn"}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )
                : onRefreshTableStatus && (
                    <button
                      type="button"
                      onClick={onRefreshTableStatus}
                      className="text-xs font-bold text-[#D92D20] underline hover:text-[#912018] inline-flex items-center gap-1"
                    >
                      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Kiểm tra lại trạng thái bàn</span>
                    </button>
                  ))}
          </div>
        )}

      {/* Trạng thái UNCERTAIN khi mất mạng / timeout */}
      {checkout.status === "uncertain" && (
        <div
          role="status"
          aria-live="polite"
          className="p-3.5 rounded-xl bg-[#FEF6EE] border border-[#F9DBAF] text-xs text-[#8A4D00] space-y-2"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-[#B54708] shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-bold text-[#B54708]">
                Đang kiểm tra kết quả đơn hàng
              </p>
              <p className="text-[11px] mt-0.5 text-[#8A4D00] leading-relaxed">
                Mạng vừa bị gián đoạn nên chưa rõ đơn đã gửi thành công hay
                chưa. Bấm nút bên dưới để kiểm tra lại mà không lo gửi trùng
                đơn.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={checkout.retryUncertainOrder}
            className="w-full h-10 rounded-xl bg-[#1D725E] hover:bg-[#165B4B] text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors shadow-xs"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Kiểm tra lại trạng thái đơn</span>
          </button>
        </div>
      )}
    </>
  );
}
