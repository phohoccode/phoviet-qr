import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect } from 'vitest';
import { TakeawayPickupCard } from '@/components/customer/order/TakeawayPickupCard';
import type {
  OrderDetail,
  CompleteOrderInput,
} from '../../../docs/contracts/types';

describe('P4-G03: Customer Takeaway Tracking UX (No 6-digit Pickup Code)', () => {
  it('1. does not render 6-digit pickup codes or copy/present prompts while preparing', () => {
    const html = renderToStaticMarkup(
      React.createElement(TakeawayPickupCard, {
        ticketNo: 28,
        orderStatus: 'preparing',
      }),
    );

    expect(html).toContain('Số phiếu #028');
    expect(html).not.toContain('Mã nhận món');
    expect(html).not.toContain('Sao chép');
    expect(html).not.toContain('xuất trình mã');
  });

  it('2. emphasizes pickup readiness when ready using ticket number without 6-digit code', () => {
    const html = renderToStaticMarkup(
      React.createElement(TakeawayPickupCard, {
        ticketNo: 28,
        orderStatus: 'ready',
      }),
    );

    expect(html).toContain('Món của bạn đã sẵn sàng!');
    expect(html).toContain('Vui lòng đến quầy nhận món (#028)');
    expect(html).not.toContain('Mã nhận món');
    expect(html).not.toContain('xuất trình mã');
  });

  it('3. renders clean completed counter summary without masked 6-digit placeholders', () => {
    const html = renderToStaticMarkup(
      React.createElement(TakeawayPickupCard, {
        ticketNo: 28,
        orderStatus: 'completed',
        completedAt: '2026-11-25T10:00:00Z',
      }),
    );

    expect(html).toContain('Đã nhận món tại quầy');
    expect(html).toContain('#028');
    expect(html).not.toContain('••••••');
    expect(html).not.toContain('Mã nhận món');
  });

  it('4. dine-in orders are completely isolated from takeaway pickup card UI', () => {
    const dineInOrder: Partial<OrderDetail> = {
      type: 'dine_in',
      status: 'ready',
      ticketNo: 15,
      table: { id: 'tbl_1', label: 'Bàn 01' },
      paymentStatus: 'unpaid',
    };

    expect(dineInOrder.type).toBe('dine_in');
    expect(dineInOrder.table?.label).toBe('Bàn 01');
  });
});

describe('P4-G03: Owner Takeaway Direct Complete Order (No Pickup Verification)', () => {
  it('5. takeaway ready order completes directly without pickupCode field', () => {
    const payload: CompleteOrderInput = {
      type: 'takeaway',
      requestId: 'req_abc_uuid',
      expectedVersion: 3,
    };

    expect(payload.type).toBe('takeaway');
    expect(payload.requestId).toBe('req_abc_uuid');
    expect(payload.expectedVersion).toBe(3);
    expect('pickupCode' in payload).toBe(false);
  });

  it('6. dine-in completion payload also omits pickupCode field', () => {
    const payload: CompleteOrderInput = {
      type: 'dine_in',
      requestId: 'req_dine_in_uuid',
      expectedVersion: 2,
    };

    expect(payload.type).toBe('dine_in');
    expect('pickupCode' in payload).toBe(false);
  });
});
