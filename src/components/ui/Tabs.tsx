import React from 'react';

export type TabSize = 'xs' | 'sm' | 'md';

export interface TabOption<T extends string = string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
  badge?: number | string | null;
  disabled?: boolean;
}

export interface SegmentedControlProps<T extends string = string> {
  options: TabOption<T>[];
  value: T;
  onChange: (value: T) => void;
  size?: TabSize;
  className?: string;
  disabled?: boolean;
}

const containerSizeStyles: Record<TabSize, string> = {
  xs: 'h-7 p-0.5 rounded-lg text-xs gap-0.5',
  sm: 'h-8 p-1 rounded-xl text-xs sm:text-[13px] gap-1',
  md: 'h-9 p-1 rounded-xl text-xs sm:text-sm gap-1',
};

const itemSizeStyles: Record<TabSize, string> = {
  xs: 'h-6 px-2 text-xs rounded-md gap-1',
  sm: 'h-6.5 sm:h-7 px-2.5 text-xs sm:text-[13px] rounded-lg gap-1.5',
  md: 'h-7.5 px-3 text-xs sm:text-sm rounded-lg gap-1.5',
};

/**
 * SegmentedControl / Tabs — Điều khiển chuyển tab / bộ lọc chuẩn hóa Phở Việt (UI/UX Pro Max).
 * - Chuẩn hóa chiều cao: xs (28px), sm (32px), md (36px).
 * - Active state tương phản cao, rõ ràng, không layout shift.
 * - Hỗ trợ icon, badge số lượng, disabled state và keyboard accessibility.
 */
export function SegmentedControl<T extends string = string>({
  options,
  value,
  onChange,
  size = 'sm',
  className = '',
  disabled = false,
}: SegmentedControlProps<T>) {
  return (
    <div
      className={`inline-flex items-center bg-[#F1F3F2] border border-[#E9ECEA] select-none ${containerSizeStyles[size]} ${className}`}
      role="tablist"
    >
      {options.map((opt) => {
        const isActive = opt.id === value;
        const isDisabled = disabled || opt.disabled;

        return (
          <button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            disabled={isDisabled}
            onClick={() => !isDisabled && onChange(opt.id)}
            className={`flex items-center justify-center font-semibold transition-all whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35977D] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              itemSizeStyles[size]
            } ${
              isActive
                ? 'bg-white text-[#1D725E] shadow-2xs font-bold'
                : 'text-[#727B77] hover:text-[#1D2522] hover:bg-black/5'
            }`}
          >
            {opt.icon && <span className="shrink-0 flex items-center">{opt.icon}</span>}
            <span>{opt.label}</span>
            {opt.badge !== undefined && opt.badge !== null && (
              <span
                className={`text-[11px] px-1.5 py-0.2 rounded-full font-bold leading-tight ${
                  isActive
                    ? 'bg-[#E8F4F0] text-[#1D725E]'
                    : 'bg-[#E9ECEA] text-[#55605C]'
                }`}
              >
                {opt.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
