/**
 * Phở Việt Design System — Control Tokens & Sizing Standard
 * 
 * 1. Border Radius:
 *    - Controls (Button, Input, Select, Datepicker, Chip): rounded-xl (12px)
 *    - Segmented Tab Inner Items (đồng tâm): rounded-lg (8px) bên trong khung rounded-xl
 *    - Containers (Card, Modal, Drawer): rounded-2xl (16px)
 *    - Static Badges (trạng thái nhỏ không bấm): rounded-lg (8px)
 * 
 * 2. Heights:
 *    - md (Mặc định): h-10 (40px)
 *    - sm (Thu gọn): h-9 (36px)
 *    - lg (CTA đáy form/modal): h-11 (44px)
 * 
 * 3. Focus & Borders:
 *    - border border-slate-200
 *    - focus:outline-none focus:border-[#1B6B56] focus:ring-2 focus:ring-[#1B6B56]/15
 */

export const controlFocus =
  "focus:outline-none focus:border-[#1B6B56] focus:ring-2 focus:ring-[#1B6B56]/15";

export const controlFocusError =
  "focus:outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-500/15";

/** Chiều cao và padding chuẩn cho form controls (input, select) */
export const inputVariants = {
  sm: `h-9 rounded-xl px-3 text-base md:text-xs bg-slate-50 border border-slate-200 text-slate-900 placeholder:text-slate-400 ${controlFocus} transition-all disabled:opacity-50`,
  md: `h-10 rounded-xl px-3.5 text-base md:text-sm bg-slate-50 border border-slate-200 text-slate-900 placeholder:text-slate-400 ${controlFocus} transition-all disabled:opacity-50`,
  lg: `h-11 rounded-xl px-4 text-base font-medium bg-slate-50 border border-slate-200 text-slate-900 placeholder:text-slate-400 ${controlFocus} transition-all disabled:opacity-50`,
};

/** Select native có mũi tên ChevronDown đặt pointer-events-none */
export const selectVariants = {
  sm: `h-9 rounded-xl pl-3 pr-9 text-base md:text-xs bg-slate-50 border border-slate-200 text-slate-900 appearance-none ${controlFocus} transition-all cursor-pointer disabled:opacity-50`,
  md: `h-10 rounded-xl pl-3.5 pr-9 text-base md:text-sm bg-slate-50 border border-slate-200 text-slate-900 appearance-none ${controlFocus} transition-all cursor-pointer disabled:opacity-50`,
  lg: `h-11 rounded-xl pl-4 pr-10 text-base font-medium bg-slate-50 border border-slate-200 text-slate-900 appearance-none ${controlFocus} transition-all cursor-pointer disabled:opacity-50`,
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
    "bg-[#1B6B56] hover:bg-[#145343] active:scale-[0.98] text-white border-transparent shadow-none",
  secondary:
    "bg-[#E8F5F0] hover:bg-[#d9efe6] active:scale-[0.98] text-[#1B6B56] border border-[#BCE3D4] shadow-none",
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
  itemActive: "rounded-lg bg-white text-[#1B6B56] font-bold shadow-none",
  itemInactive: "rounded-lg text-slate-500 hover:text-slate-800 font-medium",
};

/** Chip lọc độc lập: rounded-xl */
export const filterChipTokens = {
  active: "h-9 px-3.5 rounded-xl text-xs font-semibold bg-[#1B6B56] text-white shadow-none transition-colors",
  inactive: "h-9 px-3.5 rounded-xl text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 shadow-none transition-colors",
};
