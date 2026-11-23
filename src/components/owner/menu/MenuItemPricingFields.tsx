import { Info, Layers, Plus, Tag, Trash2 } from "lucide-react";
import type { useOwnerMenuItemForm } from "./use-owner-menu-item-form";

type Props = Pick<ReturnType<typeof useOwnerMenuItemForm>,
  | "priceMode"
  | "isSubmitting"
  | "handleSelectPriceMode"
  | "priceDisplay"
  | "setPriceDisplay"
  | "formatNumberInput"
  | "errors"
  | "setErrors"
  | "handleQuick3Sizes"
  | "handleAddVariant"
  | "variants"
  | "handleVariantChange"
  | "parseNumberInput"
  | "handleSetDefaultVariant"
  | "handleRemoveVariant"
>;

export function MenuItemPricingFields({ form }: { form: Props }) {
  const {
    priceMode,
    isSubmitting,
    handleSelectPriceMode,
    priceDisplay,
    setPriceDisplay,
    formatNumberInput,
    errors,
    setErrors,
    handleQuick3Sizes,
    handleAddVariant,
    variants,
    handleVariantChange,
    parseNumberInput,
    handleSetDefaultVariant,
    handleRemoveVariant,
  } = form;

  return (
    <div className="p-4 rounded-2xl bg-[#FAFBFB] border border-[#E9ECEA] space-y-3.5">
      <div>
        <label className="text-xs font-bold text-[#1D2522] uppercase tracking-wider block">
          Cách tính giá <span className="text-[#B42318]">*</span>
        </label>
        <p className="text-[11px] text-[#727B77] mt-0.5">
          Chọn định dạng giá cố định một mức hoặc thiết lập nhiều size với
          giá riêng biệt.
        </p>
      </div>

      {/* Bộ chọn chế độ tính giá Radio */}
      <div
        className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
        role="radiogroup"
        aria-label="Cách tính giá món ăn"
      >
        <button
          type="button"
          role="radio"
          aria-checked={priceMode === "single"}
          disabled={isSubmitting}
          onClick={() => handleSelectPriceMode("single")}
          className={`p-3 rounded-xl border flex items-center gap-3 text-left transition-all ${
            priceMode === "single"
              ? "bg-white border-[#35977D] shadow-xs ring-1 ring-[#35977D]"
              : "bg-[#F7F8F7] border-[#E9ECEA] hover:bg-white text-[#727B77]"
          }`}
        >
          <div
            className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
              priceMode === "single"
                ? "border-[#1D725E] bg-[#1D725E]"
                : "border-[#CBD5E1] bg-white"
            }`}
          >
            {priceMode === "single" && (
              <div className="w-1.5 h-1.5 rounded-full bg-white" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <Tag
                className={`w-3.5 h-3.5 ${priceMode === "single" ? "text-[#1D725E]" : "text-[#727B77]"}`}
              />
              <span
                className={`text-xs font-bold ${priceMode === "single" ? "text-[#1D2522]" : "text-[#55605C]"}`}
              >
                Một giá cố định
              </span>
            </div>
            <p className="text-[10px] text-[#727B77] mt-0.5">
              Phù hợp món ăn thông thường không chia size
            </p>
          </div>
        </button>

        <button
          type="button"
          role="radio"
          aria-checked={priceMode === "variants"}
          disabled={isSubmitting}
          onClick={() => handleSelectPriceMode("variants")}
          className={`p-3 rounded-xl border flex items-center gap-3 text-left transition-all ${
            priceMode === "variants"
              ? "bg-white border-[#35977D] shadow-xs ring-1 ring-[#35977D]"
              : "bg-[#F7F8F7] border-[#E9ECEA] hover:bg-white text-[#727B77]"
          }`}
        >
          <div
            className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
              priceMode === "variants"
                ? "border-[#1D725E] bg-[#1D725E]"
                : "border-[#CBD5E1] bg-white"
            }`}
          >
            {priceMode === "variants" && (
              <div className="w-1.5 h-1.5 rounded-full bg-white" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <Layers
                className={`w-3.5 h-3.5 ${priceMode === "variants" ? "text-[#1D725E]" : "text-[#727B77]"}`}
              />
              <span
                className={`text-xs font-bold ${priceMode === "variants" ? "text-[#1D2522]" : "text-[#55605C]"}`}
              >
                Nhiều size / biến thể
              </span>
            </div>
            <p className="text-[10px] text-[#727B77] mt-0.5">
              Tô nhỏ, vừa, lớn, đặc biệt có giá riêng
            </p>
          </div>
        </button>
      </div>

      {/* Trường nhập giá khi chọn "MỘT GIÁ CỐ ĐỊNH" */}
      {priceMode === "single" && (
        <div className="space-y-1 pt-1">
          <label
            htmlFor="item-price"
            className="text-xs font-semibold text-[#1D2522]"
          >
            Giá bán (VND) <span className="text-[#B42318]">*</span>
          </label>
          <div className="relative">
            <input
              id="item-price"
              type="text"
              disabled={isSubmitting}
              value={priceDisplay}
              onChange={(e) => {
                setPriceDisplay(formatNumberInput(e.target.value));
                if (errors.price)
                  setErrors((prev) => ({ ...prev, price: "" }));
              }}
              placeholder="35.000"
              className={`w-full h-10 pl-3 pr-8 rounded-xl border text-sm text-[#1D2522] placeholder-[#727B77] bg-white focus:outline-none transition-colors ${
                errors.price
                  ? "border-[#FDA29B] focus:ring-2 focus:ring-[#FDA29B]"
                  : "border-[#E9ECEA] focus:ring-2 focus:ring-[#35977D]"
              }`}
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[#727B77] pointer-events-none">
              đ
            </span>
          </div>
          {errors.price && (
            <p className="text-[11px] text-[#B42318]">{errors.price}</p>
          )}
        </div>
      )}

      {/* Bảng nhập size khi chọn "NHIỀU SIZE / BIẾN THỂ" */}
      {priceMode === "variants" && (
        <div className="space-y-3 pt-1">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] text-[#55605C]">
              <Info className="w-3.5 h-3.5 text-[#35977D] shrink-0" />
              <span>
                Mỗi size có giá bán riêng. Khách sẽ chọn một size khi gọi
                món.
              </span>
            </div>

            <div className="flex items-center gap-2 self-end sm:self-auto">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleQuick3Sizes}
                className="h-8 px-2.5 rounded-lg bg-[#F7F8F7] hover:bg-[#E8F4F0] text-[#55605C] hover:text-[#1D725E] border border-[#E9ECEA] text-xs font-semibold flex items-center gap-1 transition-colors"
                title="Điền sẵn gợi ý 3 size: Thường, Vừa, Đặc biệt (không đặt giá giả)"
              >
                <span>Tạo nhanh 3 size</span>
              </button>

              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleAddVariant}
                className="h-8 px-2.5 rounded-lg bg-[#E8F4F0] text-[#1D725E] hover:bg-[#1D725E] hover:text-white text-xs font-bold flex items-center gap-1 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Thêm size</span>
              </button>
            </div>
          </div>

          {errors.variants && (
            <div className="p-2.5 rounded-xl bg-[#FEF3F2] border border-[#FECDCA] text-xs text-[#B42318]">
              {errors.variants}
            </div>
          )}

          {variants.length === 0 ? (
            <div className="p-4 rounded-xl bg-white border border-dashed border-[#E9ECEA] text-center text-xs text-[#727B77]">
              Chưa có size nào. Bấm{" "}
              <strong>&quot;Tạo nhanh 3 size&quot;</strong> hoặc{" "}
              <strong>&quot;+ Thêm size&quot;</strong> để bắt đầu.
            </div>
          ) : (
            <div className="rounded-xl border border-[#E9ECEA] bg-white overflow-hidden shadow-2xs divide-y divide-[#E9ECEA]">
              {/* Header bảng trên màn hình lớn */}
              <div className="hidden sm:grid sm:grid-cols-12 gap-2 px-3 py-2 bg-[#F7F8F7] text-[11px] font-bold text-[#727B77] uppercase tracking-wider">
                <div className="col-span-5">Tên size / biến thể *</div>
                <div className="col-span-3">Giá bán (VND) *</div>
                <div className="col-span-2 text-center">Mặc định</div>
                <div className="col-span-1 text-center">Bán?</div>
                <div className="col-span-1 text-right">Xóa</div>
              </div>

              {/* Danh sách các dòng size */}
              {variants.map((v, idx) => {
                const nameErr = errors[`variant_name_${idx}`];
                const priceErr = errors[`variant_price_${idx}`];

                return (
                  <div
                    key={v.id || idx}
                    className="p-3 sm:px-3 sm:py-2.5 flex flex-col sm:grid sm:grid-cols-12 gap-2 sm:items-center hover:bg-[#FAFBFB] transition-colors"
                  >
                    {/* 1. Tên size */}
                    <div className="sm:col-span-5 space-y-1">
                      <label className="text-[11px] font-semibold text-[#1D2522] sm:hidden block">
                        Tên size *
                      </label>
                      <input
                        type="text"
                        disabled={isSubmitting}
                        value={v.name}
                        onChange={(e) =>
                          handleVariantChange(idx, "name", e.target.value)
                        }
                        placeholder="Ví dụ: Thường, Lớn, Đặc biệt..."
                        className={`w-full h-8 px-2.5 rounded-lg border text-xs bg-white text-[#1D2522] focus:outline-none transition-colors ${
                          nameErr
                            ? "border-[#FDA29B] focus:ring-1 focus:ring-[#FDA29B]"
                            : "border-[#E9ECEA] focus:ring-1 focus:ring-[#35977D]"
                        }`}
                      />
                      {nameErr && (
                        <p className="text-[10px] text-[#B42318]">
                          {nameErr}
                        </p>
                      )}
                    </div>

                    {/* 2. Giá bán VND */}
                    <div className="sm:col-span-3 space-y-1">
                      <label className="text-[11px] font-semibold text-[#1D2522] sm:hidden block">
                        Giá bán (VND) *
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          disabled={isSubmitting}
                          value={formatNumberInput(v.priceVnd)}
                          onChange={(e) =>
                            handleVariantChange(
                              idx,
                              "priceVnd",
                              parseNumberInput(e.target.value),
                            )
                          }
                          placeholder="35.000"
                          className={`w-full h-8 pl-2 pr-6 rounded-lg border text-xs bg-white text-[#1D2522] focus:outline-none transition-colors ${
                            priceErr
                              ? "border-[#FDA29B] focus:ring-1 focus:ring-[#FDA29B]"
                              : "border-[#E9ECEA] focus:ring-1 focus:ring-[#35977D]"
                          }`}
                        />
                        <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-bold text-[#727B77] pointer-events-none">
                          đ
                        </span>
                      </div>
                      {priceErr && (
                        <p className="text-[10px] text-[#B42318]">
                          {priceErr}
                        </p>
                      )}
                    </div>

                    {/* Thao tác phụ: Mặc định, Bán?, Xóa */}
                    <div className="sm:col-span-4 flex items-center justify-between sm:justify-around pt-1 sm:pt-0 border-t sm:border-t-0 border-[#F2F4F2]">
                      {/* Radio Mặc định */}
                      <div
                        className="flex items-center gap-1.5"
                        title="Chọn size gợi ý mặc định khi mở món"
                      >
                        <button
                          type="button"
                          role="radio"
                          aria-checked={v.isDefault}
                          disabled={isSubmitting}
                          onClick={() => handleSetDefaultVariant(idx)}
                          className={`w-5 h-5 rounded-full border flex items-center justify-center transition-colors ${
                            v.isDefault
                              ? "border-[#1D725E] bg-[#1D725E]"
                              : "border-[#CBD5E1] bg-white hover:border-[#1D725E]"
                          }`}
                          aria-label={`Đặt size ${v.name || idx + 1} làm mặc định`}
                        >
                          {v.isDefault && (
                            <div className="w-2 h-2 rounded-full bg-white" />
                          )}
                        </button>
                        <span className="text-xs sm:hidden font-medium text-[#55605C]">
                          Mặc định
                        </span>
                      </div>

                      {/* Switch Bán? */}
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() =>
                          handleVariantChange(idx, "isActive", !v.isActive)
                        }
                        className={`h-7 px-2 rounded-lg text-[10px] font-semibold border flex items-center gap-1 transition-colors ${
                          v.isActive !== false
                            ? "bg-[#E8F4F0] border-[#35977D]/30 text-[#1D725E]"
                            : "bg-[#FEF3F2] border-[#FECDCA] text-[#B42318]"
                        }`}
                        title={
                          v.isActive !== false
                            ? "Đang bán (bấm để ngưng phục vụ size này)"
                            : "Đang tạm ngưng size này (bấm để bán lại)"
                        }
                      >
                        <span>
                          {v.isActive !== false ? "Đang bán" : "Ngừng"}
                        </span>
                      </button>

                      {/* Nút Xóa size */}
                      <button
                        type="button"
                        disabled={isSubmitting || variants.length <= 1}
                        onClick={() => handleRemoveVariant(idx)}
                        className="w-7 h-7 rounded-lg text-[#727B77] hover:text-[#B42318] hover:bg-[#FEF3F2] flex items-center justify-center transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                        aria-label={`Xóa size ${v.name || idx + 1}`}
                        title={
                          variants.length <= 1
                            ? "Cần giữ ít nhất 1 size"
                            : `Xóa size ${v.name || idx + 1}`
                        }
                      >
                        <Trash2
                          className="w-3.5 h-3.5"
                          aria-hidden="true"
                        />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
