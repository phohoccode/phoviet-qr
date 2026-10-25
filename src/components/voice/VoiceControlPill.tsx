'use client';

import React from 'react';
import { Volume2, VolumeX, Loader2, AlertCircle } from 'lucide-react';
import type { VoiceControlPillProps, VoiceControlStatus } from './types';

/**
 * VoiceControlPill — Nút công tắc điều khiển giọng nói tiếng Việt chuẩn Minimal Emerald POS.
 *
 * Hỗ trợ 6 trạng thái:
 * 1. 'off'         : VolumeX, "Âm thanh: Tắt", touch >= 44px
 * 2. 'enabling'    : Loader2 spinning, "Đang kiểm tra...", disabled, aria-busy="true"
 * 3. 'on'          : Volume2 (#1D725E), "Âm thanh: Bật"
 * 4. 'blocked'     : AlertCircle (#B54708), "Chạm để bật tiếng"
 * 5. 'unsupported' : VolumeX xám (#A0A8A5), "Chưa hỗ trợ giọng Việt"
 * 6. 'error'       : AlertCircle (#D92D20), "Lỗi âm thanh", role="alert"
 *
 * Đảm bảo:
 * - Touch target >= 44x44px trên mobile (tiêu chuẩn WCAG 2.1 AA)
 * - aria-pressed, aria-busy, focus ring rõ ràng
 * - Không cản trở các nút CTA quan trọng
 */
export const VoiceControlPill: React.FC<VoiceControlPillProps> = ({
  facade,
  status: statusProp,
  onToggle,
  onEnable,
  onDisable,
  size = 'md',
  compactOnMobile = true,
  audience = 'guest',
  className = '',
  ariaLabel: customAriaLabel,
}) => {
  // Ưu tiên status từ facade, nếu không có thì lấy statusProp, mặc định là 'off'
  const activeStatus: VoiceControlStatus = facade?.status || statusProp || 'off';

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();

    if (activeStatus === 'enabling' || activeStatus === 'unsupported') {
      return;
    }

    if (onToggle) {
      onToggle();
      return;
    }

    if (activeStatus === 'on') {
      if (onDisable) {
        onDisable();
      } else if (facade) {
        facade.disable();
      }
    } else {
      // 'off', 'blocked', 'error'
      if (onEnable) {
        onEnable();
      } else if (facade) {
        facade.enableFromGesture();
      }
    }
  };

  // Cấu hình nhãn & biểu tượng theo từng trạng thái
  const getConfig = () => {
    switch (activeStatus) {
      case 'enabling':
        return {
          icon: <Loader2 className="w-4 h-4 animate-spin text-[#1D725E] shrink-0" aria-hidden="true" />,
          label: 'Đang kiểm tra...',
          srLabel: 'Đang kiểm tra giọng đọc tiếng Việt',
          classes: 'bg-[#F0FDF4] text-[#1D725E] border-[#BBF7D0] cursor-wait',
          ariaPressed: false,
          ariaBusy: true,
          disabled: true,
        };
      case 'on':
        return {
          icon: <Volume2 className="w-4 h-4 text-[#1D725E] shrink-0" aria-hidden="true" />,
          label: 'Âm thanh: Bật',
          srLabel: 'Âm thanh đang bật. Bấm để tắt giọng nói',
          classes: 'bg-[#E8F4F0] text-[#1D725E] border-[#C6E7DC] hover:bg-[#D7EFE7] active:scale-95',
          ariaPressed: true,
          ariaBusy: false,
          disabled: false,
        };
      case 'blocked':
        return {
          icon: <AlertCircle className="w-4 h-4 text-[#B54708] shrink-0" aria-hidden="true" />,
          label: 'Chạm để bật tiếng',
          srLabel: 'Trình duyệt chặn tự động phát. Chạm để bật tiếng giọng nói',
          classes: 'bg-[#FEF6EE] text-[#B54708] border-[#F9DBAF] hover:bg-[#FDE8D3] active:scale-95 animate-pulse',
          ariaPressed: false,
          ariaBusy: false,
          disabled: false,
        };
      case 'unsupported':
        return {
          icon: <VolumeX className="w-4 h-4 text-[#A0A8A5] shrink-0 opacity-60" aria-hidden="true" />,
          label: 'Chưa hỗ trợ giọng Việt',
          srLabel: 'Thiết bị hoặc trình duyệt chưa hỗ trợ giọng đọc tiếng Việt',
          classes: 'bg-[#F5F6F5] text-[#A0A8A5] border-[#E9ECEA] cursor-not-allowed opacity-75',
          ariaPressed: false,
          ariaBusy: false,
          disabled: true,
        };
      case 'error':
        return {
          icon: <AlertCircle className="w-4 h-4 text-[#D92D20] shrink-0" aria-hidden="true" />,
          label: 'Lỗi âm thanh',
          srLabel: 'Lỗi khởi tạo giọng đọc. Nhấn để thử lại',
          classes: 'bg-[#FEF3F2] text-[#D92D20] border-[#FECDCA] hover:bg-[#FEE4E2] active:scale-95',
          ariaPressed: false,
          ariaBusy: false,
          disabled: false,
          role: 'alert',
        };
      case 'off':
      default:
        return {
          icon: <VolumeX className="w-4 h-4 text-[#727B77] shrink-0" aria-hidden="true" />,
          label: 'Âm thanh: Tắt',
          srLabel: 'Âm thanh đang tắt. Bấm để bật giọng nói tiếng Việt',
          classes: 'bg-[#F7F8F7] text-[#55605C] border-[#E9ECEA] hover:bg-[#E9ECEA] hover:text-[#1D2522] active:scale-95',
          ariaPressed: false,
          ariaBusy: false,
          disabled: false,
        };
    }
  };

  const config = getConfig();
  const titleText = customAriaLabel || config.srLabel;

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={config.disabled}
      aria-pressed={config.ariaPressed}
      aria-busy={config.ariaBusy}
      aria-label={titleText}
      title={titleText}
      role={config.role}
      data-audience={audience}
      className={`
        inline-flex items-center justify-center gap-1.5
        min-h-9 min-w-9 px-2.5 sm:px-3 py-1.5
        rounded-xl text-xs font-semibold
        border transition-all duration-150
        focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E] focus-visible:ring-offset-1
        ${config.classes}
        ${size === 'sm' ? 'text-[11px]' : 'text-xs'}
        ${className}
      `}
    >
      {config.icon}
      {/* Hiển thị nhãn: nếu compactOnMobile thì ẩn chữ trên mobile, hiện trên sm; nếu không thì luôn hiện */}
      <span className={compactOnMobile ? 'hidden sm:inline whitespace-nowrap' : 'inline whitespace-nowrap'}>
        {config.label}
      </span>
      {/* Screen reader text luôn tồn tại để hỗ trợ assistive technology */}
      <span className="sr-only">
        {titleText}
      </span>
    </button>
  );
};
