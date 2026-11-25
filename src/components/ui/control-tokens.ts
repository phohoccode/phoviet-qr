/**
 * Phở Việt Design System — Control Tokens & Sizing Standard
 *
 * 1. Border Radius:
 *    - Controls (Button, Input, Select, Textarea, Datepicker, Chip): rounded-xl (12px)
 *    - Segmented Tab Inner Items (đồng tâm): rounded-lg (8px) bên trong khung rounded-xl
 *    - Containers (Card, Modal, Drawer): rounded-2xl (16px)
 *    - Static Badges (trạng thái nhỏ không bấm): rounded-lg (8px)
 *
 * 2. Heights:
 *    - xs: h-7 (28px)
 *    - sm (Thu gọn / dòng con): h-9 (36px)
 *    - md (Mặc định): h-10 (40px)
 *    - lg (Touch CTA / form lớn): h-11 (44px)
 *    - xl (Hero / Login): h-12 (48px)
 *
 * 3. Surface, Focus & Error:
 *    - Nền mặc định: bg-white border border-slate-200
 *    - Focus: focus:outline-none focus:border-[#35977D] focus:ring-2 focus:ring-[#35977D]/15
 *    - Error: border-rose-300 bg-rose-50/40 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/15
 */

export const controlFocus =
  "border-slate-200 bg-white focus:outline-none focus:border-[#35977D] focus:ring-2 focus:ring-[#35977D]/15";

export const controlFocusError =
  "border-rose-300 bg-rose-50/40 focus:outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-500/15";

export const controlBaseSurface =
  "w-full rounded-xl border font-normal text-slate-900 placeholder:text-slate-400 transition-all disabled:opacity-50 disabled:cursor-not-allowed disabled:bg-slate-50";

export function getControlStateClasses(hasError = false): string {
  return hasError ? controlFocusError : controlFocus;
}

/** Chiều cao và padding chuẩn cho form controls (input) */
export const inputVariants = {
  xs: `h-7 px-2.5 text-xs ${controlBaseSurface} ${controlFocus}`,
  sm: `h-9 px-3 text-base md:text-xs ${controlBaseSurface} ${controlFocus}`,
  md: `h-10 px-3.5 text-base md:text-sm ${controlBaseSurface} ${controlFocus}`,
  lg: `h-11 px-4 text-base ${controlBaseSurface} ${controlFocus}`,
  xl: `h-12 px-4 text-base md:text-sm ${controlBaseSurface} ${controlFocus}`,
};

/** Select native có mũi tên ChevronDown đặt pointer-events-none */
export const selectVariants = {
  xs: `h-7 pl-2.5 pr-7 text-xs appearance-none cursor-pointer ${controlBaseSurface} ${controlFocus}`,
  sm: `h-9 pl-3 pr-8 text-base md:text-xs appearance-none cursor-pointer ${controlBaseSurface} ${controlFocus}`,
  md: `h-10 pl-3.5 pr-9 text-base md:text-sm appearance-none cursor-pointer ${controlBaseSurface} ${controlFocus}`,
  lg: `h-11 pl-4 pr-10 text-base appearance-none cursor-pointer ${controlBaseSurface} ${controlFocus}`,
};

/** Textarea chuẩn hóa */
export const textareaVariants = {
  sm: `p-2.5 text-base md:text-xs ${controlBaseSurface} ${controlFocus}`,
  md: `p-3 text-base md:text-sm ${controlBaseSurface} ${controlFocus}`,
  lg: `p-3.5 text-base ${controlBaseSurface} ${controlFocus}`,
};

/** Button sizes & variants */
export const buttonSizeVariants = {
  sm: "h-9 rounded-xl px-3 text-xs font-medium gap-1.5",
  md: "h-10 rounded-xl px-4 text-sm font-medium gap-2",
  lg: "h-11 rounded-xl px-5 text-sm font-semibold gap-2.5",
  iconSm: "h-9 w-9 p-0 rounded-xl justify-center shrink-0",
  iconMd: "h-10 w-10 p-0 rounded-xl justify-center shrink-0",
  iconLg: "h-11 w-11 p-0 rounded-xl justify-center shrink-0",
};

export const buttonColorVariants = {
  primary:
    "bg-[#35977D] hover:bg-[#2B836B] active:scale-[0.98] text-white border-transparent shadow-none",
  secondary:
    "bg-[#E8F4F0] hover:bg-[#D3EDE4] active:scale-[0.98] text-[#35977D] border border-[#C6E7DC] shadow-none",
  outline:
    "bg-white hover:bg-slate-50 active:scale-[0.98] text-slate-700 border border-slate-200 shadow-none",
  ghost:
    "bg-transparent hover:bg-slate-100 active:scale-[0.98] text-slate-700 hover:text-slate-900 border-transparent shadow-none",
  destructive:
    "bg-rose-600 hover:bg-rose-700 active:scale-[0.98] text-white border-transparent shadow-none",
};

/** Segmented Control: Khung ngoài rounded-xl p-1, item bên trong rounded-lg */
export const segmentedControlTokens = {
  container: "bg-slate-100 p-1 rounded-xl border border-slate-200/60 flex items-center",
  itemActive: "rounded-lg bg-white text-[#35977D] font-bold shadow-none",
  itemInactive: "rounded-lg text-slate-500 hover:text-slate-800 font-medium",
};

/** Chip lọc độc lập: rounded-xl */
export const filterChipTokens = {
  active: "h-9 px-3.5 rounded-xl text-xs font-semibold bg-[#35977D] text-white shadow-none transition-colors",
  inactive: "h-9 px-3.5 rounded-xl text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 shadow-none transition-colors",
};

/** Thẻ lựa chọn / thẻ trạng thái active chuẩn Minimal Emerald */
export const cardStateTokens = {
  active: "border-[#35977D] bg-[#E8F4F0]/50 shadow-none",
  inactive: "border-slate-200/80 bg-white hover:border-slate-300 shadow-none",
};
