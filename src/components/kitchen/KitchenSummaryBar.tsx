"use client";

import React from "react";
import { Flame, UtensilsCrossed, CupSoda } from "lucide-react";
import type { ConnectionMode } from "@/features/realtime/types";
import {
  KDS_STATION_FILTER_LABELS,
  type KitchenStationFilter,
} from "@/lib/orders/station";
import { KitchenConnectionBadge } from "./KitchenConnectionBadge";
import type { KitchenStationConfig } from "@/types/contracts/store-profile";

export interface AggregatedKitchenItem {
  key: string;
  label: string;
  quantity: number;
}

export interface KitchenSummaryBarProps {
  aggregatedItems: AggregatedKitchenItem[];
  stationFilter: KitchenStationFilter;
  onStationChange: (station: KitchenStationFilter) => void;
  connectionMode: ConnectionMode;
  isStale?: boolean;
  storeName?: string;
  stations?: KitchenStationConfig[];
  showSummaryBar?: boolean;
}

const STATION_OPTIONS: {
  key: KitchenStationFilter;
  label: string;
  icon?: React.ReactNode;
}[] = [
  { key: "all", label: KDS_STATION_FILTER_LABELS.all },
  {
    key: "food",
    label: KDS_STATION_FILTER_LABELS.food,
    icon: <UtensilsCrossed className="w-3.5 h-3.5" aria-hidden="true" />,
  },
  {
    key: "drink",
    label: KDS_STATION_FILTER_LABELS.drink,
    icon: <CupSoda className="w-3.5 h-3.5" aria-hidden="true" />,
  },
];

/**
 * KitchenSummaryBar — Thanh "Tổng hợp món đang chờ" trên đỉnh màn hình Zero-Touch KDS:
 * - Cộng dồn tổng số lượng từng món đang chờ trên tất cả các bàn (giúp bếp trụng phở một lần).
 * - Góc phải tích hợp bộ lọc khu vực gọn nhẹ (?station=food / ?station=drink / tất cả) + đèn kết nối.
 */
export const KitchenSummaryBar: React.FC<KitchenSummaryBarProps> = ({
  aggregatedItems,
  stationFilter,
  onStationChange,
  connectionMode,
  isStale = false,
  storeName,
  stations,
  showSummaryBar = true,
}) => {
  const stationOptions = React.useMemo<
    { key: KitchenStationFilter; label: string; icon?: React.ReactNode }[]
  >(() => {
    if (!stations) return STATION_OPTIONS;
    if (stations.length <= 1) return [];
    return [
      { key: "all", label: "Tất cả" },
      ...stations.map((s) => ({
        key: s.key,
        label: s.label,
        icon:
          s.key === "drink" || s.key === "bar" ? (
            <CupSoda className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <UtensilsCrossed className="w-3.5 h-3.5" aria-hidden="true" />
          ),
      })),
    ];
  }, [stations]);

  return (
    <section
      data-testid="kds-summary-bar"
      aria-label="Tổng hợp món đang chờ"
      className="w-full min-w-0 max-w-full overflow-x-hidden bg-white border-b-2 border-[#C6E7DC] px-3 py-2.5 sm:px-6 sm:py-3 flex flex-wrap items-center gap-x-2.5 gap-y-2 shrink-0 z-20 select-none"
    >
      {/* 1. Nhãn quán / "Đang chờ:" */}
      {storeName && (
        <span
          data-testid="kds-store-name"
          className="order-1 inline-flex items-center px-2.5 py-0.5 rounded-lg bg-slate-100 border border-slate-200 text-xs font-bold text-slate-700 shrink-0"
        >
          {storeName}
        </span>
      )}
      {showSummaryBar ? (
        <span className="order-1 inline-flex items-center gap-1.5 text-xs sm:text-base font-extrabold text-[#1D725E] uppercase tracking-wide shrink-0">
          <Flame className="w-4 h-4 text-[#35977D] shrink-0" aria-hidden="true" />
          <span>Đang chờ:</span>
        </span>
      ) : (
        <span className="order-1 inline-flex items-center gap-1.5 text-xs sm:text-base font-extrabold text-[#1D725E] uppercase tracking-wide shrink-0">
          <Flame className="w-4 h-4 text-[#35977D] shrink-0" aria-hidden="true" />
          <span>Phiếu chế biến</span>
        </span>
      )}

      {/* 2. Đèn trạng thái kết nối: Mobile nằm gọn góc phải hàng 1; Desktop/TV nằm ngoài cùng bên phải */}
      <div className="order-2 sm:order-4 ml-auto sm:ml-0 shrink-0">
        <KitchenConnectionBadge mode={connectionMode} isStale={isStale} />
      </div>

      {/* 3. Danh sách món cộng dồn */}
      {showSummaryBar && (
        <div className="order-3 sm:order-2 w-full sm:w-auto sm:flex-1 min-w-[160px]">
          {aggregatedItems.length === 0 ? (
            <span className="text-xs sm:text-base font-semibold text-slate-400 block">
              Chưa có món đang chờ
            </span>
          ) : (
            <div
              data-testid="kds-summary-items"
              className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar sm:flex-wrap sm:overflow-visible py-0.5 sm:py-0"
            >
              {aggregatedItems.map((item, idx) => (
                <React.Fragment key={item.key}>
                  {idx > 0 && (
                    <span
                      className="text-slate-300 font-bold select-none hidden sm:inline"
                      aria-hidden="true"
                    >
                      |
                    </span>
                  )}
                  <span className="shrink-0 max-w-[240px] sm:max-w-none inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#E8F4F0] border border-[#C6E7DC] text-slate-900 text-sm sm:text-lg font-extrabold leading-tight">
                    <span className="text-[#1D725E] font-mono tabular-nums shrink-0">
                      {item.quantity}
                    </span>
                    <span className="truncate sm:whitespace-normal">
                      {item.label}
                    </span>
                  </span>
                </React.Fragment>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4. Bộ lọc khu vực chế biến động theo cấu hình quán (ẩn khi quán chỉ có 1 khu vực) */}
      {stationOptions.length > 0 && (
        <div className="order-4 sm:order-3 w-full sm:w-auto sm:ml-auto min-w-0">
          <div
            role="group"
            aria-label="Lọc khu vực chế biến"
            data-testid="kds-station-filter"
            className="flex w-full sm:w-auto sm:inline-flex flex-wrap items-center bg-slate-100 p-1 rounded-xl border border-slate-200/80 gap-1 min-w-0"
          >
            {stationOptions.map((opt) => {
              const active = stationFilter === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => onStationChange(opt.key)}
                  data-testid={`kds-station-${opt.key}`}
                  aria-pressed={active}
                  className={`flex-auto sm:flex-initial min-w-fit h-9 px-2.5 sm:px-3 rounded-lg text-[11px] sm:text-xs font-bold inline-flex items-center justify-center gap-1 whitespace-nowrap transition-all cursor-pointer ${
                    active
                      ? "bg-[#35977D] text-white shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {opt.icon && <span className="shrink-0">{opt.icon}</span>}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};
