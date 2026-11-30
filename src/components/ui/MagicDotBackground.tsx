'use client';

import React, { useEffect, useRef } from 'react';
import {
  buildMagicDotMaskStyle,
  DEFAULT_MAGIC_DOT_CONFIG,
  hasPendingAnimation,
  MAGIC_DOT_PRESETS,
  parseColorToRgb,
  renderDotGrid,
  snapPointerOnEntry,
  stepPointerState,
  type MagicDotFadeStyle,
  type MagicDotPresetName,
  type PointerCurrentState,
  type PointerTargetState,
} from './magic-dot-core';

export interface MagicDotBackgroundProps {
  /** Preset cấu hình chuẩn hóa theo ngữ cảnh section ('hero' | 'section' | 'compact') */
  preset?: MagicDotPresetName;
  /** Khoảng cách giữa các chấm (px), mặc định 22 */
  spacing?: number;
  /** Bán kính chấm cơ bản (px), mặc định 1.2 */
  dotSize?: number;
  /** Màu của chấm (hex, rgb, hsl hoặc CSS var), mặc định '#35977D' */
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
  fadeStyle?: MagicDotFadeStyle;
  /** Tùy biến className */
  className?: string;
}

function resolveColorString(color: string, element: HTMLElement): string {
  const trimmed = color.trim();
  const varMatch = trimmed.match(/^var\(\s*(--[A-Za-z0-9_-]+)\s*(?:,\s*([^)]+))?\)$/);
  if (!varMatch) return trimmed;

  const computed = getComputedStyle(element).getPropertyValue(varMatch[1]).trim();
  if (computed) return computed;
  return varMatch[2]?.trim() || DEFAULT_MAGIC_DOT_CONFIG.color;
}

/**
 * MagicDotBackground — Interactive Modern SaaS Dot Grid (Phở Việt QR Ordering)
 *
 * Tính năng & Hiệu năng:
 * - Modern Flat UI: Chấm nhỏ (1.2px), khoảng cách đều (22px), thẩm mỹ thanh lịch chuẩn SaaS.
 * - Single-pass Alpha Accuracy: Không vẽ chồng đè 2 lớp lên chấm active (tránh viền bullseye & sai độ mờ).
 * - Cơ chế Sleep khi đứng yên: Khi chuột không di chuyển hoặc đã fade-out xong, rAF dừng hoàn toàn (0% CPU).
 * - Mobile & Reduced Motion: Chuyển sang dot grid tĩnh, lắng nghe thay đổi runtime qua matchMedia.
 * - IntersectionObserver & Visibility: Tạm dừng khi ẩn và tự resume nếu đang chuyển động khi hiện lại.
 */
