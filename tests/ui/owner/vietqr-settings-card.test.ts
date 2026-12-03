import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { VietQrPaymentSettingsCard } from '@/components/owner/settings/VietQrPaymentSettingsCard';

describe('VietQrPaymentSettingsCard — VietQR Integration in Owner Settings', () => {
  it('renders VietQR active integrated status badge and metadata view-only', () => {
    const html = renderToStaticMarkup(
      React.createElement(VietQrPaymentSettingsCard, {})
    );

    // Header & Trạng thái tích hợp
    expect(html).toContain('3. Cổng thanh toán VietQR (Tự động chuyển khoản)');
    expect(html).toContain('Đang hoạt động');

    // Không còn dòng chữ placeholder cũ
    expect(html).not.toContain('Thiết lập ở giai đoạn sau');
    expect(html).not.toContain('Hiện không lưu cấu hình giả lập');

    // Thông tin nhà cung cấp & chuẩn kỹ thuật
    expect(html).toContain('VietQR · PayOS Gateway');
    expect(html).toContain('Xác thực chữ ký HMAC-SHA256');
    expect(html).toContain('50+ ngân hàng Việt Nam');
  });

  it('renders Webhook endpoint address and POST Webhook Endpoint badge', () => {
    const html = renderToStaticMarkup(
      React.createElement(VietQrPaymentSettingsCard, {})
    );

    expect(html).toContain('/api/webhooks/payments/payos');
    expect(html).toContain('POST Webhook Endpoint');
    expect(html).toContain('Địa chỉ Webhook nhận thông báo chuyển khoản tự động');
    expect(html).toContain('Chép URL');
  });

  it('renders quick action button to inspect orders', () => {
    const html = renderToStaticMarkup(
      React.createElement(VietQrPaymentSettingsCard, {
        onNavigateToOrders: () => {},
      })
    );

    expect(html).toContain('Xem đơn hàng');
    expect(html).toContain('Kiểm tra kết nối');
    expect(html).toContain('Thời hạn mã VietQR: 15 phút');
  });

  it('reflects real unconfigured, disabled, and per-store configured PayOS states', () => {
    const unconfiguredHtml = renderToStaticMarkup(
      React.createElement(VietQrPaymentSettingsCard, {
        initialStatus: {
          configured: false,
          source: 'none',
          enabled: false,
          clientIdMasked: null,
          accountNumberMasked: null,
          returnOrigin: null,
          updatedAt: null,
          hasDbRecord: false,
        },
      }),
    );
    expect(unconfiguredHtml).toContain('Chưa cấu hình');
    expect(unconfiguredHtml).not.toContain('Đang hoạt động');
    expect(unconfiguredHtml).toContain('Liên hệ quản trị viên để cấu hình PayOS');

    const disabledHtml = renderToStaticMarkup(
      React.createElement(VietQrPaymentSettingsCard, {
        initialStatus: {
          configured: false,
          source: 'database',
          enabled: false,
          clientIdMasked: 'cid-****-1234',
          accountNumberMasked: '****5678',
          returnOrigin: 'https://store.example',
          updatedAt: '2026-12-03T00:00:00.000Z',
          hasDbRecord: true,
        },
      }),
    );
    expect(disabledHtml).toContain('Đang tạm tắt');
    expect(disabledHtml).toContain('****5678');

    const activeHtml = renderToStaticMarkup(
      React.createElement(VietQrPaymentSettingsCard, {
        initialStatus: {
          configured: true,
          source: 'database',
          enabled: true,
          clientIdMasked: 'cid-****-9999',
          accountNumberMasked: '****8888',
          returnOrigin: 'https://store.example',
          updatedAt: '2026-12-03T00:00:00.000Z',
          hasDbRecord: true,
        },
      }),
    );
    expect(activeHtml).toContain('Đang hoạt động');
    expect(activeHtml).toContain('****8888');
    expect(activeHtml).toContain('Cấu hình riêng của quán');
  });
});
