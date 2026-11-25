import React, { forwardRef } from "react";
import { controlBaseSurface, getControlStateClasses } from "./control-tokens";

export type TextareaSize = "sm" | "md" | "lg";

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  controlSize?: TextareaSize;
  hasError?: boolean;
}

const sizeClasses: Record<TextareaSize, string> = {
  sm: "p-2.5 text-base md:text-xs",
  md: "p-3 text-base md:text-sm",
  lg: "p-3.5 text-base",
};

/**
 * Textarea — Ô nhập văn bản nhiều dòng chuẩn hóa Phở Việt (Minimal Emerald POS).
 * - Đồng bộ surface, border, rounded-xl, focus ring và error state với Input & Select.
 */
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  (
    {
      controlSize = "md",
      hasError = false,
      className = "",
      disabled,
      ...props
    },
    ref
  ) => {
    return (
      <textarea
        ref={ref}
        disabled={disabled}
        aria-invalid={props["aria-invalid"] ?? (hasError || undefined)}
        className={`${controlBaseSurface} ${sizeClasses[controlSize]} ${getControlStateClasses(
          hasError
        )} ${className}`}
        {...props}
      />
    );
  }
);

Textarea.displayName = "Textarea";
