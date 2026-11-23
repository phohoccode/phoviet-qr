import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MagicDotBackground } from '@/components/ui/MagicDotBackground';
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
});
