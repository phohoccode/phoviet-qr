"use client";

import React, { forwardRef, useId } from "react";

/* ==========================================================================
   RADIO DESIGN TOKENS & UTILITIES (Phở Việt Minimal Emerald POS)
   - Checked: Emerald primary #1D725E, inner white dot
   - Unchecked: White background, 1.5px border #CBD5E1, hover border #35977D
   - Focus: Ring 2px #35977D with 2px white offset
   - Radius: 9999px (rounded-full)
   ========================================================================== */

export interface RadioIndicatorProps {
  checked: boolean;
  disabled?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
  dotClassName?: string;
}

/**
 * RadioIndicator — Khối tròn hiển thị trạng thái chọn (Radio circle with center dot).
 * Dùng độc lập hoặc nhúng bên trong custom buttons, list items, dialog options.
 */
export const RadioIndicator: React.FC<RadioIndicatorProps> = ({
  checked,
  disabled = false,
  size = "md",
  className = "",
  dotClassName = "",
}) => {
  const sizeClasses = {
    sm: "w-4 h-4",
    md: "w-5 h-5",
    lg: "w-6 h-6",
  }[size];

  const dotSizes = {
    sm: "w-1.5 h-1.5",
    md: "w-2 h-2",
    lg: "w-2.5 h-2.5",
  }[size];

  return (
    <div
      aria-hidden="true"
      data-state={checked ? "checked" : "unchecked"}
      data-disabled={disabled ? "true" : undefined}
      className={`flex items-center justify-center shrink-0 transition-all duration-150 select-none rounded-full ${sizeClasses} ${
        disabled
          ? "bg-[#F7F8F7] border border-[#E9ECEA] opacity-50 cursor-not-allowed"
          : checked
            ? "bg-[#1D725E] border border-[#1D725E] shadow-2xs"
            : "bg-white border-[1.5px] border-[#CBD5E1] hover:border-[#35977D]"
      } ${className}`}
    >
      {checked && (
        <div
          className={`${dotSizes} rounded-full bg-white animate-scale-check ${dotClassName}`}
        />
      )}
    </div>
  );
};

export interface RadioProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "size" | "onChange"> {
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  size?: "sm" | "md" | "lg";
  label?: React.ReactNode;
  description?: React.ReactNode;
  trailing?: React.ReactNode;
  containerClassName?: string;
  boxClassName?: string;
}

/**
 * Radio — Component Radio chuẩn hóa toàn website Phở Việt.
 * Hỗ trợ accessible keyboard navigation, labels, trailing info, full form control.
 */
export const Radio = forwardRef<HTMLInputElement, RadioProps>(
  (
    {
      checked,
      defaultChecked,
      onCheckedChange,
      onChange,
      disabled = false,
      size = "md",
      label,
      description,
      trailing,
      className = "",
      containerClassName = "",
      boxClassName = "",
      id,
      ...props
    },
    ref,
  ) => {
    const generatedId = useId();
    const inputId = id || generatedId;

    const [uncontrolledChecked, setUncontrolledChecked] = React.useState<boolean>(
      Boolean(defaultChecked),
    );
    const isControlled = checked !== undefined;
    const isChecked = isControlled ? checked : uncontrolledChecked;

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      if (disabled) return;
      if (!isControlled) {
        setUncontrolledChecked(e.target.checked);
      }
      onCheckedChange?.(e.target.checked);
      onChange?.(e);
    };

    const hasContent = Boolean(label || description || trailing);

    const radioElement = (
      <div className="relative inline-flex items-center shrink-0">
        {/* Hidden native accessible input */}
        <input
          ref={ref}
          id={inputId}
          type="radio"
          checked={isChecked}
          disabled={disabled}
          onChange={handleChange}
          className="peer sr-only"
          {...props}
        />
        {/* Visual custom radio */}
        <RadioIndicator
          checked={isChecked}
          disabled={disabled}
          size={size}
          className={`peer-focus-visible:ring-2 peer-focus-visible:ring-[#35977D] peer-focus-visible:ring-offset-2 peer-focus-visible:outline-none ${boxClassName}`}
        />
      </div>
    );

    if (!hasContent) {
      return (
        <label
          htmlFor={inputId}
          className={`inline-flex items-center cursor-pointer ${
            disabled ? "cursor-not-allowed opacity-50" : ""
          } ${className}`}
        >
          {radioElement}
        </label>
      );
    }

    return (
      <label
        htmlFor={inputId}
        className={`flex items-start justify-between gap-3 cursor-pointer select-none ${
          disabled ? "cursor-not-allowed opacity-50" : ""
        } ${containerClassName} ${className}`}
      >
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="pt-0.5">{radioElement}</div>
          <div className="space-y-0.5 min-w-0">
            {label && (
              <span className="text-xs sm:text-sm font-medium text-[#1D2522] block leading-tight">
                {label}
              </span>
            )}
            {description && (
              <span className="text-[11px] sm:text-xs text-[#727B77] block leading-relaxed">
                {description}
              </span>
            )}
          </div>
        </div>

        {trailing && <div className="shrink-0">{trailing}</div>}
      </label>
    );
  },
);

Radio.displayName = "Radio";

export interface RadioCardProps {
  checked: boolean;
  onSelect: () => void;
  disabled?: boolean;
  label: React.ReactNode;
  description?: React.ReactNode;
  trailing?: React.ReactNode;
  size?: "sm" | "md" | "lg";
  className?: string;
  boxClassName?: string;
  "aria-label"?: string;
  name?: string;
}

/**
 * RadioCard — Thẻ tùy chọn dạng Card có thể bấm toàn bộ diện tích (role="radio").
 * Chuẩn phong cách Minimal Emerald: bo tròn rounded-xl, viền đổi màu theo trạng thái checked.
 */
export const RadioCard: React.FC<RadioCardProps> = ({
  checked,
  onSelect,
  disabled = false,
  label,
  description,
  trailing,
  size = "md",
  className = "",
  boxClassName = "",
  "aria-label": ariaLabel,
}) => {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      disabled={disabled}
      onClick={onSelect}
      aria-label={ariaLabel}
      className={`w-full p-3 rounded-xl border flex items-center justify-between text-left transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35977D] ${
        disabled
          ? "bg-[#F7F8F7] border-[#E9ECEA] opacity-50 cursor-not-allowed"
          : checked
            ? "bg-[#E8F4F0]/60 border-[#1D725E] text-[#1D2522] shadow-2xs"
            : "bg-white border-[#E9ECEA] hover:border-[#C6E7DC] hover:bg-[#FAFBFB] text-[#55605C]"
      } ${className}`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <RadioIndicator
          checked={checked}
          disabled={disabled}
          size={size}
          className={boxClassName}
        />
        <div className="min-w-0">
          <span className="text-xs sm:text-sm font-medium text-[#1D2522] block truncate">
            {label}
          </span>
          {description && (
            <span className="text-[11px] text-[#727B77] block mt-0.5 truncate">
              {description}
            </span>
          )}
        </div>
      </div>

      {trailing && <div className="shrink-0 ml-2">{trailing}</div>}
    </button>
  );
};

