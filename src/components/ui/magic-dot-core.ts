import type React from 'react';

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export type MagicDotFadeStyle = 'radial' | 'vertical' | 'none';
export type MagicDotPresetName = 'hero' | 'section' | 'compact';

export interface MagicDotConfig {
  spacing: number;
  dotSize: number;
  color: string;
  baseOpacity: number;
  activeOpacity: number;
  activeDotSize: number;
  interactionRadius: number;
  interactive: boolean;
  fadeEdges: boolean;
  fadeStyle: MagicDotFadeStyle;
}

/**
 * Shared presets for Phở Việt public homepage sections.
 * Keeps a unified 22px grid rhythm and 1.2px base dot scale across sections.
 */
export const MAGIC_DOT_PRESETS: Record<MagicDotPresetName, MagicDotConfig> = {
  hero: {
    color: '#1D725E',
    dotSize: 1.2,
    spacing: 22,
    baseOpacity: 0.22,
    activeOpacity: 0.75,
    activeDotSize: 2.0,
    interactionRadius: 135,
    interactive: true,
    fadeEdges: true,
    fadeStyle: 'radial',
  },
  section: {
    color: '#35977D',
    dotSize: 1.2,
    spacing: 22,
    baseOpacity: 0.18,
    activeOpacity: 0.7,
    activeDotSize: 1.9,
    interactionRadius: 130,
    interactive: true,
    fadeEdges: true,
    fadeStyle: 'radial',
  },
  compact: {
    color: '#35977D',
    dotSize: 1.2,
    spacing: 22,
    baseOpacity: 0.16,
    activeOpacity: 0.65,
    activeDotSize: 1.85,
    interactionRadius: 120,
    interactive: true,
    fadeEdges: true,
    fadeStyle: 'radial',
  },
};

export const DEFAULT_MAGIC_DOT_CONFIG: MagicDotConfig = {
  spacing: 22,
  dotSize: 1.2,
  color: '#35977D',
  baseOpacity: 0.2,
  activeOpacity: 0.75,
  activeDotSize: 2.0,
  interactionRadius: 130,
  interactive: true,
  fadeEdges: true,
  fadeStyle: 'radial',
};

const FALLBACK_RGB: RgbColor = { r: 53, g: 151, b: 125 }; // #35977D

function clampByte(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(255, Math.round(n)));
}

function hslToRgb(h: number, sPercent: number, lPercent: number): RgbColor {
  const hue = ((h % 360) + 360) % 360;
  const s = Math.max(0, Math.min(100, sPercent)) / 100;
  const l = Math.max(0, Math.min(100, lPercent)) / 100;

  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = l - c / 2;

  let r1 = 0;
  let g1 = 0;
  let b1 = 0;

  if (hue < 60) {
    r1 = c;
    g1 = x;
  } else if (hue < 120) {
    r1 = x;
    g1 = c;
  } else if (hue < 180) {
    g1 = c;
    b1 = x;
  } else if (hue < 240) {
    g1 = x;
    b1 = c;
  } else if (hue < 300) {
    r1 = x;
    b1 = c;
  } else {
    r1 = c;
    b1 = x;
  }

  return {
    r: clampByte((r1 + m) * 255),
    g: clampByte((g1 + m) * 255),
    b: clampByte((b1 + m) * 255),
  };
}

/**
 * Converts hex (#RGB / #RRGGBB / #RRGGBBAA), rgb()/rgba(), or hsl()/hsla() strings
 * into an RGB tuple for canvas rendering.
 */
export function parseColorToRgb(colorStr: string): RgbColor {
  const trimmed = colorStr.trim();

  if (trimmed.startsWith('#')) {
    const hex = trimmed.slice(1);
    if (hex.length === 3 || hex.length === 4) {
      const r = parseInt(hex[0] + hex[0], 16);
      const g = parseInt(hex[1] + hex[1], 16);
      const b = parseInt(hex[2] + hex[2], 16);
      if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
        return { r, g, b };
      }
    }
    if (hex.length === 6 || hex.length === 8) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
        return { r, g, b };
      }
    }
  }

  const lower = trimmed.toLowerCase();
  if (lower.startsWith('hsl')) {
    const nums = lower.match(/-?\d*\.?\d+/g);
    if (nums && nums.length >= 3) {
      return hslToRgb(Number(nums[0]), Number(nums[1]), Number(nums[2]));
    }
  }

  if (lower.startsWith('rgb')) {
    const nums = lower.match(/\d*\.?\d+/g);
    if (nums && nums.length >= 3) {
      return {
        r: clampByte(Number(nums[0])),
        g: clampByte(Number(nums[1])),
        b: clampByte(Number(nums[2])),
      };
    }
  }

  return FALLBACK_RGB;
}

export interface GridMetrics {
  cols: number;
  rows: number;
  startX: number;
  startY: number;
}

export function computeGridMetrics(
  width: number,
  height: number,
  spacing: number
): GridMetrics | null {
  if (width <= 0 || height <= 0 || spacing <= 0) return null;
  const cols = Math.ceil(width / spacing) + 1;
  const rows = Math.ceil(height / spacing) + 1;
  const startX = (width - (cols - 1) * spacing) / 2;
  const startY = (height - (rows - 1) * spacing) / 2;
  return { cols, rows, startX, startY };
}

export interface PointerTargetState {
  x: number;
  y: number;
  active: boolean;
}

export interface PointerCurrentState {
  x: number;
  y: number;
  strength: number;
}

/**
 * Snap current pointer coordinates on fresh entry or after full fade-out
 * so the glow does not streak across the section from the previous exit point.
 */
