import React, { forwardRef } from "react";
import { controlBaseSurface, getControlStateClasses } from "./control-tokens";

export type InputSize = "xs" | "sm" | "md" | "lg" | "xl" | "custom";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  controlSize?: InputSize;
  hasError?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  containerClassName?: string;
  leftIconClassName?: string;
  rightIconClassName?: string;
}

const layoutSizeClasses: Record<Exclude<InputSize, "custom">, string> = {
  xs: "h-7 text-xs",
  sm: "h-9 text-base md:text-xs",
  md: "h-10 text-base md:text-sm",
  lg: "h-11 text-base",
  xl: "h-12 text-base md:text-sm",
};

const defaultLeftPadding: Record<Exclude<InputSize, "custom">, string> = {
  xs: "pl-2.5",
  sm: "pl-3",
  md: "pl-3.5",
  lg: "pl-4",
  xl: "pl-4",
};

const defaultRightPadding: Record<Exclude<InputSize, "custom">, string> = {
  xs: "pr-2.5",
  sm: "pr-3",
  md: "pr-3.5",
  lg: "pr-4",
  xl: "pr-4",
};

const iconLeftPadding: Record<Exclude<InputSize, "custom">, string> = {
  xs: "pl-7",
  sm: "pl-9",
  md: "pl-9",
  lg: "pl-10",
  xl: "pl-10",
};

const iconRightPadding: Record<Exclude<InputSize, "custom">, string> = {
  xs: "pr-7",
  sm: "pr-8",
  md: "pr-9",
  lg: "pr-10",
  xl: "pr-11",
};

const iconLeftOffset: Record<InputSize, string> = {
  xs: "left-2.5",
  sm: "left-3",
  md: "left-3",
  lg: "left-3.5",
  xl: "left-3.5",
  custom: "left-3",
};

const iconRightOffset: Record<InputSize, string> = {
  xs: "right-2",
  sm: "right-2.5",
  md: "right-2.5",
  lg: "right-3",
  xl: "right-3",
  custom: "right-3",
};

/**
 * Input — Ô nhập liệu chuẩn hóa Phở Việt (Minimal Emerald POS).
 * - Size tokens đồng bộ với Button & Select:
 *   + xs: 28px (h-7, px-2.5, 12px)
 *   + sm: 36px (h-9, px-3, 16px mobile / 12px desktop)
 *   + md: 40px (h-10, px-3.5, 16px mobile / 14px desktop) — Default cho Admin forms & toolbars
 *   + lg: 44px (h-11, px-4, 16px) — Mobile touch
 *   + xl: 48px (h-12, px-4, 16px mobile / 14px desktop) — Auth / Hero forms
 *   + custom: Giữ nguyên surface/border/focus/error tokens, caller tự kiểm soát height/font/padding (vd: ô nhập OTP h-14)
 * - Bo góc chuẩn: rounded-xl (12px), nền bg-white, viền border-slate-200.
 */
export const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    {
      controlSize = "md",
      hasError = false,
      leftIcon,
      rightIcon,
      className = "",
      containerClassName = "w-full",
      leftIconClassName = "",
      rightIconClassName = "",
      disabled,
      ...props
    },
    ref
  ) => {
    const paddingClasses =
      controlSize === "custom"
        ? ""
        : `${leftIcon ? iconLeftPadding[controlSize] : defaultLeftPadding[controlSize]} ${
            rightIcon ? iconRightPadding[controlSize] : defaultRightPadding[controlSize]
          }`;

    const sizeClass = controlSize === "custom" ? "" : layoutSizeClasses[controlSize];

    return (
      <div className={`relative ${containerClassName}`}>
        {leftIcon && (
          <div
            className={`absolute z-10 ${iconLeftOffset[controlSize]} top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none flex items-center justify-center shrink-0 ${leftIconClassName}`}
          >
            {leftIcon}
          </div>
        )}
        <input
          ref={ref}
          disabled={disabled}
          aria-invalid={props["aria-invalid"] ?? (hasError || undefined)}
          className={`${controlBaseSurface} ${sizeClass} ${paddingClasses} ${getControlStateClasses(
            hasError
          )} ${className}`}
          {...props}
        />
        {rightIcon && (
          <div
            className={`absolute z-10 ${iconRightOffset[controlSize]} top-1/2 -translate-y-1/2 text-slate-500 flex items-center justify-center shrink-0 ${rightIconClassName}`}
          >
            {rightIcon}
          </div>
        )}
      </div>
    );
  }
);

Input.displayName = "Input";
