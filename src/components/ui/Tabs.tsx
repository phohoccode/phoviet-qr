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
  sm: 'h-9 p-1 rounded-xl text-xs gap-1',
  md: 'h-10 p-1 rounded-xl text-sm gap-1',
};

const itemSizeStyles: Record<TabSize, string> = {
  xs: 'h-6 px-2 text-xs rounded-md gap-1',
  sm: 'h-7 px-3 text-xs rounded-lg gap-1.5',
  md: 'h-8 px-3.5 text-sm rounded-lg gap-1.5',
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
      className={`inline-flex items-center bg-slate-100 border border-slate-200 select-none ${containerSizeStyles[size]} ${className}`}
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
            className={`flex items-center justify-center font-medium transition-all whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35977D] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              itemSizeStyles[size]
            } ${
              isActive
                ? 'bg-white text-slate-900 shadow-xs font-semibold'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
            }`}
          >
            {opt.icon && <span className="shrink-0 flex items-center">{opt.icon}</span>}
            <span>{opt.label}</span>
            {opt.badge !== undefined && opt.badge !== null && (
              <span
                className={`text-[11px] px-1.5 py-0.2 rounded-full font-bold leading-tight ${
                  isActive
                    ? 'bg-[#E8F4F0] text-[#35977D]'
                    : 'bg-slate-200 text-slate-600'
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
