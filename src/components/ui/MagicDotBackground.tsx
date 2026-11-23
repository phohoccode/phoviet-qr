'use client';

import React, { useEffect, useRef } from 'react';

export interface MagicDotBackgroundProps {
  /** Khoảng cách giữa các chấm (px), mặc định 22 */
  spacing?: number;
  /** Bán kính chấm cơ bản (px), mặc định 1.2 */
  dotSize?: number;
  /** Màu của chấm (hex hoặc rgb), mặc định '#35977D' (màu xanh thương hiệu Phở Việt) */
  color?: string;
  /** Độ mờ tĩnh ban đầu của chấm (0.1 - 0.4), mặc định 0.2 */
  baseOpacity?: number;
  /** Độ mờ cực đại khi con trỏ chuột đến gần (0.4 - 1.0), mặc định 0.75 */
  activeOpacity?: number;
  /** Kích thước bán kính cực đại khi con trỏ chuột đến gần (px), mặc định 2.0 */
  activeDotSize?: number;
  /** Bán kính vùng tương tác quanh con trỏ (px), mặc định 130 */
  interactionRadius?: number;
  /** Bật tương tác chuột trên desktop, mặc định true */
  interactive?: boolean;
  /** Áp dụng mặt nạ mờ viền (fade edges) mềm mại ở rìa, mặc định true */
  fadeEdges?: boolean;
  /** Kiểu mờ viền: 'radial' | 'vertical' | 'none', mặc định 'radial' */
  fadeStyle?: 'radial' | 'vertical' | 'none';
  /** Tùy biến className */
  className?: string;
}

/** Chuyển đổi mã màu hex (#35977D) sang RGB tuple để tối ưu hiệu năng vẽ canvas */
function parseColorToRgb(colorStr: string): { r: number; g: number; b: number } {
  if (colorStr.startsWith('#')) {
    const hex = colorStr.replace('#', '');
    if (hex.length === 3) {
      return {
        r: parseInt(hex[0] + hex[0], 16),
        g: parseInt(hex[1] + hex[1], 16),
        b: parseInt(hex[2] + hex[2], 16),
      };
    }
    if (hex.length >= 6) {
      return {
        r: parseInt(hex.slice(0, 2), 16),
        g: parseInt(hex.slice(2, 4), 16),
        b: parseInt(hex.slice(4, 6), 16),
      };
    }
  }

  const rgbMatch = colorStr.match(/\d+/g);
  if (rgbMatch && rgbMatch.length >= 3) {
    return {
      r: Number(rgbMatch[0]),
      g: Number(rgbMatch[1]),
      b: Number(rgbMatch[2]),
    };
  }

  // Fallback: Phở Việt brand emerald (#35977D)
  return { r: 53, g: 151, b: 125 };
}

/**
 * MagicDotBackground — Interactive Modern SaaS Dot Grid (Phở Việt QR Ordering)
 *
 * Tính năng & Hiệu năng:
 * - Modern Flat UI: Chấm nhỏ (1.2px), khoảng cách đều (22px), thẩm mỹ thanh lịch chuẩn SaaS.
 * - Tương tác chuột mượt mà (Desktop): Các chấm gần chuột sáng dần và hơi nở nhẹ với easing tự nhiên.
 * - Cơ chế Sleep khi đứng yên: Khi chuột không di chuyển hoặc rời khỏi vùng, rAF tự động dừng hoàn toàn (0% CPU).
 * - Mobile & Reduced Motion: Chuyển sang dot grid tĩnh, không lắng nghe touchmove, không tốn pin.
 * - IntersectionObserver: Tự động tạm dừng hoạt họa khi section bị cuộn ra khỏi khung nhìn.
 * - DevicePixelRatio: Khử răng cưa hoàn hảo trên màn hình Retina / HiDPI.
 * - Không chặn thao tác: pointer-events-none hoàn toàn, bảo toàn 100% tương tác nút bấm, form, QR.
 */
