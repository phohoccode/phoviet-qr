import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  getVietnamBusinessDate,
  getVietnamYesterdayDate,
  isFutureDate,
  formatVnd,
  formatVietnamDateDisplay,
  formatVietnamTimeDisplay,
} from '../../../src/components/owner/reports/date-utils';
import { generateDailyRevenueCsv } from '../../../src/components/owner/reports/csv-export';
import { DailyRevenueSummaryCards } from '../../../src/components/owner/reports/DailyRevenueSummaryCards';
import { DailyRevenueReconciliationBanner } from '../../../src/components/owner/reports/DailyRevenueReconciliationBanner';
import { DailyRevenueCategoryTable } from '../../../src/components/owner/reports/DailyRevenueCategoryTable';
import { DailyRevenueChannelComparison } from '../../../src/components/owner/reports/DailyRevenueChannelComparison';
import { DailyRevenuePaymentMethods } from '../../../src/components/owner/reports/DailyRevenuePaymentMethods';
import { DailyRevenueSkeleton } from '../../../src/components/owner/reports/DailyRevenueSkeleton';
import { DailyRevenueReportView } from '../../../src/components/owner/reports/DailyRevenueReportView';
import type { DailyRevenueReportView as DailyRevenueReportContract } from '@contracts';

describe('Daily Revenue — Date Utils (Asia/Ho_Chi_Minh)', () => {
  it('returns valid YYYY-MM-DD date string for Vietnam business date', () => {
    const vnDate = getVietnamBusinessDate();
    expect(vnDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('calculates yesterday in Vietnam timezone correctly', () => {
    const today = getVietnamBusinessDate();
    const yesterday = getVietnamYesterdayDate();
    expect(yesterday).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(yesterday).not.toBe(today);
  });

  it('accurately identifies future dates relative to Vietnam today', () => {
    const today = getVietnamBusinessDate();
    const yesterday = getVietnamYesterdayDate();
    expect(isFutureDate(today)).toBe(false);
    expect(isFutureDate(yesterday)).toBe(false);
    expect(isFutureDate('2099-01-01')).toBe(true);
  });

  it('formats VND currency with proper dot thousand separators and currency symbol', () => {
    expect(formatVnd(0)).toBe('0 ₫');
    expect(formatVnd(1250000)).toBe('1.250.000 ₫');
    expect(formatVnd(45000)).toBe('45.000 ₫');
    expect(formatVnd(-15000)).toBe('-15.000 ₫');
  });

  it('formats Vietnam date and time displays', () => {
    expect(formatVietnamDateDisplay('2026-10-26')).toBe('26/10/2026');
    const timeDisplay = formatVietnamTimeDisplay('2026-10-26T14:30:00Z');
    expect(timeDisplay).toBe('21:30:00');
  });
});

describe('Daily Revenue — CSV Export (Security & BOM)', () => {
  const sampleReport: DailyRevenueReportContract = {
    businessDate: '2026-10-26',
    timezone: 'Asia/Ho_Chi_Minh',
    currency: 'VND',
    generatedAt: '2026-10-26T21:00:00+07:00',
    totals: {
      netCollected: 1250000,
      grossItemSales: 1300000,
      paidOrderCount: 15,
      quantitySold: 28,
    },
    categories: [
      {
        categoryId: 'cat-pho',
        categoryName: 'Phở Truyền Thống',
        quantity: 18,
        grossItemSales: 990000,
        attributedNet: 950000,
      },
      {
        categoryId: null,
        categoryName: null,
        quantity: 2,
        grossItemSales: 60000,
        attributedNet: 60000,
      },
    ],
    channels: [
      {
        channel: 'DINE_IN',
        channelName: 'Tại bàn',
        paidOrderCount: 10,
        quantitySold: 20,
        grossItemSales: 950000,
        netCollected: 900000,
      },
      {
        channel: 'TAKEAWAY',
        channelName: 'Mang đi',
        paidOrderCount: 5,
        quantitySold: 8,
        grossItemSales: 350000,
        netCollected: 350000,
      },
    ],
    paymentMethods: [
      {
        paymentMethod: 'CASH',
        methodName: 'Tiền mặt',
        paidOrderCount: 8,
        netCollected: 650000,
      },
      {
        paymentMethod: 'BANK_TRANSFER',
        methodName: 'Chuyển khoản (payOS)',
        paidOrderCount: 7,
        netCollected: 600000,
      },
    ],
    reconciliation: {
      difference: 0,
      refundSupport: true,
      unallocatedAdjustments: 50000,
      warnings: [],
    },
  };

  it('starts with UTF-8 BOM \\uFEFF for Excel Vietnamese support', () => {
    const csv = generateDailyRevenueCsv(sampleReport);
    expect(csv.startsWith('\uFEFF')).toBe(true);
  });

  it('escapes potential formula injection attacks (=, +, -, @)', () => {
    const maliciousReport: DailyRevenueReportContract = {
      ...sampleReport,
      categories: [
        {
          categoryId: 'malicious',
          categoryName: '=cmd|"/C calc"!A0',
          quantity: 1,
          grossItemSales: 1000,
          attributedNet: 1000,
        },
        {
          categoryId: 'plus',
          categoryName: '+SUM(A1:A10)',
          quantity: 1,
          grossItemSales: 1000,
          attributedNet: 1000,
        },
      ],
    };

    const csv = generateDailyRevenueCsv(maliciousReport);
    // Malicious entries must have single quote prepended
    expect(csv).toContain('\'=cmd|""/C calc""!A0');
    expect(csv).toContain('\'+SUM(A1:A10)');
  });

  it('includes all key business sections in CSV', () => {
    const csv = generateDailyRevenueCsv(sampleReport);
    expect(csv).toContain('BÁO CÁO DOANH THU CUỐI NGÀY — PHỞ VIỆT QR');
    expect(csv).toContain('2026-10-26');
    expect(csv).toContain('Tổng thực thu (VND)');
    expect(csv).toContain('1250000');
    expect(csv).toContain('DOANH THU THEO DANH MỤC MÓN');
    expect(csv).toContain('Phở Truyền Thống');
    expect(csv).toContain('Chưa phân loại');
    expect(csv).toContain('THEO KÊNH PHỤC VỤ');
    expect(csv).toContain('Tại bàn');
    expect(csv).toContain('Mang đi');
    expect(csv).toContain('PHƯƠNG THỨC THANH TOÁN');
    expect(csv).toContain('Tiền mặt');
    expect(csv).toContain('Chuyển khoản (payOS)');
    expect(csv).toContain('THÔNG TIN ĐỐI SOÁT & KHOẢN LỆCH');
  });
});

describe('Daily Revenue — Summary Cards Component', () => {
  it('renders Net Collected prominently alongside gross sales, paid orders, and items sold', () => {
    const html = renderToStaticMarkup(
      React.createElement(DailyRevenueSummaryCards, {
        totals: {
          netCollected: 1250000,
          grossItemSales: 1300000,
          paidOrderCount: 15,
          quantitySold: 28,
        },
      })
    );

    expect(html).toContain('Tổng thực thu');
    expect(html).toContain('1.250.000 ₫');
    expect(html).toContain('Doanh số món');
    expect(html).toContain('1.300.000 ₫');
    expect(html).toContain('Đơn đã thanh toán');
    expect(html).toContain('15');
    expect(html).toContain('Số món đã bán');
    expect(html).toContain('28');
    expect(html).toContain('Tiền thực tế đã thanh toán thành công');
  });
});

describe('Daily Revenue — Reconciliation Banner Component', () => {
  it('renders warning banner when discrepancy difference exists', () => {
    const html = renderToStaticMarkup(
      React.createElement(DailyRevenueReconciliationBanner, {
        reconciliation: {
          difference: 50000,
          refundSupport: true,
          unallocatedAdjustments: 0,
          warnings: ['Có 1 đơn chưa xác thực hoàn tất'],
        },
        netCollected: 1250000,
      })
    );

    expect(html).toContain('Chênh lệch thực thu vs tổng món:');
    expect(html).toContain('50.000 ₫');
    expect(html).toContain('Có 1 đơn chưa xác thực hoàn tất');
  });

  it('renders notice when unallocated adjustments (discounts/surcharges) exist', () => {
    const html = renderToStaticMarkup(
      React.createElement(DailyRevenueReconciliationBanner, {
        reconciliation: {
          difference: 0,
          refundSupport: true,
          unallocatedAdjustments: 45000,
          warnings: [],
        },
        netCollected: 1250000,
      })
    );

    expect(html).toContain('Khoản điều chỉnh chưa phân bổ:');
    expect(html).toContain('45.000 ₫');
  });

  it('renders warning when refundSupport is false', () => {
    const html = renderToStaticMarkup(
      React.createElement(DailyRevenueReconciliationBanner, {
        reconciliation: {
          difference: 0,
          refundSupport: false,
          unallocatedAdjustments: 0,
          warnings: [],
        },
        netCollected: 1000000,
      })
    );

    expect(html).toContain('Hệ thống thanh toán chưa tích hợp hoàn tiền tự động');
  });

  it('returns empty when reconciliation is clean and no adjustments', () => {
    const html = renderToStaticMarkup(
      React.createElement(DailyRevenueReconciliationBanner, {
        reconciliation: {
          difference: 0,
          refundSupport: true,
          unallocatedAdjustments: 0,
          warnings: [],
        },
        netCollected: 1000000,
      })
    );

    expect(html).toBe('');
  });
});

describe('Daily Revenue — Category Table Component', () => {
  const sampleCategories = [
    {
      categoryId: 'cat-pho',
      categoryName: 'Phở & Bún',
      quantity: 20,
      grossItemSales: 1200000,
      attributedNet: 1150000,
    },
    {
      categoryId: null,
      categoryName: null,
      quantity: 3,
      grossItemSales: 60000,
      attributedNet: 60000,
    },
  ];

  it('renders category rows and falls back to "Chưa phân loại" for null category', () => {
    const html = renderToStaticMarkup(
      React.createElement(DailyRevenueCategoryTable, {
        categories: sampleCategories,
      })
    );

    expect(html).toContain('Phở &amp; Bún');
    expect(html).toContain('Chưa phân loại');
    expect(html).toContain('1.150.000 ₫');
    expect(html).toContain('60.000 ₫');
  });

  it('displays accurate denominator footnote for percentage share', () => {
    const html = renderToStaticMarkup(
      React.createElement(DailyRevenueCategoryTable, {
        categories: sampleCategories,
        netCollected: 1250000,
        unallocatedAdjustments: 40000,
      })
    );

    expect(html).toContain('Tỷ trọng (%) được tính trên tổng thực thu đã phân bổ cho các danh mục');
    expect(html).toContain('1.210.000 ₫');
    expect(html).toContain('chênh lệch');
  });

  it('renders friendly empty state when category list is empty', () => {
    const html = renderToStaticMarkup(
      React.createElement(DailyRevenueCategoryTable, {
        categories: [],
      })
    );

    expect(html).toContain('Chưa có món ăn nào được thanh toán trong kỳ báo cáo này.');
  });
});

describe('Daily Revenue — Channels & Payment Methods', () => {
  it('renders Dine-in vs Takeaway comparison', () => {
    const html = renderToStaticMarkup(
      React.createElement(DailyRevenueChannelComparison, {
        channels: [
          {
            channel: 'DINE_IN',
            channelName: 'Tại bàn',
            paidOrderCount: 12,
            quantitySold: 25,
            grossItemSales: 1100000,
            netCollected: 1050000,
          },
          {
            channel: 'TAKEAWAY',
            channelName: 'Mang đi',
            paidOrderCount: 4,
            quantitySold: 6,
            grossItemSales: 250000,
            netCollected: 250000,
          },
        ],
      })
    );

    expect(html).toContain('Kênh bán hàng (Tại bàn vs Mang đi)');
    expect(html).toContain('Tại bàn');
    expect(html).toContain('1.050.000 ₫');
    expect(html).toContain('Mang đi');
    expect(html).toContain('250.000 ₫');
  });

  it('renders Payment Methods breakdown when data is present', () => {
    const html = renderToStaticMarkup(
      React.createElement(DailyRevenuePaymentMethods, {
        paymentMethods: [
          {
            paymentMethod: 'CASH',
            methodName: 'Tiền mặt',
            paidOrderCount: 8,
            netCollected: 650000,
          },
          {
            paymentMethod: 'BANK_TRANSFER',
            methodName: 'Chuyển khoản (payOS)',
            paidOrderCount: 7,
            netCollected: 600000,
          },
        ],
      })
    );

    expect(html).toContain('Phương thức thanh toán');
    expect(html).toContain('Tiền mặt');
    expect(html).toContain('650.000 ₫');
    expect(html).toContain('Chuyển khoản (payOS)');
    expect(html).toContain('600.000 ₫');
  });
});

describe('Daily Revenue — Skeleton Component', () => {
  it('renders loading skeleton matching report layout without layout shift', () => {
    const html = renderToStaticMarkup(React.createElement(DailyRevenueSkeleton));
    expect(html).toContain('animate-pulse');
    expect(html).toContain('bg-[#E9ECEA]');
  });
});

describe('Daily Revenue — Report View Initial & Future Date States', () => {
  it('renders future date notice when future date is specified', () => {
    const html = renderToStaticMarkup(
      React.createElement(DailyRevenueReportView, {
        initialDate: '2099-01-01',
      })
    );

    expect(html).toContain('ở tương lai');
    expect(html).toContain('Hệ thống chỉ thống kê doanh thu cho các ngày kinh doanh đã diễn ra');
    expect(html).toContain('Xem hôm nay');
  });

  it('renders header with Vietnam date and channel filter', () => {
    const html = renderToStaticMarkup(
      React.createElement(DailyRevenueReportView, {
        initialDate: '2026-10-26',
      })
    );

    expect(html).toContain('Báo cáo doanh thu cuối ngày');
    expect(html).toContain('Hôm nay');
    expect(html).toContain('Hôm qua');
    expect(html).toContain('Tất cả');
    expect(html).toContain('Tại bàn');
    expect(html).toContain('Mang đi');
    expect(html).toContain('Làm mới');
    expect(html).toContain('Xuất CSV');
  });
});
