import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { TableOrderingModeCard } from '../../../src/components/owner/settings/TableOrderingModeCard';

describe('TableOrderingModeCard — Owner QR Ordering Mode Settings', () => {
  it('renders default PIN mode with 3 mode options and explanations', () => {
    const html = renderToStaticMarkup(
      React.createElement(TableOrderingModeCard, {
        initialMode: 'PIN_REQUIRED',
      })
    );

    // Title
    expect(html).toContain('Quy trình đặt món tại bàn');
    // Mode 1: PIN
    expect(html).toContain('Yêu cầu mã PIN 6 số');
    expect(html).toContain('An toàn cao');
    // Mode 2: Quick
    expect(html).toContain('Quét QR và đặt món nhanh');
    expect(html).toContain('không cần nhập PIN');
    // Warning banner below QR Quick
    expect(html).toContain('Mã QR tại bàn là mã cố định');
    expect(html).toContain('Người có ảnh QR có thể thử đặt món từ xa');
    // Policy timing explanation
    expect(html).toContain('chỉ áp dụng cho');
    expect(html).toContain('các phiên bàn mới');
  });

  it('renders QR_QUICK as currently active mode when persisted', () => {
    const html = renderToStaticMarkup(
      React.createElement(TableOrderingModeCard, {
        initialMode: 'QR_QUICK',
      })
    );

    expect(html).toContain('Quét QR và đặt món nhanh');
    expect(html).toContain('0 PIN · Đặt nhanh');
  });

  it('renders disabled state when store is not accepting dine-in orders', () => {
    const html = renderToStaticMarkup(
      React.createElement(TableOrderingModeCard, {
        isDineInAccepting: false,
      })
    );

    expect(html).toContain('Kênh tại bàn đang tạm dừng nhận đơn');
  });

  it('renders secondary GPS-assisted mode option with advisory explanation', () => {
    const html = renderToStaticMarkup(
      React.createElement(TableOrderingModeCard, {
        initialMode: 'QR_QUICK_WITH_LOCATION',
        locationPolicy: {
          latitude: 10.7769,
          longitude: 106.7009,
          radiusMeters: 100,
          maxAccuracyMeters: 50,
        },
      })
    );

    expect(html).toContain('Quét QR nhanh kèm vị trí GPS');
    expect(html).toContain('GPS-assisted');
  });
});
