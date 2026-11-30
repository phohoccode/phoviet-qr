import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MagicDotBackground } from '@/components/ui/MagicDotBackground';
import {
  MAGIC_DOT_PRESETS,
  parseColorToRgb,
  renderDotGrid,
  snapPointerOnEntry,
  stepPointerState,
  type CanvasDrawContext,
} from '@/components/ui/magic-dot-core';
import { HomeHero } from '@/components/home/HomeHero';
import { HowItWorksSection } from '@/components/home/HowItWorksSection';
import { DineInGuideSection } from '@/components/home/DineInGuideSection';
import { CounterSupportSection } from '@/components/home/CounterSupportSection';

describe('MagicDotBackground — Interactive SaaS Dot Grid Component Tests', () => {
  it('1. Renders properly with aria-hidden="true" and pointer-events-none for non-intrusive layering', () => {
    const html = renderToStaticMarkup(
      React.createElement(MagicDotBackground, {
        color: '#35977D',
        spacing: 22,
        dotSize: 1.2,
      })
    );

    expect(html).toContain('data-testid="magic-dot-background"');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('pointer-events-none');
    expect(html).toContain('absolute inset-0');
    expect(html).toContain('overflow-hidden');
    expect(html).toContain('<canvas');
  });

  it('2. Áp dụng radial fade mask mềm mại khi fadeEdges={true} và fadeStyle="radial"', () => {
    const html = renderToStaticMarkup(
      React.createElement(MagicDotBackground, {
        fadeEdges: true,
        fadeStyle: 'radial',
      })
    );

    expect(html).toContain('radial-gradient');
  });

  it('3. Áp dụng vertical fade mask khi fadeStyle="vertical"', () => {
    const html = renderToStaticMarkup(
      React.createElement(MagicDotBackground, {
        fadeEdges: true,
        fadeStyle: 'vertical',
      })
    );

    expect(html).toContain('linear-gradient');
  });

  it('4. Không áp dụng mask khi fadeEdges={false}', () => {
    const html = renderToStaticMarkup(
      React.createElement(MagicDotBackground, {
        fadeEdges: false,
      })
    );

    expect(html).not.toContain('radial-gradient');
    expect(html).not.toContain('linear-gradient');
  });

  it('5. Tích hợp hoàn hảo vào HomeHero và giữ nguyên các thành phần tương tác chính', () => {
    const html = renderToStaticMarkup(
      React.createElement(HomeHero, {
        takeawayQr: null,
      })
    );

    // Có nền MagicDotBackground
    expect(html).toContain('data-testid="magic-dot-background"');
    // Nội dung CTA và Headline vẫn giữ nguyên không đổi
    expect(html).toContain('Mở thực đơn Mang đi');
    expect(html).toContain('Hướng dẫn ăn tại bàn');
    expect(html).toContain('relative z-10');
  });

  it('6. Tích hợp vào HowItWorksSection và bảo toàn cấu trúc các bước 01, 02, 03', () => {
    const html = renderToStaticMarkup(React.createElement(HowItWorksSection));

    expect(html).toContain('data-testid="magic-dot-background"');
    expect(html).toContain('01');
    expect(html).toContain('02');
    expect(html).toContain('03');
    expect(html).toContain('Quét mã QR');
  });

  it('7. Tích hợp vào DineInGuideSection và bảo toàn sơ đồ bàn ăn cùng nội dung hướng dẫn', () => {
    const html = renderToStaticMarkup(React.createElement(DineInGuideSection));

    expect(html).toContain('data-testid="magic-dot-background"');
    expect(html).toContain('Ăn tại quán? Quét QR ngay trên bàn');
    expect(html).toContain('Ngồi tại bàn nào, quét đúng QR bàn đó');
  });

  it('8. Tích hợp vào CounterSupportSection và bảo toàn thông điệp hỗ trợ tại quầy', () => {
    const html = renderToStaticMarkup(React.createElement(CounterSupportSection));

    expect(html).toContain('data-testid="magic-dot-background"');
    expect(html).toContain('Không có điện thoại? Nhân viên Phở Việt luôn sẵn sàng hỗ trợ.');
  });

  it('9. Hỗ trợ preset và cho phép prop tường minh ghi đè preset', () => {
    const html = renderToStaticMarkup(
      React.createElement(MagicDotBackground, {
        preset: 'compact',
        fadeStyle: 'none',
      })
    );

    expect(html).not.toContain('radial-gradient');
    expect(html).not.toContain('linear-gradient');
    expect(MAGIC_DOT_PRESETS.hero.spacing).toBe(22);
    expect(MAGIC_DOT_PRESETS.section.spacing).toBe(22);
    expect(MAGIC_DOT_PRESETS.compact.spacing).toBe(22);
    expect(MAGIC_DOT_PRESETS.hero.dotSize).toBe(1.2);
    expect(MAGIC_DOT_PRESETS.section.dotSize).toBe(1.2);
    expect(MAGIC_DOT_PRESETS.compact.dotSize).toBe(1.2);
  });
});