export const MagicDotBackground: React.FC<MagicDotBackgroundProps> = ({
  spacing = 22,
  dotSize = 1.2,
  color = '#35977D',
  baseOpacity = 0.2,
  activeOpacity = 0.75,
  activeDotSize = 2.0,
  interactionRadius = 130,
  interactive = true,
  fadeEdges = true,
  fadeStyle = 'radial',
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const rgb = parseColorToRgb(color);
    const rgbPrefix = `${rgb.r}, ${rgb.g}, ${rgb.b}`;

    // Kiểm tra thiết bị có hỗ trợ hover chuột thực tế và có bật giảm chuyển động hay không
    const hasFinePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const canInteract = interactive && hasFinePointer && !prefersReducedMotion;

    let width = 0;
    let height = 0;
    let dpr = 1;

    // Vị trí chuột mục tiêu & nội suy mượt mà (lerp)
    const targetMouse = { x: -9999, y: -9999, active: false };
    const currentMouse = { x: -9999, y: -9999, strength: 0 };

    let isVisibleOnScreen = true;
    let isTabActive = !document.hidden;
    let animFrameId: number | null = null;
    let isLoopRunning = false;

    /** Vẽ toàn bộ lưới chấm tĩnh và vùng sáng tương tác quanh chuột */
    const render = () => {
      if (!ctx || width <= 0 || height <= 0) return;

      ctx.clearRect(0, 0, width, height);

      const cols = Math.ceil(width / spacing) + 1;
      const rows = Math.ceil(height / spacing) + 1;
      const startX = (width - (cols - 1) * spacing) / 2;
      const startY = (height - (rows - 1) * spacing) / 2;

      // 1. Vẽ tất cả các chấm nền tĩnh trong 1 single path duy nhất (< 0.4ms)
      ctx.beginPath();
      for (let r = 0; r < rows; r++) {
        const y = startY + r * spacing;
        for (let c = 0; c < cols; c++) {
          const x = startX + c * spacing;
          ctx.moveTo(x + dotSize, y);
          ctx.arc(x, y, dotSize, 0, Math.PI * 2);
        }
      }
      ctx.fillStyle = `rgba(${rgbPrefix}, ${baseOpacity})`;
      ctx.fill();

      // 2. Nếu có tương tác chuột và đang có độ sáng tương tác (> 0.01)
      if (canInteract && currentMouse.strength > 0.01) {
        const mx = currentMouse.x;
        const my = currentMouse.y;
        const radius = interactionRadius;

        // Tối ưu: Chỉ lặp qua bounding box của vùng tương tác quanh chuột (~100 chấm)
        const minCol = Math.max(0, Math.floor((mx - radius - startX) / spacing));
        const maxCol = Math.min(cols - 1, Math.ceil((mx + radius - startX) / spacing));
        const minRow = Math.max(0, Math.floor((my - radius - startY) / spacing));
        const maxRow = Math.min(rows - 1, Math.ceil((my + radius - startY) / spacing));

        for (let r = minRow; r <= maxRow; r++) {
          const y = startY + r * spacing;
          for (let c = minCol; c <= maxCol; c++) {
            const x = startX + c * spacing;
            const dist = Math.hypot(x - mx, y - my);

            if (dist < radius) {
              const factor = 1 - dist / radius;
              // Smoothstep easing: 3x^2 - 2x^3 tạo chuyển dịch mịn màng tự nhiên
              const smoothFactor = factor * factor * (3 - 2 * factor) * currentMouse.strength;

              const activeR = dotSize + (activeDotSize - dotSize) * smoothFactor;
              const addedOpacity = (activeOpacity - baseOpacity) * smoothFactor;

              ctx.beginPath();
              ctx.arc(x, y, activeR, 0, Math.PI * 2);
              ctx.fillStyle = `rgba(${rgbPrefix}, ${addedOpacity})`;
              ctx.fill();
            }
          }
        }
      }
    };

    /** Animation Loop có kiểm soát: tự dừng hoàn toàn khi chuột đứng yên hoặc ra ngoài */
    const loop = () => {
      if (!isLoopRunning) return;

      if (!isVisibleOnScreen || !isTabActive) {
        isLoopRunning = false;
        animFrameId = null;
        return;
      }

      // Lerp vị trí chuột theo hệ số 0.14
      currentMouse.x += (targetMouse.x - currentMouse.x) * 0.14;
      currentMouse.y += (targetMouse.y - currentMouse.y) * 0.14;

      // Nội suy độ mạnh của hiệu ứng (fade in khi chuột vào, fade out khi chuột ra)
      const targetStrength = targetMouse.active ? 1 : 0;
      currentMouse.strength += (targetStrength - currentMouse.strength) * 0.12;

      render();

      const isMouseMoving =
        Math.hypot(targetMouse.x - currentMouse.x, targetMouse.y - currentMouse.y) > 0.15;
      const isFading = Math.abs(targetStrength - currentMouse.strength) > 0.005;

      // Nếu chuột vẫn di chuyển hoặc đang chuyển giao độ mờ, tiếp tục rAF
      if (isMouseMoving || isFading || (targetMouse.active && currentMouse.strength < 0.99)) {
        animFrameId = requestAnimationFrame(loop);
      } else {
        // Chuột đã đứng yên hoặc đã fade out xong -> Ngừng loop để tiết kiệm pin (0% CPU)
        isLoopRunning = false;
        animFrameId = null;
      }
    };

    const wakeUpLoop = () => {
      if (!canInteract || !isVisibleOnScreen || !isTabActive) return;
      if (!isLoopRunning) {
        isLoopRunning = true;
        animFrameId = requestAnimationFrame(loop);
      }
    };

    /** Resize canvas theo kích thước phần tử cha và scale devicePixelRatio */
    const handleResize = () => {
      const rect = container.getBoundingClientRect();
      width = Math.floor(rect.width);
      height = Math.floor(rect.height);

      if (width <= 0 || height <= 0) return;

      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      ctx.resetTransform?.();
      ctx.scale(dpr, dpr);

      render();
    };

    // Theo dõi thay đổi kích thước của phần tử chứa
    const resizeObserver = new ResizeObserver(() => {
      handleResize();
    });
    resizeObserver.observe(container);

    // IntersectionObserver: Ngừng chạy animation nếu section ra khỏi viewport
    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        isVisibleOnScreen = entry.isIntersecting;
        if (isVisibleOnScreen) {
          render();
        } else if (isLoopRunning && animFrameId) {
          cancelAnimationFrame(animFrameId);
          isLoopRunning = false;
          animFrameId = null;
        }
      },
      { threshold: 0.05 }
    );
    intersectionObserver.observe(container);

    // Lắng nghe visibilitychange: Tạm dừng khi tab ẩn
    const handleVisibilityChange = () => {
      isTabActive = !document.hidden;
      if (isTabActive && isVisibleOnScreen) {
        render();
      } else if (isLoopRunning && animFrameId) {
        cancelAnimationFrame(animFrameId);
        isLoopRunning = false;
        animFrameId = null;
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    // Lắng nghe chuột trên phần tử cha (Section) để nhận diện di chuyển ngay cả khi di qua nội dung con
    const parentSection = container.parentElement;

    const handlePointerMove = (e: PointerEvent) => {
      if (!canInteract || e.pointerType === 'touch') return;
      const rect = container.getBoundingClientRect();
      targetMouse.x = e.clientX - rect.left;
      targetMouse.y = e.clientY - rect.top;
      targetMouse.active = true;

      // Đặt vị trí khởi đầu tức thì nếu lần đầu rê vào
      if (currentMouse.x < -1000) {
        currentMouse.x = targetMouse.x;
        currentMouse.y = targetMouse.y;
      }

      wakeUpLoop();
    };

    const handlePointerLeave = () => {
      if (!canInteract) return;
      targetMouse.active = false;
      wakeUpLoop();
    };

    if (canInteract && parentSection) {
      parentSection.addEventListener('pointermove', handlePointerMove, { passive: true });
      parentSection.addEventListener('pointerleave', handlePointerLeave, { passive: true });
    }

    handleResize();

    return () => {
      if (animFrameId) cancelAnimationFrame(animFrameId);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (parentSection) {
        parentSection.removeEventListener('pointermove', handlePointerMove);
        parentSection.removeEventListener('pointerleave', handlePointerLeave);
      }
    };
  }, [
    spacing,
    dotSize,
    color,
    baseOpacity,
    activeOpacity,
    activeDotSize,
    interactionRadius,
    interactive,
  ]);

  // CSS mask cho hiệu ứng fadeEdges mượt mà chuẩn SaaS
  const maskStyle: React.CSSProperties =
    fadeEdges && fadeStyle === 'radial'
      ? {
          maskImage: 'radial-gradient(ellipse at center, rgba(0,0,0,1) 40%, rgba(0,0,0,0) 85%)',
          WebkitMaskImage:
            'radial-gradient(ellipse at center, rgba(0,0,0,1) 40%, rgba(0,0,0,0) 85%)',
        }
      : fadeEdges && fadeStyle === 'vertical'
        ? {
            maskImage:
              'linear-gradient(to bottom, transparent, rgba(0,0,0,1) 12%, rgba(0,0,0,1) 88%, transparent)',
            WebkitMaskImage:
              'linear-gradient(to bottom, transparent, rgba(0,0,0,1) 12%, rgba(0,0,0,1) 88%, transparent)',
          }
        : {};

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      data-testid="magic-dot-background"
      style={maskStyle}
      className={`absolute inset-0 pointer-events-none select-none overflow-hidden z-0 ${className}`}
    >
      <canvas
        ref={canvasRef}
        className="block w-full h-full pointer-events-none"
      />
    </div>
  );
};
