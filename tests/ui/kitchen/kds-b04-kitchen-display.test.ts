import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { KitchenSnapshot } from '@/features/kitchen/schemas';
import { KitchenDisplayView } from '@/components/kitchen/KitchenDisplayView';
import { KitchenTicketCard } from '@/components/kitchen/KitchenTicketCard';
import { KitchenHeader } from '@/components/kitchen/KitchenHeader';
import { isAllergyNote, formatClaimedTime } from '@/components/kitchen/types';

describe('KDS B04: Admin Dashboard Design Language × Professional Kitchen Display Test Suite', () => {
  const storeId = '33333333-3333-4000-8000-333333333333';

  // Fixture tạo đơn hàng
  const createOrder = (
    idSuffix: number,
    ticketNo: number,
    type: 'dine_in' | 'takeaway',
    tableLabel: string | null,
    claimedAt: string | null,
    note: string | null = null,
    linesCount = 2
  ): KitchenSnapshot['orders'][number] => ({
    id: `order-b04-0000-4000-8000-${String(idSuffix).padStart(12, '0')}`,
    ticketNo,
    serviceDate: '2026-11-23',
    type,
    tableLabel,
    claimedAt,
    status: 'preparing',
    note,
    lines: Array.from({ length: linesCount }, (_, i) => ({
      id: `line-${idSuffix}-${i + 1}`,
      name: `Phở Bò Số ${i + 1}`,
      quantity: i + 1,
      variantName: i === 0 ? 'Tô Lớn' : null,
      toppings: i === 0 ? ['Trứng chần'] : [],
      note: i === 0 && note?.includes('dị ứng') ? 'Khách dị ứng đậu phộng' : null,
    })),
  });

  describe('1. Header chuyên dụng đồng bộ POS Admin Dashboard', () => {
    it('hiển thị logo Phở Việt, tiêu đề BẾP, nhãn Màn hình chế biến, số đơn đang làm và tổng phần món', () => {
      const html = renderToStaticMarkup(
        React.createElement(KitchenHeader, {
          orderCount: 5,
          totalPortions: 12,
          connectionMode: 'live',
          isStale: false,
        })
      );

      // Logo và tiêu đề BẾP
      expect(html).toContain('BẾP');
      expect(html).toContain('Phở Việt');
      expect(html).toContain('Màn hình chế biến');

      // Đang làm & Tổng phần món với Design tokens của Admin
      expect(html).toContain('data-testid="kds-order-count-badge"');
      expect(html).toContain('Đang làm:');
      expect(html).toContain('5');
      expect(html).toContain('bg-[#EBF3FB]');
      expect(html).toContain('text-[#1D528A]');

      expect(html).toContain('data-testid="kds-total-portions-badge"');
      expect(html).toContain('Tổng phần món:');
      expect(html).toContain('12');
      expect(html).toContain('bg-[#E8F4F0]');
      expect(html).toContain('text-[#1D725E]');

      // Trực tuyến và nút toàn màn hình
      expect(html).toContain('data-testid="kds-connection-live"');
      expect(html).toContain('Toàn màn hình');

      // Đảm bảo hoàn toàn thụ động (không chứa menu admin hay nút nhận/hủy đơn)
      expect(html).not.toContain('Nhận đơn');
      expect(html).not.toContain('Hủy đơn');
      expect(html).not.toContain('Hoàn thành');
    });
  });

  describe('2. Adaptive Grid: Bố cục tự thích ứng trên nền Canvas Admin (#F5F6F5)', () => {
    it('0 đơn: Empty state panel trắng tinh tế, cân giữa màn hình', () => {
      const emptySnapshot: KitchenSnapshot = { storeId, orders: [] };
      const html = renderToStaticMarkup(
        React.createElement(KitchenDisplayView, {
          overrideSnapshot: emptySnapshot,
          overrideConnection: { mode: 'live', isStale: false },
        })
      );

      expect(html).toContain('data-testid="kds-empty-state"');
      expect(html).toContain('Chưa có đơn đang chế biến');
      expect(html).toContain('bg-[#F5F6F5]');
      expect(html).toContain('bg-white');
      expect(html).toContain('border-[#E9ECEA]');
    });

    it('1 đơn: Single large ticket (Hero), hiển thị trang nhã, không dồn góc', () => {
      const order1 = createOrder(1, 7, 'dine_in', 'Bàn 01', '2026-11-23T11:00:00Z');
      const snapshot: KitchenSnapshot = { storeId, orders: [order1] };

      const html = renderToStaticMarkup(
        React.createElement(KitchenDisplayView, {
          overrideSnapshot: snapshot,
          overrideConnection: { mode: 'live', isStale: false },
        })
      );

      expect(html).toContain('data-testid="kds-tickets-grid"');
      expect(html).toContain('max-w-4xl');
      expect(html).toContain('#007');
      expect(html).toContain('Bàn 01');
    });

    it('2 đơn: Chia đều 2 cột lớn', () => {
      const order1 = createOrder(1, 1, 'dine_in', 'Bàn 01', '2026-11-23T11:00:00Z');
      const order2 = createOrder(2, 2, 'takeaway', null, '2026-11-23T11:05:00Z');
      const snapshot: KitchenSnapshot = { storeId, orders: [order1, order2] };

      const html = renderToStaticMarkup(
        React.createElement(KitchenDisplayView, {
          overrideSnapshot: snapshot,
          overrideConnection: { mode: 'live', isStale: false },
        })
      );

      expect(html).toContain('grid-cols-1 md:grid-cols-2');
      expect(html).toContain('#001');
      expect(html).toContain('#002');
      expect(html).toContain('MANG ĐI');
    });

    it('4 đơn: Grid đa cột tối ưu, bảo toàn thứ tự FIFO nghiêm ngặt', () => {
      const orders = [
        createOrder(1, 1, 'dine_in', 'Bàn 01', '2026-11-23T11:00:00Z'),
        createOrder(2, 2, 'takeaway', null, '2026-11-23T11:05:00Z'),
        createOrder(3, 3, 'dine_in', 'Bàn 05', '2026-11-23T11:10:00Z'),
        createOrder(4, 4, 'dine_in', 'Bàn 09', '2026-11-23T11:15:00Z'),
      ];
      const snapshot: KitchenSnapshot = { storeId, orders };

      const html = renderToStaticMarkup(
        React.createElement(KitchenDisplayView, {
          overrideSnapshot: snapshot,
          overrideConnection: { mode: 'live', isStale: false },
        })
      );

      expect(html).toContain('#001');
      expect(html).toContain('#002');
      expect(html).toContain('#003');
      expect(html).toContain('#004');

      const pos1 = html.indexOf('#001');
      const pos2 = html.indexOf('#002');
      const pos3 = html.indexOf('#003');
      const pos4 = html.indexOf('#004');
      expect(pos1).toBeLessThan(pos2);
      expect(pos2).toBeLessThan(pos3);
      expect(pos3).toBeLessThan(pos4);
    });

    it('8 đơn (Nhiều đơn): Lưới phân bổ đều kèm thanh thông tin FIFO', () => {
      const orders = Array.from({ length: 8 }, (_, i) =>
        createOrder(i + 1, i + 1, i % 2 === 0 ? 'dine_in' : 'takeaway', `Bàn 0${i + 1}`, '2026-11-23T11:00:00Z')
      );
      const snapshot: KitchenSnapshot = { storeId, orders };

      const html = renderToStaticMarkup(
        React.createElement(KitchenDisplayView, {
          overrideSnapshot: snapshot,
          overrideConnection: { mode: 'live', isStale: false },
        })
      );

      expect(html).toContain('Hiển thị 8 phiếu chế biến (Thứ tự tiếp nhận FIFO)');
      expect(html).toContain('#001');
      expect(html).toContain('#008');
    });
  });

  describe('3. Ticket Card: Thiết kế theo Minimal Kitchen Ticket với Emerald Brand tokens', () => {
    it('hiển thị số lượng với badge màu thương hiệu Emerald (#E8F4F0 / #1D725E)', () => {
      const order = createOrder(1, 10, 'dine_in', 'Bàn 02', '2026-11-23T11:00:00Z');
      const html = renderToStaticMarkup(React.createElement(KitchenTicketCard, { order }));

      expect(html).toContain('bg-[#E8F4F0]');
      expect(html).toContain('text-[#1D725E]');
      expect(html).toContain('border-[#C6E7DC]');
      expect(html).toContain('1×');
      expect(html).toContain('2×');
    });

    it('hiển thị ghi chú dị ứng dạng chữ tinh tế cảnh báo (#C43D35)', () => {
      const order = createOrder(
        1,
        15,
        'dine_in',
        'Bàn 02',
        '2026-11-23T11:00:00Z',
        'Khách dị ứng đậu phộng nặng'
      );

      const html = renderToStaticMarkup(React.createElement(KitchenTicketCard, { order }));

      expect(html).toContain('Ghi chú:');
      expect(html).toContain('Khách dị ứng đậu phộng nặng');
      expect(html).toContain('text-[#C43D35]');
    });

    it('hiển thị ghi chú thông thường dạng chữ tinh tế (#8A4D00)', () => {
      const order = createOrder(
        1,
        16,
        'dine_in',
        'Bàn 03',
        '2026-11-23T11:00:00Z',
        'Lấy thêm nước mắm ớt'
      );

      const html = renderToStaticMarkup(React.createElement(KitchenTicketCard, { order }));

      expect(html).toContain('Ghi chú:');
      expect(html).toContain('Lấy thêm nước mắm ớt');
      expect(html).toContain('text-[#8A4D00]');
    });

    it('loại bỏ footer thẻ chứa ngày và tổng số lượng thừa theo thiết kế Minimal Kitchen Ticket', () => {
      const order = createOrder(1, 17, 'dine_in', 'Bàn 04', '2026-11-23T11:00:00Z', null, 2);
      const html = renderToStaticMarkup(React.createElement(KitchenTicketCard, { order }));

      expect(html).not.toContain('bg-[#FAFBFB]');
      expect(html).not.toContain('Tổng: 3 phần món');
      expect(html).toContain('#017');
      expect(html).toContain('Bàn 04');
    });
  });

  describe('4. Kitchen Timer: Định dạng thời gian và 3 mức trực quan', () => {
    it('định dạng thời gian 2 chữ số (02 phút, 08 phút, 15 phút)', () => {
      const now = Date.now();
      const twoMinutesAgo = new Date(now - 2 * 60 * 1000).toISOString();
      const eightMinutesAgo = new Date(now - 8 * 60 * 1000).toISOString();
      const fifteenMinutesAgo = new Date(now - 15 * 60 * 1000).toISOString();

      const timer2 = formatClaimedTime(twoMinutesAgo);
      const timer8 = formatClaimedTime(eightMinutesAgo);
      const timer15 = formatClaimedTime(fifteenMinutesAgo);

      expect(timer2.elapsedLabel).toBe('02 phút');
      expect(timer2.tier).toBe('normal');

      expect(timer8.elapsedLabel).toBe('08 phút');
      expect(timer8.tier).toBe('normal');

      expect(timer15.elapsedLabel).toBe('15 phút');
      expect(timer15.tier).toBe('critical');
    });

    it('kiểm tra hàm nhận diện ghi chú dị ứng', () => {
      expect(isAllergyNote('Khách dị ứng tôm cua')).toBe(true);
      expect(isAllergyNote('Kiêng ớt cay')).toBe(true);
      expect(isAllergyNote('Allergy to nuts')).toBe(true);
      expect(isAllergyNote('Không ăn được hành')).toBe(true);
      expect(isAllergyNote('Nhiều bánh ít nước')).toBe(false);
      expect(isAllergyNote(null)).toBe(false);
    });
  });

  describe('5. Đảm bảo màn hình Passive Display — Tuyệt đối không có hành vi tài chính hay thao tác đơn', () => {
    it('không có bất kỳ nút nhận đơn, hoàn thành, hủy đơn hoặc thanh toán nào', () => {
      const order = createOrder(1, 10, 'dine_in', 'Bàn 01', '2026-11-23T11:00:00Z');
      const snapshot: KitchenSnapshot = { storeId, orders: [order] };

      const html = renderToStaticMarkup(
        React.createElement(KitchenDisplayView, {
          overrideSnapshot: snapshot,
          overrideConnection: { mode: 'live', isStale: false },
        })
      );

      expect(html).not.toContain('Nhận đơn');
      expect(html).not.toContain('Hoàn thành');
      expect(html).not.toContain('Hủy đơn');
      expect(html).not.toContain('Thanh toán');
      expect(html).not.toContain('Đã làm xong');
    });

    it('không hiển thị giá tiền VND hoặc dữ liệu tài chính trên phiếu bếp', () => {
      const order = createOrder(1, 10, 'dine_in', 'Bàn 01', '2026-11-23T11:00:00Z');
      const snapshot: KitchenSnapshot = { storeId, orders: [order] };

      const html = renderToStaticMarkup(
        React.createElement(KitchenDisplayView, {
          overrideSnapshot: snapshot,
          overrideConnection: { mode: 'live', isStale: false },
        })
      );

      expect(html).not.toContain('₫');
      expect(html).not.toContain('VND');
      expect(html).not.toContain('VNĐ');
      expect(html).not.toContain('Tổng tiền');
      expect(html).not.toContain('payOS');
    });
  });
});
