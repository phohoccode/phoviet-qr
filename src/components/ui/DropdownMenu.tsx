"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

interface DropdownMenuContextValue {
  close: () => void;
}

const DropdownMenuContext = createContext<DropdownMenuContextValue | null>(null);

export interface DropdownMenuProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger: (props: {
    open: boolean;
    onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
    "aria-expanded": boolean;
    "aria-haspopup": "menu";
  }) => React.ReactNode;
  children: React.ReactNode;
  align?: "left" | "right";
  menuClassName?: string;
  className?: string;
  "aria-label"?: string;
}

/**
 * DropdownMenu — Menu thả xuống chuẩn hóa Phở Việt (Minimal Emerald POS).
 * - Hiệu ứng xuất hiện/đóng đồng nhất (.animate-dropdown-in / .animate-dropdown-out).
 * - Tự động đóng khi click ra ngoài (mousedown / touchstart), nhấn Escape, hoặc chọn item.
 * - Hỗ trợ cả chế độ controlled (open + onOpenChange) và uncontrolled.
 */
export const DropdownMenu: React.FC<DropdownMenuProps> = ({
  open: controlledOpen,
  onOpenChange,
  trigger,
  children,
  align = "right",
  menuClassName = "",
  className = "",
  "aria-label": ariaLabel,
}) => {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const [isClosing, setIsClosing] = useState(false);

  const isControlled = controlledOpen !== undefined;
  const isOpen = isControlled ? controlledOpen : uncontrolledOpen;

  const containerRef = useRef<HTMLDivElement>(null);

  const setOpenState = useCallback(
    (next: boolean) => {
      if (!isControlled) {
        setUncontrolledOpen(next);
      }
      onOpenChange?.(next);
    },
    [isControlled, onOpenChange],
  );

  const requestClose = useCallback(() => {
    if (!isOpen) return;
    setIsClosing(true);
  }, [isOpen]);

  // Thực thi animation đóng 120ms trước khi unmount menu; tự hủy nếu bị đóng từ ngoài
  useEffect(() => {
    if (!isClosing) return;
    if (!isOpen) {
      return;
    }
    const timer = setTimeout(() => {
      setOpenState(false);
      setIsClosing(false);
    }, 120);
    return () => clearTimeout(timer);
  }, [isClosing, isOpen, setOpenState]);

  // Đóng khi click ra ngoài hoặc nhấn phím Escape
  useEffect(() => {
    if (!isOpen) return;

    const handlePointerOutside = (e: MouseEvent | TouchEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        requestClose();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        requestClose();
      }
    };

    document.addEventListener("mousedown", handlePointerOutside);
    document.addEventListener("touchstart", handlePointerOutside);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("mousedown", handlePointerOutside);
      document.removeEventListener("touchstart", handlePointerOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, requestClose]);

  const handleTriggerClick = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      if (isOpen) {
        requestClose();
      } else {
        setIsClosing(false);
        setOpenState(true);
      }
    },
    [isOpen, requestClose, setOpenState],
  );

  const alignClasses =
    align === "left"
      ? "left-0 origin-top-left"
      : "right-0 origin-top-right";

  return (
    <div ref={containerRef} className={`relative shrink-0 ${className}`}>
      {trigger({
        open: isOpen,
        onClick: handleTriggerClick,
        "aria-expanded": isOpen,
        "aria-haspopup": "menu",
      })}

      {isOpen && (
        <DropdownMenuContext.Provider value={{ close: requestClose }}>
          <div
            role="menu"
            aria-label={ariaLabel}
            className={`absolute ${alignClasses} top-full mt-1.5 z-30 w-48 bg-white rounded-xl border border-slate-200 shadow-xl p-1.5 text-xs ${
              isClosing ? "animate-dropdown-out" : "animate-dropdown-in"
            } ${menuClassName}`}
            onClick={(e) => e.stopPropagation()}
          >
            {children}
          </div>
        </DropdownMenuContext.Provider>
      )}
    </div>
  );
};

export type DropdownMenuItemTone =
  | "default"
  | "active"
  | "brand"
  | "warning"
  | "danger";

export interface DropdownMenuItemProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  tone?: DropdownMenuItemTone;
  icon?: React.ReactNode;
  trailing?: React.ReactNode;
  closeOnSelect?: boolean;
}

const toneClasses: Record<DropdownMenuItemTone, string> = {
  default: "text-slate-700 hover:bg-slate-50 hover:text-slate-900 font-medium",
  active: "bg-slate-100 text-slate-900 font-semibold",
  brand: "text-[#35977D] hover:bg-[#E8F4F0] font-medium",
  warning: "text-amber-700 hover:bg-amber-50 font-medium",
  danger: "text-rose-600 hover:bg-rose-50 font-medium",
};

export const DropdownMenuItem: React.FC<DropdownMenuItemProps> = ({
  tone = "default",
  icon,
  trailing,
  children,
  disabled,
  closeOnSelect = true,
  onClick,
  className = "",
  ...props
}) => {
  const menuContext = useContext(DropdownMenuContext);

  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={(e) => {
        if (disabled) return;
        onClick?.(e);
        if (closeOnSelect) {
          menuContext?.close();
        }
      }}
      className={`w-full min-h-9 flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left text-xs transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:bg-transparent ${toneClasses[tone]} ${className}`}
      {...props}
    >
      <span className="flex items-center gap-2 min-w-0 truncate">
        {icon && <span className="shrink-0 flex items-center">{icon}</span>}
        <span className="truncate">{children}</span>
      </span>
      {trailing && <span className="shrink-0 flex items-center">{trailing}</span>}
    </button>
  );
};

export const DropdownMenuLabel: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = "" }) => (
  <div
    className={`px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-400 select-none ${className}`}
  >
    {children}
  </div>
);

export const DropdownMenuSeparator: React.FC<{ className?: string }> = ({
  className = "",
}) => <div className={`my-1 border-t border-slate-100 ${className}`} role="separator" />;
