"use client";

import React, { forwardRef, useId } from "react";
import { Check } from "lucide-react";

/* ==========================================================================
   CHECKBOX DESIGN TOKENS & UTILITIES (Phở Việt Minimal Emerald POS)
   - Checked: Emerald primary #35977D, text white, stroke-[3]
   - Unchecked: White background, 1.5px border #CBD5E1, hover border #35977D
   - Focus: Ring 2px #35977D with 2px white offset
   - Radius: 6px (rounded-md)
   ========================================================================== */

export interface CheckboxIndicatorProps {
  checked: boolean;
  disabled?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
}

/**
 * CheckboxIndicator — Khối vuông bo tròn hiển thị dấu tích (Checkmark box).
 * Dùng độc lập hoặc nhúng bên trong custom buttons, list items, drawers.
 */
export const CheckboxIndicator: React.FC<CheckboxIndicatorProps> = ({
  checked,
  disabled = false,
  size = "md",
  className = "",
}) => {
  const sizeClasses = {
    sm: "w-4 h-4 rounded-[5px]",
    md: "w-5 h-5 rounded-md",
    lg: "w-6 h-6 rounded-lg",
  }[size];

  const iconSizes = {
    sm: "w-3 h-3 stroke-[2.75]",
    md: "w-3.5 h-3.5 stroke-[3]",
    lg: "w-4 h-4 stroke-[3]",
  }[size];

  return (
    <div
      aria-hidden="true"
      data-state={checked ? "checked" : "unchecked"}
      data-disabled={disabled ? "true" : undefined}
      className={`flex items-center justify-center shrink-0 transition-all duration-150 select-none ${sizeClasses} ${
        disabled
          ? "bg-[#F1F5F9] border border-[#E2E8F0] text-[#94A3B8] opacity-50 cursor-not-allowed"
          : checked
            ? "bg-[#35977D] border border-[#35977D] text-white shadow-2xs"
            : "bg-white border-[1.5px] border-[#CBD5E1] hover:border-[#35977D]"
      } ${className}`}
    >
      {checked && (
        <Check
          className={`${iconSizes} text-white animate-scale-check`}
          aria-hidden="true"
        />
      )}
    </div>
  );
};

export interface CheckboxProps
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
 * Checkbox — Component Checkbox chuẩn hóa toàn website Phở Việt.
 * Hỗ trợ accessible keyboard navigation, labels, trailing info, full form control.
 */
export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(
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

    // Quản lý internal state nếu không truyền controlled checked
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

    const checkboxElement = (
      <div className="relative inline-flex items-center shrink-0">
        {/* Hidden native accessible input */}
        <input
          ref={ref}
          id={inputId}
          type="checkbox"
          checked={isChecked}
          disabled={disabled}
          onChange={handleChange}
          className="peer sr-only"
          {...props}
        />
        {/* Visual custom checkbox */}
        <CheckboxIndicator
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
          {checkboxElement}
        </label>
      );
    }

    const hasDescription = Boolean(description);

    return (
      <label
        htmlFor={inputId}
        className={`flex ${hasDescription ? "items-start" : "items-center"} justify-between gap-3 cursor-pointer select-none ${
          disabled ? "cursor-not-allowed opacity-50" : ""
        } ${containerClassName} ${className}`}
      >
        <div
          className={`flex ${hasDescription ? "items-start" : "items-center"} gap-2.5 min-w-0`}
        >
          {hasDescription ? (
            <div className="flex h-5 items-center shrink-0">
              {checkboxElement}
            </div>
          ) : (
            checkboxElement
          )}
          <div className={hasDescription ? "space-y-0.5 min-w-0" : "min-w-0"}>
            {label && (
              <span className="text-xs sm:text-sm font-medium text-slate-900 block leading-5">
                {label}
              </span>
            )}
            {description && (
              <span className="text-[11px] sm:text-xs text-slate-500 block leading-relaxed">
                {description}
              </span>
            )}
          </div>
        </div>

        {trailing && <div className="shrink-0 ml-2">{trailing}</div>}
      </label>
    );
  },
);

Checkbox.displayName = "Checkbox";

export interface CheckboxCardProps {
  checked: boolean;
  onToggle: () => void;
  disabled?: boolean;
  label: React.ReactNode;
  description?: React.ReactNode;
  trailing?: React.ReactNode;
  size?: "sm" | "md" | "lg";
  className?: string;
  boxClassName?: string;
  "aria-label"?: string;
}

/**
 * CheckboxCard — Thẻ tùy chọn dạng Card có thể bấm toàn bộ diện tích.
 * Chuẩn phong cách Minimal Emerald: bo tròn rounded-xl, viền đổi màu theo trạng thái checked.
 */
export const CheckboxCard: React.FC<CheckboxCardProps> = ({
  checked,
  onToggle,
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
      role="checkbox"
      aria-checked={checked}
      disabled={disabled}
      onClick={onToggle}
      aria-label={ariaLabel}
      className={`w-full p-3 rounded-xl border flex items-center justify-between text-left transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35977D] ${
        disabled
          ? "bg-[#F1F5F9] border-slate-200 opacity-50 cursor-not-allowed"
          : checked
            ? "bg-[#E8F4F0] border-[#35977D] text-slate-900 shadow-2xs"
            : "bg-white border-slate-200 hover:border-[#C6E7DC] hover:bg-slate-50 text-slate-900"
      } ${className}`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <CheckboxIndicator
          checked={checked}
          disabled={disabled}
          size={size}
          className={boxClassName}
        />
        <div className="min-w-0">
          <span className="text-xs sm:text-sm font-medium text-slate-900 block truncate">
            {label}
          </span>
          {description && (
            <span className="text-[11px] text-slate-500 block mt-0.5 truncate">
              {description}
            </span>
          )}
        </div>
      </div>

      {trailing && <div className="shrink-0 ml-2">{trailing}</div>}
    </button>
  );
};

