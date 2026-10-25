import type { OrderDetail } from '@contracts';
import { isPaymentReviewRequired } from '@/lib/validations/orders';
import type { PaymentUiStatus } from '@/components/customer/payment/types';

/** A succeeded intent may still be review-held; never prioritize 'paid'. */
export function paymentUiFromOrder(order: OrderDetail): PaymentUiStatus {
  if (isPaymentReviewRequired(order) || order.status === 'payment_exception') return 'review_required';
  const payment = order.payment;
  if (payment?.kind === 'takeaway') {
    if (payment.status === 'paid' && ['accepted','preparing','ready','completed'].includes(order.status) && order.ticketNo != null) return 'paid';
    if (payment.status === 'expired') return 'expired';
    if (payment.status === 'failed') return 'failed';
  }
  return 'pending_payment';
}
