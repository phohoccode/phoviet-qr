import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CustomerOrderModeHeader } from '../../../src/components/customer/CustomerOrderModeHeader';
import { CustomerModeBadge } from '../../../src/components/customer/CustomerModeBadge';
import { QRResolutionStateView } from '../../../src/components/customer/QRResolutionStateView';
import type { StoreView } from '../../../docs/contracts/types';

describe('TẾT QR Quick & Exclusive Table Session UI — Presentation Tests', () => {
  const store: StoreView = {
    id: '00000000-0000-0000-0000-000000000001',
    name: 'Phở Việt Nam',
    timezone: 'Asia/Ho_Chi_Minh',
    acceptingOrders: true,
  };

  describe('CustomerOrderModeHeader & CustomerModeBadge Subtitles', () => {
    it('renders "Bàn 01 · Sẵn sàng đặt món" for QR_QUICK unclaimed visitor (0 PIN happy path)', () => {
      const html = renderToStaticMarkup(
        React.createElement(CustomerOrderModeHeader, {
          store,
          mode: 'dine_in',
          tableLabel: 'Bàn 01',
          orderingAccess: 'eligible_unclaimed',
          effectiveTableEntryMode: 'QR_QUICK',
        })
      );

      expect(html).toContain('Bàn 01 · Sẵn sàng đặt món');
      expect(html).toContain('Bàn 01');
    });

    it('renders "Bạn đang gọi món tại Bàn 01" for session holder (claimed_by_me)', () => {
      const html = renderToStaticMarkup(
        React.createElement(CustomerOrderModeHeader, {
          store,
          mode: 'dine_in',
          tableLabel: 'Bàn 01',
          orderingAccess: 'claimed_by_me',
          effectiveTableEntryMode: 'QR_QUICK',
        })
      );

      expect(html).toContain('Bạn đang gọi món tại Bàn 01');
    });

    it('renders "Bàn đang được sử dụng" when table is claimed by another device', () => {
      const html = renderToStaticMarkup(
        React.createElement(CustomerOrderModeHeader, {
          store,
          mode: 'dine_in',
          tableLabel: 'Bàn 01',
          orderingAccess: 'table_in_use',
          effectiveTableEntryMode: 'QR_QUICK',
        })
      );

      expect(html).toContain('Bàn đang được sử dụng');
    });

    it('renders "Bàn đang thanh toán" when session checkout is in progress', () => {
      const html = renderToStaticMarkup(
        React.createElement(CustomerOrderModeHeader, {
          store,
          mode: 'dine_in',
          tableLabel: 'Bàn 01',
          orderingAccess: 'checkout_pending',
          effectiveTableEntryMode: 'QR_QUICK',
        })
      );

      expect(html).toContain('Bàn đang thanh toán');
    });

    it('renders "Phiên bàn đã kết thúc" when session is closed', () => {
      const html = renderToStaticMarkup(
        React.createElement(CustomerOrderModeHeader, {
          store,
          mode: 'dine_in',
          tableLabel: 'Bàn 01',
          orderingAccess: 'session_closed',
          effectiveTableEntryMode: 'QR_QUICK',
        })
      );

      expect(html).toContain('Phiên bàn đã kết thúc');
    });
  });

  describe('CustomerModeBadge Visual Tags', () => {
    it('renders lock indicator when table_in_use', () => {
      const html = renderToStaticMarkup(
        React.createElement(CustomerModeBadge, {
          mode: 'dine_in',
          tableLabel: 'Bàn 05',
          orderingAccess: 'table_in_use',
        })
      );

      expect(html).toContain('Bàn 05');
      expect(html).toContain('đang có khách sử dụng');
    });

    it('renders checkmark indicator when claimed_by_me', () => {
      const html = renderToStaticMarkup(
        React.createElement(CustomerModeBadge, {
          mode: 'dine_in',
          tableLabel: 'Bàn 05',
          orderingAccess: 'claimed_by_me',
        })
      );

      expect(html).toContain('Bàn 05');
      expect(html).toContain('Bạn đang gọi món tại Bàn 05');
    });

    it('renders takeaway badge without table context', () => {
      const html = renderToStaticMarkup(
        React.createElement(CustomerModeBadge, {
          mode: 'takeaway',
          tableLabel: null,
        })
      );

      expect(html).toContain('Mang đi');
    });
  });

  describe('QRResolutionStateView — Section 5 Mappings', () => {
    it('renders TABLE_IN_USE notice with exact Vietnamese copy', () => {
      const html = renderToStaticMarkup(
        React.createElement(QRResolutionStateView, {
          state: 'table_in_use',
        })
      );

      expect(html).toContain('Bàn đang được sử dụng');
      expect(html).toContain(
        'Bàn này đang có khách đặt món. Vui lòng liên hệ quán nếu bạn đang ngồi tại bàn.'
      );
    });

    it('renders GUEST_GRANT_EXPIRED notice', () => {
      const html = renderToStaticMarkup(
        React.createElement(QRResolutionStateView, {
          state: 'guest_grant_expired',
        })
      );

      expect(html).toContain('Phiên truy cập hết hạn');
      expect(html).toContain('Phiên truy cập hết hạn. Vui lòng xác minh hoặc nhờ quán hỗ trợ.');
    });

    it('renders QR_INVALID_OR_ROTATED notice', () => {
      const html = renderToStaticMarkup(
        React.createElement(QRResolutionStateView, {
          state: 'qr_invalid_or_rotated',
        })
      );

      expect(html).toContain('Mã QR không còn hiệu lực');
      expect(html).toContain('Mã QR này không còn hiệu lực hoặc đã được đổi mã mới. Vui lòng quét lại mã QR tại bàn.');
    });

    it('renders SESSION_CLOSED notice', () => {
      const html = renderToStaticMarkup(
        React.createElement(QRResolutionStateView, {
          state: 'session_closed',
        })
      );

      expect(html).toContain('Phiên bàn đã kết thúc');
      expect(html).toContain('Phiên bàn đã kết thúc. Vui lòng quét lại QR khi bàn được phục vụ phiên mới.');
    });

    it('renders CHECKOUT_PENDING notice', () => {
      const html = renderToStaticMarkup(
        React.createElement(QRResolutionStateView, {
          state: 'checkout_pending',
        })
      );

      expect(html).toContain('Bàn đang thanh toán');
      expect(html).toContain('Bàn đang thanh toán. Hiện không thể gọi thêm món.');
    });
  });
});
