import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { DailyRevenuePaymentMethods } from '@/components/owner/reports/DailyRevenuePaymentMethods';

it('labels authoritative CASH and PAYOS amounts separately in the existing report', () => {
  const html = renderToStaticMarkup(React.createElement(DailyRevenuePaymentMethods, { paymentMethods: [
    { method: 'CASH', netCollected: 85000, paidOrderCount: 1 },
    { method: 'PAYOS', netCollected: 120000, paidOrderCount: 2 },
  ] }));
  expect(html).toContain('Tiền mặt');
  expect(html).toContain('Chuyển khoản (payOS)');
  expect(html).toContain('85.000');
  expect(html).toContain('120.000');
  expect(html).toContain('1 giao dịch');
  expect(html).toContain('2 giao dịch');
});