describe('magic-dot-core — Color, Pointer & Single-Pass Canvas Renderer', () => {
  it('1. parseColorToRgb parses hex, rgb, hsl, and falls back safely', () => {
    expect(parseColorToRgb('#35977D')).toEqual({ r: 53, g: 151, b: 125 });
    expect(parseColorToRgb('#0f8')).toEqual({ r: 0, g: 255, b: 136 });
    expect(parseColorToRgb('rgb(29, 114, 94)')).toEqual({ r: 29, g: 114, b: 94 });
    expect(parseColorToRgb('hsl(164, 48%, 40%)')).toEqual({ r: 53, g: 151, b: 125 });
    expect(parseColorToRgb('invalid')).toEqual({ r: 53, g: 151, b: 125 });
  });

  it('2. renderDotGrid avoids bullseye double-paint and reaches exact activeOpacity', () => {
    const drawnCalls: Array<{ x: number; y: number; r: number; fillStyle: string }> = [];
    let pendingArcs: Array<{ x: number; y: number; r: number }> = [];

    const mockCtx: CanvasDrawContext = {
      fillStyle: '',
      clearRect: () => {},
      beginPath: () => {
        pendingArcs = [];
      },
      moveTo: () => {},
      arc: (x, y, r) => {
        pendingArcs.push({ x, y, r });
      },
      fill: () => {
        const style = String(mockCtx.fillStyle);
        for (const arc of pendingArcs) {
          drawnCalls.push({ ...arc, fillStyle: style });
        }
      },
    };

    renderDotGrid(mockCtx, {
      width: 44,
      height: 44,
      spacing: 22,
      dotSize: 1.2,
      activeDotSize: 2.0,
      baseOpacity: 0.2,
      activeOpacity: 0.75,
      interactionRadius: 30,
      rgbPrefix: '53, 151, 125',
      canInteract: true,
      mouse: { x: 22, y: 22, strength: 1 },
    });

    // No coordinate should be drawn twice (Pass 1 base + Pass 2 active must be disjoint).
    const coordKeys = drawnCalls.map((d) => `${d.x},${d.y}`);
    expect(new Set(coordKeys).size).toBe(coordKeys.length);

    // Center dot at (22, 22) should have exact activeDotSize and exact activeOpacity.
    const centerDot = drawnCalls.find((d) => d.x === 22 && d.y === 22);
    expect(centerDot).toBeDefined();
    expect(centerDot?.r).toBeCloseTo(2.0, 5);
    expect(centerDot?.fillStyle).toBe('rgba(53, 151, 125, 0.75)');
  });

  it('3. renderDotGrid draws only static base dots when canInteract is false', () => {
    const fillStyles = new Set<string>();
    const mockCtx: CanvasDrawContext = {
      fillStyle: '',
      clearRect: () => {},
      beginPath: () => {},
      moveTo: () => {},
      arc: () => {},
      fill: () => {
        fillStyles.add(String(mockCtx.fillStyle));
      },
    };

    renderDotGrid(mockCtx, {
      width: 66,
      height: 66,
      spacing: 22,
      dotSize: 1.2,
      activeDotSize: 2.0,
      baseOpacity: 0.18,
      activeOpacity: 0.7,
      interactionRadius: 40,
      rgbPrefix: '53, 151, 125',
      canInteract: false,
      mouse: { x: 33, y: 33, strength: 1 },
    });

    expect(Array.from(fillStyles)).toEqual(['rgba(53, 151, 125, 0.18)']);
  });

  it('4. snapPointerOnEntry and stepPointerState prevent streaking and residual glow', () => {
    const target = { x: 400, y: 120, active: true };
    const current = { x: 20, y: 10, strength: 0 };

    // Re-entering after full fade-out snaps directly to new entry point.
    snapPointerOnEntry(target, current);
    expect(current.x).toBe(400);
    expect(current.y).toBe(120);

    // Leaving and stepping down until idle clamps residual strength cleanly to 0.
    target.active = false;
    current.strength = 0.004;
    const shouldContinue = stepPointerState(target, current);
    expect(shouldContinue).toBe(false);
    expect(current.strength).toBe(0);
  });
});
