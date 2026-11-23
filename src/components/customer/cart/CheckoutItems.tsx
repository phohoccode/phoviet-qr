import { calculateLineTotalVnd } from "./types";
import type { CustomerCartItem } from "./types";

interface Props {
  totalQuantity: number;
  items: CustomerCartItem[];
}

export function CheckoutItems({
  totalQuantity,
  items,
}: Props) {
  return (
    <div className="bg-white rounded-2xl border border-[#E9ECEA] p-4 space-y-3">
      <h4 className="text-xs font-bold text-[#727B77] uppercase tracking-wider">
        Chi tiết món ({totalQuantity} phần)
      </h4>

      <div className="divide-y divide-[#E9ECEA]/70">
        {items.map((it) => {
          const lineTotal =
            it.estimatedLineTotalVnd ??
            calculateLineTotalVnd(
              it.basePriceVnd,
              it.selectedOptions,
              it.quantity,
            );

          return (
            <div
              key={it.lineId}
              className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-md bg-[#F7F8F7] border border-[#E9ECEA] text-[11px] font-bold text-[#1D725E] flex items-center justify-center shrink-0">
                    {it.quantity}×
                  </span>
                  <p className="text-xs font-bold text-[#1D2522] truncate">
                    {it.name}
                    {it.variantName && (
                      <span className="ml-1 text-[11px] font-semibold text-[#1D725E]">
                        — {it.variantName}
                      </span>
                    )}
                  </p>
                </div>

                {it.selectedOptions.length > 0 && (
                  <p className="text-[11px] text-[#727B77] mt-0.5 pl-6">
                    {it.selectedOptions.map((o) => o.name).join(", ")}
                  </p>
                )}

                {it.note && (
                  <p className="text-[11px] text-[#55605C] italic mt-0.5 pl-6">
                    Ghi chú: {it.note}
                  </p>
                )}

                {it.proposedUnitPriceVnd !== null &&
                  it.proposedUnitPriceVnd !== undefined && (
                    <p className="text-[11px] text-[#B54708] font-semibold mt-0.5 pl-6">
                      Giá mới:{" "}
                      {new Intl.NumberFormat("vi-VN").format(
                        it.proposedUnitPriceVnd,
                      )}{" "}
                      đ
                    </p>
                  )}
              </div>

              <span className="text-xs font-bold text-[#1D2522] shrink-0 pt-0.5">
                {new Intl.NumberFormat("vi-VN").format(lineTotal)} đ
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
