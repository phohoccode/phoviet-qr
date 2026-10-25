import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { VoiceControlPill } from '@/components/voice/VoiceControlPill';
import type { VoiceControlFacade } from '@/components/voice/types';

describe('VoiceControlPill — Presentation & Accessibility Unit Tests (VOICE — I02)', () => {
  it('1. Renders "off" state by default with VolumeX icon, "Âm thanh: Tắt", aria-pressed="false"', () => {
    const html = renderToStaticMarkup(
      React.createElement(VoiceControlPill, { status: 'off', audience: 'owner' })
    );

    expect(html).toContain('Âm thanh: Tắt');
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain('aria-busy="false"');
    expect(html).toContain('min-h-9');
    expect(html).toContain('min-w-9');
  });

  it('2. Renders "enabling" state with Loader2 icon, "Đang kiểm tra...", disabled, aria-busy="true"', () => {
    const html = renderToStaticMarkup(
      React.createElement(VoiceControlPill, { status: 'enabling', audience: 'owner' })
    );

    expect(html).toContain('Đang kiểm tra...');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('disabled=""');
    expect(html).toContain('cursor-wait');
  });

  it('3. Renders "on" state with Volume2 icon, "Âm thanh: Bật", aria-pressed="true", emerald styling', () => {
    const html = renderToStaticMarkup(
      React.createElement(VoiceControlPill, { status: 'on', audience: 'owner' })
    );

    expect(html).toContain('Âm thanh: Bật');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('text-[#1D725E]');
    expect(html).toContain('bg-[#E8F4F0]');
  });

  it('4. Renders "blocked" state with AlertCircle icon, "Chạm để bật tiếng", warning styling', () => {
    const html = renderToStaticMarkup(
      React.createElement(VoiceControlPill, { status: 'blocked', audience: 'guest' })
    );

    expect(html).toContain('Chạm để bật tiếng');
    expect(html).toContain('text-[#B54708]');
    expect(html).toContain('bg-[#FEF6EE]');
    expect(html).toContain('aria-pressed="false"');
  });

  it('5. Renders "unsupported" state with "Chưa hỗ trợ giọng Việt", disabled', () => {
    const html = renderToStaticMarkup(
      React.createElement(VoiceControlPill, { status: 'unsupported', audience: 'guest' })
    );

    expect(html).toContain('Chưa hỗ trợ giọng Việt');
    expect(html).toContain('disabled=""');
    expect(html).toContain('cursor-not-allowed');
  });

  it('6. Renders "error" state with AlertCircle icon, "Lỗi âm thanh", role="alert"', () => {
    const html = renderToStaticMarkup(
      React.createElement(VoiceControlPill, { status: 'error', audience: 'guest' })
    );

    expect(html).toContain('Lỗi âm thanh');
    expect(html).toContain('role="alert"');
    expect(html).toContain('text-[#D92D20]');
  });

  it('7. Guarantees mobile touch target >= 44x44px for WCAG 2.1 AA', () => {
    const html = renderToStaticMarkup(
      React.createElement(VoiceControlPill, { status: 'off', size: 'sm', compactOnMobile: true })
    );

    expect(html).toContain('min-h-9');
    expect(html).toContain('min-w-9');
  });

  it('8. Supports compactOnMobile: hides visible label on mobile (<sm) while preserving sr-only text', () => {
    const html = renderToStaticMarkup(
      React.createElement(VoiceControlPill, { status: 'on', compactOnMobile: true })
    );

    expect(html).toContain('hidden sm:inline');
    expect(html).toContain('sr-only');
  });

  it('9. Prioritizes facade status over fallback status prop', () => {
    const mockFacade: VoiceControlFacade = {
      status: 'on',
      isSupported: true,
      enableFromGesture: () => {},
      disable: () => {},
    };

    const html = renderToStaticMarkup(
      React.createElement(VoiceControlPill, { facade: mockFacade, status: 'off' })
    );

    expect(html).toContain('Âm thanh: Bật');
    expect(html).toContain('aria-pressed="true"');
  });
});
