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
    <div className="pt-2 border-t border-slate-200 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
            Tùy chọn kèm theo ({options.length})
          </h4>
          <p className="text-[10px] text-slate-500">
            Món thêm và phụ phí (ví dụ: Thêm trứng chần, Ít đá, Trân châu...).
            Tách biệt với chọn cỡ.
          </p>
        </div>
        <button
          type="button"
          disabled={isSubmitting}
          onClick={handleAddOption}
          className="h-8 px-3 rounded-xl bg-slate-100 hover:bg-slate-200/70 text-slate-800 border-0 text-xs font-semibold flex items-center gap-1 transition-colors"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="whitespace-nowrap">Thêm tùy chọn</span>
        </button>
      </div>

      {options.length === 0 ? (
        <div className="p-3 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center text-[11px] text-slate-500">
          Món này chưa có tùy chọn thêm nào.
        </div>
      ) : (
        <div className="space-y-2">
          {options.map((opt, idx) => (
            <div
              key={opt.id || idx}
              className="p-2.5 rounded-xl border border-slate-200 bg-white flex items-center gap-2"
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
                  className="w-full h-9 px-3 rounded-xl border border-slate-200 text-base md:text-xs font-normal bg-white text-slate-900 focus:outline-none focus:border-[#1B6B56] focus:ring-1 focus:ring-[#1B6B56]"
                />
                {errors[`option_${idx}`] && (
                  <p className="text-[11px] text-rose-600 mt-1">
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
                  className="w-full h-9 pl-3 pr-6 rounded-xl border border-slate-200 text-base md:text-xs font-bold bg-white text-slate-900 tabular-nums focus:outline-none focus:border-[#1B6B56] focus:ring-1 focus:ring-[#1B6B56]"
                />
                <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 pointer-events-none">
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
                className={`h-9 px-2.5 rounded-xl text-xs font-medium border-0 flex items-center gap-1 transition-colors shrink-0 ${
                  opt.available !== false
                    ? "bg-emerald-500/10 text-[#1B6B56]"
                    : "bg-rose-500/10 text-rose-600"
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
                className="w-9 h-9 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center transition-colors shrink-0"
                aria-label={`Xóa tùy chọn ${opt.name || idx + 1}`}
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