export function snapPointerOnEntry(
  target: PointerTargetState,
  current: PointerCurrentState
): void {
  if (current.strength <= 0.01 || current.x < -1000) {
    current.x = target.x;
    current.y = target.y;
  }
}

export function hasPendingAnimation(
  target: PointerTargetState,
  current: PointerCurrentState
): boolean {
  const isMouseMoving =
    target.active &&
    Math.hypot(target.x - current.x, target.y - current.y) > 0.15;
  const targetStrength = target.active ? 1 : 0;
  const isFading = Math.abs(targetStrength - current.strength) > 0.005;
  return isMouseMoving || isFading || (target.active && current.strength < 0.99);
}

/**
 * Advances one frame of pointer interpolation. Returns true if another frame is needed.
 */
export function stepPointerState(
  target: PointerTargetState,
  current: PointerCurrentState
): boolean {
  current.x += (target.x - current.x) * 0.14;
  current.y += (target.y - current.y) * 0.14;

  const targetStrength = target.active ? 1 : 0;
  current.strength += (targetStrength - current.strength) * 0.12;

  const shouldContinue = hasPendingAnimation(target, current);
  if (!shouldContinue && !target.active) {
    // Clamp residual strength to 0 so the final idle render leaves zero leftover glow.
    current.strength = 0;
  }
  return shouldContinue;
}

export interface RenderDotGridParams {
  width: number;
  height: number;
  spacing: number;
  dotSize: number;
  activeDotSize: number;
  baseOpacity: number;
  activeOpacity: number;
  interactionRadius: number;
  rgbPrefix: string;
  canInteract: boolean;
  mouse: PointerCurrentState;
}

export interface CanvasDrawContext {
  clearRect: (x: number, y: number, w: number, h: number) => void;
  beginPath: () => void;
  moveTo: (x: number, y: number) => void;
  arc: (x: number, y: number, r: number, startAngle: number, endAngle: number) => void;
  fill: () => void;
  fillStyle: string | CanvasGradient | CanvasPattern;
}

/**
 * Renders the dot grid without double-painting active dots over base dots,
 * preventing bullseye alpha-compositing artifacts and guaranteeing exact activeOpacity.
 */
export function renderDotGrid(
  ctx: CanvasDrawContext,
  params: RenderDotGridParams
): void {
  const {
    width,
    height,
    spacing,
    dotSize,
    activeDotSize,
    baseOpacity,
    activeOpacity,
    interactionRadius,
    rgbPrefix,
    canInteract,
    mouse,
  } = params;

  const metrics = computeGridMetrics(width, height, spacing);
  if (!metrics) return;

  const { cols, rows, startX, startY } = metrics;
  ctx.clearRect(0, 0, width, height);

  const hasActiveGlow =
    canInteract && mouse.strength > 0.01 && interactionRadius > 0;

  let minCol = 0;
  let maxCol = -1;
  let minRow = 0;
  let maxRow = -1;

  if (hasActiveGlow) {
    minCol = Math.max(0, Math.floor((mouse.x - interactionRadius - startX) / spacing));
    maxCol = Math.min(cols - 1, Math.ceil((mouse.x + interactionRadius - startX) / spacing));
    minRow = Math.max(0, Math.floor((mouse.y - interactionRadius - startY) / spacing));
    maxRow = Math.min(rows - 1, Math.ceil((mouse.y + interactionRadius - startY) / spacing));
  }

  const activeDots: Array<{ x: number; y: number; radius: number; opacity: number }> = [];

  // Pass 1: Batch all static base dots in a single path; defer dots within interactionRadius.
  ctx.beginPath();
  for (let r = 0; r < rows; r++) {
    const y = startY + r * spacing;
    const rowInBox = hasActiveGlow && r >= minRow && r <= maxRow;

    for (let c = 0; c < cols; c++) {
      const x = startX + c * spacing;

      if (rowInBox && c >= minCol && c <= maxCol) {
        const dist = Math.hypot(x - mouse.x, y - mouse.y);
        if (dist < interactionRadius) {
          const factor = 1 - dist / interactionRadius;
          const smoothFactor = factor * factor * (3 - 2 * factor) * mouse.strength;
          if (smoothFactor > 0.005) {
            activeDots.push({
              x,
              y,
              radius: dotSize + (activeDotSize - dotSize) * smoothFactor,
              opacity: baseOpacity + (activeOpacity - baseOpacity) * smoothFactor,
            });
            continue;
          }
        }
      }

      ctx.moveTo(x + dotSize, y);
      ctx.arc(x, y, dotSize, 0, Math.PI * 2);
    }
  }
  ctx.fillStyle = `rgba(${rgbPrefix}, ${baseOpacity})`;
  ctx.fill();

  // Pass 2: Draw each active dot once with its exact interpolated radius & opacity.
  for (const dot of activeDots) {
    ctx.beginPath();
    ctx.arc(dot.x, dot.y, dot.radius, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${rgbPrefix}, ${dot.opacity})`;
    ctx.fill();
  }
}

export function buildMagicDotMaskStyle(
  fadeEdges: boolean,
  fadeStyle: MagicDotFadeStyle
): React.CSSProperties {
  if (!fadeEdges || fadeStyle === 'none') return {};

  const maskValue =
    fadeStyle === 'radial'
      ? 'radial-gradient(ellipse at center, rgba(0,0,0,1) 40%, rgba(0,0,0,0) 85%)'
      : 'linear-gradient(to bottom, transparent, rgba(0,0,0,1) 12%, rgba(0,0,0,1) 88%, transparent)';

  return {
    maskImage: maskValue,
    WebkitMaskImage: maskValue,
  };
}
