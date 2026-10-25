import { expect, it } from 'vitest';
import { paymentUiFromOrder } from '@/features/realtime/payment-snapshot';
import type { OrderDetail } from '@contracts';
it('review-held succeeded payment never becomes accepted-paid UI',()=>{
 const order={type:'takeaway',status:'accepted',ticketNo:6,paymentReviewRequired:true,payment:{kind:'takeaway',status:'paid',intentStatus:'succeeded',reconciliationRequired:true}} as OrderDetail;
 expect(paymentUiFromOrder(order)).toBe('review_required');
 expect(paymentUiFromOrder({...order,paymentReviewRequired:false,payment:{...order.payment!,kind:'takeaway',status:'paid',reconciliationRequired:false}} as OrderDetail)).toBe('paid');
 expect(paymentUiFromOrder({...order,status:'pending_payment',ticketNo:null,paymentReviewRequired:false,payment:{...order.payment!,kind:'takeaway',status:'pending',reconciliationRequired:false}} as OrderDetail)).toBe('pending_payment');
});