export const MagicDotBackground: React.FC<MagicDotBackgroundProps> = ({
  preset,
  spacing,
  dotSize,
  color,
  baseOpacity,
  activeOpacity,
  activeDotSize,
  interactionRadius,
  interactive,
  fadeEdges,
  fadeStyle,
  className = '',
}) => {
  const base = preset ? MAGIC_DOT_PRESETS[preset] : DEFAULT_MAGIC_DOT_CONFIG;
  const resolvedSpacing = spacing ?? base.spacing;
  const resolvedDotSize = dotSize ?? base.dotSize;
  const resolvedColor = color ?? base.color;
  const resolvedBaseOpacity = baseOpacity ?? base.baseOpacity;
  const resolvedActiveOpacity = activeOpacity ?? base.activeOpacity;
  const resolvedActiveDotSize = activeDotSize ?? base.activeDotSize;
  const resolvedInteractionRadius = interactionRadius ?? base.interactionRadius;
  const resolvedInteractive = interactive ?? base.interactive;
  const resolvedFadeEdges = fadeEdges ?? base.fadeEdges;
  const resolvedFadeStyle = fadeStyle ?? base.fadeStyle;

  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const rgb = parseColorToRgb(resolveColorString(resolvedColor, container));
    const rgbPrefix = `${rgb.r}, ${rgb.g}, ${rgb.b}`;

    const pointerQuery = window.matchMedia('(hover: hover) and (pointer: fine)');
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const computeCanInteract = () =>
      resolvedInteractive && pointerQuery.matches && !motionQuery.matches;

    let canInteract = computeCanInteract();
    let width = 0;
    let height = 0;

    const targetMouse: PointerTargetState = { x: -9999, y: -9999, active: false };
    const currentMouse: PointerCurrentState = { x: -9999, y: -9999, strength: 0 };

    let isVisibleOnScreen = true;
    let isTabActive = !document.hidden;
    let animFrameId: number | null = null;
    let isLoopRunning = false;

    const stopLoop = () => {
      if (animFrameId !== null) {
        cancelAnimationFrame(animFrameId);
        animFrameId = null;
      }
      isLoopRunning = false;
    };

    const render = () => {
      renderDotGrid(ctx, {
        width,
        height,
        spacing: resolvedSpacing,
        dotSize: resolvedDotSize,
        activeDotSize: resolvedActiveDotSize,
        baseOpacity: resolvedBaseOpacity,
        activeOpacity: resolvedActiveOpacity,
        interactionRadius: resolvedInteractionRadius,
        rgbPrefix,
        canInteract,
        mouse: currentMouse,
      });
    };

    const loop = () => {
      if (!isLoopRunning) return;
      if (!canInteract || !isVisibleOnScreen || !isTabActive) {
        stopLoop();
        return;
      }

      const shouldContinue = stepPointerState(targetMouse, currentMouse);
      render();

      if (shouldContinue) {
        animFrameId = requestAnimationFrame(loop);
      } else {
        stopLoop();
      }
    };

    const wakeUpLoop = () => {
      if (!canInteract || !isVisibleOnScreen || !isTabActive) return;
      if (!isLoopRunning) {
        isLoopRunning = true;
        animFrameId = requestAnimationFrame(loop);
      }
    };

    const handleResize = () => {
      const rect = container.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      if (width <= 0 || height <= 0) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      render();
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    const resumeIfNeeded = () => {
      render();
      if (hasPendingAnimation(targetMouse, currentMouse)) {
        wakeUpLoop();
      }
    };

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        isVisibleOnScreen = Boolean(entry?.isIntersecting);
        if (isVisibleOnScreen) {
          resumeIfNeeded();
        } else {
          stopLoop();
        }
      },
      { threshold: 0.05 }
    );
    intersectionObserver.observe(container);

    const handleVisibilityChange = () => {
      isTabActive = !document.hidden;
      if (isTabActive && isVisibleOnScreen) {
        resumeIfNeeded();
      } else {
        stopLoop();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const handleMediaChange = () => {
      canInteract = computeCanInteract();
      if (!canInteract) {
        targetMouse.active = false;
        currentMouse.strength = 0;
        stopLoop();
      }
      render();
    };
    pointerQuery.addEventListener('change', handleMediaChange);
    motionQuery.addEventListener('change', handleMediaChange);

    const interactionTarget = container.parentElement ?? container;

    const handlePointerMove = (e: PointerEvent) => {
      if (!canInteract || e.pointerType === 'touch') return;
      const rect = container.getBoundingClientRect();
      targetMouse.x = e.clientX - rect.left;
      targetMouse.y = e.clientY - rect.top;
      targetMouse.active = true;
      snapPointerOnEntry(targetMouse, currentMouse);
      wakeUpLoop();
    };

    const handlePointerLeave = () => {
      if (!canInteract) return;
      targetMouse.active = false;
      wakeUpLoop();
    };

    interactionTarget.addEventListener('pointermove', handlePointerMove, { passive: true });
    interactionTarget.addEventListener('pointerleave', handlePointerLeave, { passive: true });
    interactionTarget.addEventListener('pointercancel', handlePointerLeave, { passive: true });

    handleResize();

    return () => {
      stopLoop();
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      pointerQuery.removeEventListener('change', handleMediaChange);
      motionQuery.removeEventListener('change', handleMediaChange);
      interactionTarget.removeEventListener('pointermove', handlePointerMove);
      interactionTarget.removeEventListener('pointerleave', handlePointerLeave);
      interactionTarget.removeEventListener('pointercancel', handlePointerLeave);
    };
  }, [
    resolvedSpacing,
    resolvedDotSize,
    resolvedColor,
    resolvedBaseOpacity,
    resolvedActiveOpacity,
    resolvedActiveDotSize,
    resolvedInteractionRadius,
    resolvedInteractive,
  ]);

  const maskStyle = buildMagicDotMaskStyle(resolvedFadeEdges, resolvedFadeStyle);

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
