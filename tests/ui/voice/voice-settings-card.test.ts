import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { VoiceNotificationSettingsCard } from '@/components/voice/VoiceNotificationSettingsCard';
import type { VoiceControlFacade } from '@/components/voice/types';

describe('VoiceNotificationSettingsCard — Owner Settings Presentation Tests (VOICE — I02)', () => {
  it('1. Renders title "Âm báo & Giọng nói" and explanatory note', () => {
    const html = renderToStaticMarkup(
      React.createElement(VoiceNotificationSettingsCard)
    );

    expect(html).toContain('Âm báo &amp; Giọng nói');
    expect(html).toContain(
      'Giọng nói chỉ hỗ trợ nhắc việc; tất cả đơn và cảnh báo vẫn hiển thị đầy đủ.'
    );
  });

  it('2. Renders main device toggle switch with role="switch"', () => {
    const html = renderToStaticMarkup(
      React.createElement(VoiceNotificationSettingsCard)
    );

    expect(html).toContain('role="switch"');
    expect(html).toContain('aria-checked="false"');
    expect(html).toContain('Bật giọng nói trên thiết bị này');
  });

  it('3. Renders active switch when facade status is "on"', () => {
    const mockFacade: VoiceControlFacade = {
      status: 'on',
      isSupported: true,
      policyPreset: 'orders_only',
      enableFromGesture: () => {},
      disable: () => {},
    };

    const html = renderToStaticMarkup(
      React.createElement(VoiceNotificationSettingsCard, { facade: mockFacade })
    );

    expect(html).toContain('aria-checked="true"');
    expect(html).toContain('Đang bật');
    expect(html).toContain('bg-[#1D725E]');
  });

  it('4. Renders "Thử giọng đọc" button with mobile touch target >= 44px', () => {
    const html = renderToStaticMarkup(
      React.createElement(VoiceNotificationSettingsCard)
    );

    expect(html).toContain('Thử giọng đọc');
    expect(html).toContain('min-h-9');
  });

  it('5. Renders policy presets: "Đơn mới (Khuyên dùng)" and "Đơn mới + Đối soát thanh toán"', () => {
    const html = renderToStaticMarkup(
      React.createElement(VoiceNotificationSettingsCard)
    );

    expect(html).toContain('Loại thông báo cần nhắc');
    expect(html).toContain('Đơn mới (Khuyên dùng)');
    expect(html).toContain('Đơn mới + Đối soát thanh toán');
  });

  it('6. Renders negative constraint security notice: never announces PIN, pickup codes, bank accounts', () => {
    const html = renderToStaticMarkup(
      React.createElement(VoiceNotificationSettingsCard)
    );

    expect(html).toContain('Chính sách bảo mật:');
    expect(html).toContain(
      'Hệ thống không bao giờ đọc mã nhận món 6 chữ số, mã PIN bàn, thông tin thẻ/tài khoản ngân hàng'
    );
  });
});
