import { Plus, Trash2 } from "lucide-react";
import type { useOwnerMenuItemForm } from "./use-owner-menu-item-form";

type Props = Pick<ReturnType<typeof useOwnerMenuItemForm>,
  | "options"
  | "isSubmitting"
  | "handleAddOption"
  | "handleOptionChange"
  | "errors"
  | "formatNumberInput"
  | "parseNumberInput"
  | "handleRemoveOption"
>;

export function MenuItemOptionsFields({ form }: { form: Props }) {
  const {
    options,
    isSubmitting,
    handleAddOption,
    handleOptionChange,
    errors,
    formatNumberInput,
    parseNumberInput,
    handleRemoveOption,
  } = form;

  return (
    <div className="pt-2 border-t border-[#E9ECEA] space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-bold text-[#1D2522] uppercase tracking-wider">
            Tùy chọn kèm theo ({options.length})
          </h4>
          <p className="text-[10px] text-[#727B77]">
            Topping và phụ phí thêm (ví dụ: Thêm trứng chần, Ít đá, Trân
            châu...). Tách biệt với chọn size.
          </p>
        </div>
        <button
          type="button"
          disabled={isSubmitting}
          onClick={handleAddOption}
          className="px-2.5 py-1 rounded-lg bg-[#E8F4F0] text-[#1D725E] hover:bg-[#1D725E] hover:text-white text-xs font-bold flex items-center gap-1 transition-colors"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="whitespace-nowrap">Thêm tùy chọn</span>
        </button>
      </div>

      {options.length === 0 ? (
        <div className="p-3 rounded-xl bg-[#F7F8F7] border border-dashed border-[#E9ECEA] text-center text-[11px] text-[#727B77]">
          Món này chưa có tùy chọn thêm nào.
        </div>
      ) : (
        <div className="space-y-2">
          {options.map((opt, idx) => (
            <div
              key={opt.id || idx}
              className="p-2.5 rounded-xl border border-[#E9ECEA] bg-[#FAFBFB] flex items-center gap-2"
            >
              {/* Tên tùy chọn */}
              <div className="flex-1 min-w-0">
                <input
                  type="text"
                  disabled={isSubmitting}
                  value={opt.name}
                  onChange={(e) =>
                    handleOptionChange(idx, "name", e.target.value)
                  }
                  placeholder="Tên tùy chọn (vd: Thêm trứng chần)"
                  className="w-full h-8 px-2.5 rounded-lg border border-[#E9ECEA] text-xs bg-white text-[#1D2522] focus:outline-none focus:ring-1 focus:ring-[#35977D]"
                />
                {errors[`option_${idx}`] && (
                  <p className="text-[10px] text-[#B42318] mt-0.5">
                    {errors[`option_${idx}`]}
                  </p>
                )}
              </div>

              {/* Giá phụ thu (priceDeltaVnd) */}
              <div className="w-24 relative shrink-0">
                <input
                  type="text"
                  disabled={isSubmitting}
                  value={formatNumberInput(opt.priceDeltaVnd)}
                  onChange={(e) =>
                    handleOptionChange(
                      idx,
                      "priceDeltaVnd",
                      parseNumberInput(e.target.value),
                    )
                  }
                  placeholder="+0"
                  className="w-full h-8 pl-2 pr-6 rounded-lg border border-[#E9ECEA] text-xs bg-white text-[#1D2522] focus:outline-none focus:ring-1 focus:ring-[#35977D]"
                />
                <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-bold text-[#727B77] pointer-events-none">
                  đ
                </span>
              </div>

              {/* Toggle Còn / Hết hàng cho tùy chọn */}
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() =>
                  handleOptionChange(
                    idx,
                    "available",
                    opt.available === false,
                  )
                }
                className={`h-8 px-2 rounded-lg text-[10px] font-semibold border flex items-center gap-1 transition-colors shrink-0 ${
                  opt.available !== false
                    ? "bg-[#E8F4F0] border-[#35977D]/30 text-[#1D725E]"
                    : "bg-[#FEF3F2] border-[#FECDCA] text-[#B42318]"
                }`}
                title={
                  opt.available !== false
                    ? "Đang phục vụ (Bấm để tạm ngưng)"
                    : "Đang tạm ngưng (Bấm để phục vụ)"
                }
              >
                <span>{opt.available !== false ? "Còn" : "Hết"}</span>
              </button>

              {/* Xóa tùy chọn */}
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => handleRemoveOption(idx)}
                className="w-8 h-8 rounded-lg text-[#727B77] hover:text-[#B42318] hover:bg-[#FEF3F2] flex items-center justify-center transition-colors shrink-0"
                aria-label={`Xóa tùy chọn ${opt.name || idx + 1}`}
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
