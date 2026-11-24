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
    <div className="p-3.5 rounded-xl bg-slate-50/60 border border-slate-200/75 space-y-3 shadow-none">
      <div>
        <label className="text-xs font-bold text-slate-900 uppercase tracking-wider block">
          Cách tính giá <span className="text-rose-600">*</span>
        </label>
        <p className="text-[11px] text-slate-500 mt-0.5">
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
          className={`p-2.5 rounded-xl border flex flex-col justify-between text-left transition-all ${
            priceMode === "single"
              ? "bg-white border-[#1B6B56] shadow-none ring-1 ring-[#1B6B56]"
              : "bg-white border-slate-200 hover:bg-slate-50 text-slate-600"
          }`}
        >
          <div className="flex items-center justify-between w-full">
            <div className="flex items-center gap-1.5 min-w-0">
              <Tag
                className={`w-3.5 h-3.5 shrink-0 ${priceMode === "single" ? "text-[#1B6B56]" : "text-slate-400"}`}
              />
              <span
                className={`text-xs font-bold truncate ${priceMode === "single" ? "text-slate-900" : "text-slate-700"}`}
              >
                Một giá cố định
              </span>
            </div>
            <div
              className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                priceMode === "single"
                  ? "border-[#1B6B56] bg-[#1B6B56]"
                  : "border-slate-300 bg-white"
              }`}
            >
              {priceMode === "single" && (
                <div className="w-1.5 h-1.5 rounded-full bg-white" />
              )}
            </div>
          </div>
          <p className="text-[10px] text-slate-500 mt-1 leading-snug">
            Phù hợp món ăn thông thường không chia cỡ
          </p>
        </button>

        <button
          type="button"
          role="radio"
          aria-checked={priceMode === "variants"}
          disabled={isSubmitting}
          onClick={() => handleSelectPriceMode("variants")}
          className={`p-2.5 rounded-xl border flex flex-col justify-between text-left transition-all ${
            priceMode === "variants"
              ? "bg-white border-[#1B6B56] shadow-none ring-1 ring-[#1B6B56]"
              : "bg-white border-slate-200 hover:bg-slate-50 text-slate-600"
          }`}
        >
          <div className="flex items-center justify-between w-full">
            <div className="flex items-center gap-1.5 min-w-0">
              <Layers
                className={`w-3.5 h-3.5 shrink-0 ${priceMode === "variants" ? "text-[#1B6B56]" : "text-slate-400"}`}
              />
              <span
                className={`text-xs font-bold truncate ${priceMode === "variants" ? "text-slate-900" : "text-slate-700"}`}
              >
                Nhiều size / biến thể
              </span>
            </div>
            <div
              className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                priceMode === "variants"
                  ? "border-[#1B6B56] bg-[#1B6B56]"
                  : "border-slate-300 bg-white"
              }`}
            >
              {priceMode === "variants" && (
                <div className="w-1.5 h-1.5 rounded-full bg-white" />
              )}
            </div>
          </div>
          <p className="text-[10px] text-slate-500 mt-1 leading-snug">
            Tô nhỏ, vừa, lớn, đặc biệt có giá riêng
          </p>
        </button>
      </div>

      {/* Trường nhập giá khi chọn "MỘT GIÁ CỐ ĐỊNH" */}
      {priceMode === "single" && (
        <div className="pt-1">
          <label
            htmlFor="item-price"
            className="text-xs font-semibold text-slate-800 block mb-1.5"
          >
            Giá bán (VND) <span className="text-rose-600">*</span>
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
              className={`w-full h-10 pl-3.5 pr-8 rounded-xl border text-base md:text-sm font-bold text-[#1B6B56] tabular-nums placeholder:text-slate-400 bg-white focus:outline-none transition-colors ${
                errors.price
                  ? "border-rose-300 focus:ring-2 focus:ring-rose-200"
                  : "border-slate-200 focus:border-[#1B6B56] focus:ring-2 focus:ring-[#1B6B56]/15"
              }`}
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 pointer-events-none">
              đ
            </span>
          </div>
          {errors.price && (
            <p className="text-[11px] text-rose-600 font-medium mt-1">{errors.price}</p>
          )}
        </div>
      )}

      {/* Bảng nhập cỡ khi chọn "NHIỀU SIZE / BIẾN THỂ" */}
      {priceMode === "variants" && (
        <div className="space-y-3 pt-1">
          {/* Hướng dẫn ngắn */}
          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 bg-emerald-50/60 p-2 px-2.5 rounded-xl border border-emerald-100/80">
            <Info className="w-3.5 h-3.5 text-[#1B6B56] shrink-0" />
            <span>
              Mỗi size có giá bán riêng. Khách sẽ chọn một size khi gọi
              món.
            </span>
          </div>

          {/* Thanh công cụ hành động: Tiêu đề + 2 nút thao tác */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
              <span>Danh sách size</span>
              <span className="px-1.5 py-0.5 rounded-full bg-slate-200/80 text-slate-700 text-[10px] font-bold tabular-nums">
                {variants.length}
              </span>
            </span>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleQuick3Sizes}
                className="h-8 px-3 rounded-xl bg-slate-100 hover:bg-slate-200/70 text-slate-800 border-0 text-xs font-semibold flex items-center gap-1 transition-all whitespace-nowrap shadow-none"
                title="Điền sẵn gợi ý 3 size: Thường, Vừa, Đặc biệt (không đặt giá giả)"
              >
                <span>Tạo nhanh 3 size</span>
              </button>

              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleAddVariant}
                className="h-8 px-3 rounded-xl bg-slate-100 hover:bg-slate-200/70 text-slate-800 border-0 text-xs font-semibold flex items-center gap-1 transition-all whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
                <span>Thêm size</span>
              </button>
            </div>
          </div>

          {errors.variants && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
              {errors.variants}
            </div>
          )}

          {variants.length === 0 ? (
            <div className="p-4 rounded-xl bg-white border border-dashed border-slate-200 text-center text-xs text-slate-500">
              Chưa có size nào. Bấm{" "}
              <strong className="text-slate-800">&quot;Tạo nhanh 3 size&quot;</strong> hoặc{" "}
              <strong className="text-[#1B6B56]">&quot;+ Thêm size&quot;</strong> để bắt đầu.
            </div>
          ) : (
            <div className="space-y-2">
              {/* Danh sách các dòng cỡ dạng card thoáng */}
              {variants.map((v, idx) => {
                const nameErr = errors[`variant_name_${idx}`];
                const priceErr = errors[`variant_price_${idx}`];

                return (
                  <div
                    key={v.id || idx}
                    className="p-3 rounded-xl border border-slate-200/75 bg-white shadow-none hover:border-[#BCE3D4] transition-all space-y-2.5"
                  >
                    {/* Hàng 1: Tên size & Giá bán & Nút Xóa */}
                    <div className="flex items-start gap-2">
                      {/* 1. Tên cỡ */}
                      <div className="flex-1 min-w-0">
                        <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                          Tên size / biến thể <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          disabled={isSubmitting}
                          value={v.name}
                          onChange={(e) =>
                            handleVariantChange(idx, "name", e.target.value)
                          }
                          placeholder="Ví dụ: Thường, Lớn, Đặc biệt..."
                          className={`w-full h-9 px-3 rounded-xl border text-base md:text-xs font-normal bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none transition-colors ${
                            nameErr
                              ? "border-rose-300 focus:ring-1 focus:ring-rose-500"
                              : "border-slate-200 focus:border-[#1B6B56] focus:ring-1 focus:ring-[#1B6B56]"
                          }`}
                        />
                        {nameErr && (
                          <p className="text-[11px] text-rose-600 font-medium mt-1">
                            {nameErr}
                          </p>
                        )}
                      </div>

                      {/* 2. Giá bán VND */}
                      <div className="w-32 shrink-0">
                        <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                          Giá bán (VND) <span className="text-rose-500">*</span>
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
                            className={`w-full h-9 pl-3 pr-7 rounded-xl border text-base md:text-xs font-bold text-[#1B6B56] bg-white tabular-nums focus:outline-none transition-colors ${
                              priceErr
                                ? "border-rose-300 focus:ring-1 focus:ring-rose-500"
                                : "border-slate-200 focus:border-[#1B6B56] focus:ring-1 focus:ring-[#1B6B56]"
                            }`}
                          />
                          <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 pointer-events-none">
                            đ
                          </span>
                        </div>
                        {priceErr && (
                          <p className="text-[11px] text-rose-600 font-medium mt-1">
                            {priceErr}
                          </p>
                        )}
                      </div>

                      {/* Nút Xóa cỡ */}
                      <div className="pt-5 shrink-0">
                        <button
                          type="button"
                          disabled={isSubmitting || variants.length <= 1}
                          onClick={() => handleRemoveVariant(idx)}
                          className="w-9 h-9 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                          aria-label={`Xóa cỡ ${v.name || idx + 1}`}
                          title={
                            variants.length <= 1
                              ? "Cần giữ ít nhất 1 cỡ"
                              : `Xóa cỡ ${v.name || idx + 1}`
                          }
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {/* Hàng 2: Mặc định & Trạng thái bán */}
                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                      {/* Radio Mặc định */}
                      <button
                        type="button"
                        role="radio"
                        aria-checked={v.isDefault}
                        disabled={isSubmitting}
                        onClick={() => handleSetDefaultVariant(idx)}
                        className="inline-flex items-center gap-1.5 cursor-pointer group text-left"
                        aria-label={`Đặt cỡ ${v.name || idx + 1} làm mặc định`}
                      >
                        <div
                          className={`w-4 h-4 rounded-full border flex items-center justify-center transition-colors ${
                            v.isDefault
                              ? "border-[#1B6B56] bg-[#1B6B56]"
                              : "border-slate-300 bg-white group-hover:border-[#1B6B56]"
                          }`}
                        >
                          {v.isDefault && (
                            <div className="w-1.5 h-1.5 rounded-full bg-white" />
                          )}
                        </div>
                        <span
                          className={`text-xs ${
                            v.isDefault
                              ? "font-bold text-[#1B6B56]"
                              : "text-slate-600 group-hover:text-slate-900"
                          }`}
                        >
                          {v.isDefault ? "Size mặc định" : "Đặt làm mặc định"}
                        </span>
                      </button>

                      {/* Trạng thái Bán? */}
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() =>
                          handleVariantChange(idx, "isActive", !v.isActive)
                        }
                        className={`h-6 px-2.5 rounded-lg text-[11px] font-medium border-0 flex items-center gap-1.5 transition-colors ${
                          v.isActive !== false
                            ? "bg-emerald-500/10 text-[#1B6B56] hover:bg-emerald-500/20"
                            : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                        }`}
                        title={
                          v.isActive !== false
                            ? "Đang bán (bấm để ngưng phục vụ cỡ này)"
                            : "Đang tạm ngưng cỡ này (bấm để bán lại)"
                        }
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            v.isActive !== false ? "bg-[#1B6B56]" : "bg-slate-400"
                          }`}
                        />
                        <span>
                          {v.isActive !== false ? "Đang bán" : "Tạm ngưng"}
                        </span>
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
