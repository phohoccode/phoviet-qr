import React, { forwardRef } from "react";
import { ChevronDown } from "lucide-react";
import { controlBaseSurface, getControlStateClasses } from "./control-tokens";

export type SelectSize = "xs" | "sm" | "md" | "lg";

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  controlSize?: SelectSize;
  hasError?: boolean;
  containerClassName?: string;
}

const sizeClasses: Record<SelectSize, string> = {
  xs: "h-7 text-xs py-1 pl-2.5 pr-7",
  sm: "h-9 text-base md:text-xs py-2 pl-3 pr-8",
  md: "h-10 text-base md:text-sm py-2 pl-3.5 pr-9",
  lg: "h-11 text-base py-2.5 pl-4 pr-10",
};

const chevronSizes: Record<SelectSize, string> = {
  xs: "w-3.5 h-3.5",
  sm: "w-4 h-4",
  md: "w-4 h-4",
  lg: "w-5 h-5",
};

/**
 * Select — Hộp chọn thả xuống chuẩn hóa Phở Việt (Minimal Emerald POS).
 * - Size tokens đồng bộ với Input & Button:
 *   + xs: 28px (h-7)
 *   + sm: 36px (h-9)
 *   + md: 40px (h-10) — Default cho Admin forms & dialogs
 *   + lg: 44px (h-11) — Cho mobile touch
 * - Bo góc chuẩn: rounded-xl (12px), nền bg-white, viền border-slate-200.
 */
export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  (
    {
      controlSize = "md",
      hasError = false,
      className = "",
      containerClassName = "w-full",
      disabled,
      style,
      children,
      ...props
    },
    ref
  ) => {
    return (
      <div className={`relative ${containerClassName}`}>
        <select
          ref={ref}
          disabled={disabled}
          aria-invalid={props["aria-invalid"] ?? (hasError || undefined)}
          style={{
            appearance: "none",
            WebkitAppearance: "none",
            MozAppearance: "none",
            ...style,
          }}
          className={`qr-select-reset appearance-none [-webkit-appearance:none] bg-none cursor-pointer leading-tight ${controlBaseSurface} ${
            sizeClasses[controlSize]
          } ${getControlStateClasses(hasError)} ${className}`}
          {...props}
        >
          {children}
        </select>
        <div className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none flex items-center justify-center shrink-0">
          <ChevronDown className={chevronSizes[controlSize]} aria-hidden="true" />
        </div>
      </div>
    );
  }
);

Select.displayName = "Select";
