import React from "react";

export interface DrawerProps {
  isClosing?: boolean;
  onClose: () => void;
  children: React.ReactNode;
  maxWidthClass?: string;
  surfaceClass?: string;
  borderColorClass?: string;
  grabHandleBgClass?: string;
  backdropClassName?: string;
  className?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
  "aria-label"?: string;
}

/**
 * Drawer — Khung ngăn kéo chuẩn hóa Phở Việt (Minimal Emerald POS).
 * - Desktop (>= sm): Trượt từ cạnh phải, cao toàn màn hình (h-full), viền trái thẳng (rounded-none border-l).
 * - Mobile (< sm): Bottom sheet (rounded-t-[28px], max-h-[88dvh]) kèm thanh grab handle ở đỉnh.
 */
export const Drawer: React.FC<DrawerProps> = ({
  isClosing = false,
  onClose,
  children,
  maxWidthClass = "sm:max-w-[490px]",
  surfaceClass = "bg-white",
  borderColorClass = "border-slate-200",
  grabHandleBgClass = "bg-white",
  backdropClassName = "",
  className = "",
  "aria-labelledby": ariaLabelledBy,
  "aria-describedby": ariaDescribedBy,
  "aria-label": ariaLabel,
}) => {
  return (
    <div
      className={`fixed inset-0 z-50 flex items-end sm:items-stretch sm:justify-end bg-slate-900/40 backdrop-blur-[1.5px] ${
        isClosing ? "animate-dialog-backdrop-out" : "animate-dialog-backdrop-in"
      } ${backdropClassName}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby={ariaLabelledBy}
      aria-describedby={ariaDescribedBy}
      aria-label={ariaLabel}
      onClick={onClose}
    >
      <div
        className={`w-full max-h-[88dvh] rounded-t-[28px] border-t sm:h-full sm:max-h-full sm:rounded-none sm:border-t-0 sm:border-l ${borderColorClass} ${maxWidthClass} ${surfaceClass} shadow-2xl overflow-hidden flex flex-col pointer-events-auto ${
          isClosing
            ? "animate-sheet-slide-down sm:animate-drawer-out"
            : "animate-sheet-slide-up sm:animate-drawer-in"
        } ${className}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Grab handle trên mobile */}
        <div
          className={`sm:hidden pt-2.5 pb-1 flex justify-center shrink-0 ${grabHandleBgClass}`}
          aria-hidden="true"
        >
          <div className="w-10 h-1 rounded-full bg-slate-300" />
        </div>

        {children}
      </div>
    </div>
  );
};
