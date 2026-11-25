import { z } from 'zod';
import { orderId, orderResponse, orderSummaryResponse } from './orders';
import type { CancelOwnerOrderInput } from '@contracts';

export const orderCancellationReason = z.enum(['CUSTOMER_REQUEST','ORDER_MISTAKE','OUT_OF_STOCK','UNABLE_TO_SERVE','OTHER']);
export const cancelOwnerOrderInput = z.strictObject({
  requestId: orderId, expectedVersion: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  reasonCode: orderCancellationReason,
  note: z.string().max(500).transform(s=>s.replace(/[\u0000-\u001f\u007f-\u009f]/g,'').trim()||null).nullable().optional().default(null),
  acknowledgePreparation: z.boolean(),
}).superRefine((input,ctx)=>{
  if(input.reasonCode==='OTHER' && !input.note)ctx.addIssue({code:'custom',path:['note'],message:'Vui lòng nhập lý do hủy.'});
}) satisfies z.ZodType<CancelOwnerOrderInput>;
export const cancellationRecord = z.strictObject({
  eventId: orderId, requestId: orderId, reasonCode: orderCancellationReason, note: z.string().max(500).nullable(),
  cancelledBy: orderId, cancelledAt: z.iso.datetime({offset:true}), previousStatus: z.enum(['accepted','preparing','ready']),
});
export const ownerOrderCancellationView = z.strictObject({
  canCancel: z.boolean(),
  blockedReason: z.enum(['TAKEAWAY_NOT_SUPPORTED','ORDER_ALREADY_CANCELLED','ORDER_NOT_CANCELLABLE','SESSION_NOT_ACTIVE','SESSION_CHECKOUT_PENDING','PAYMENT_REVIEW_REQUIRED']).nullable(),
  warning: z.enum(['PREPARATION_STARTED','READY_TO_SERVE']).nullable(), record: cancellationRecord.nullable(),
}).superRefine((view,ctx)=>{
  if(view.canCancel!==(view.blockedReason===null) || (!view.canCancel && view.warning!==null))ctx.addIssue({code:'custom',message:'Inconsistent cancellation eligibility'});
});
export const ownerOrderDetailResponse = orderResponse.and(z.object({cancellation:ownerOrderCancellationView.optional()}));
export const ownerOrderSummaryResponse = orderSummaryResponse.and(z.object({cancellation:ownerOrderCancellationView.optional()}));
export const cancelOwnerOrderResponse = z.strictObject({
  order: orderResponse.and(z.object({cancellation:ownerOrderCancellationView})),
  cancellation: cancellationRecord,
  revalidate: z.strictObject({tableSessionId:orderId,billVersion:z.string().regex(/^[a-f0-9]{32}$/)}),
}).superRefine((result,ctx)=>{
  if(result.order.type!=='dine_in' || result.order.status!=='cancelled' || result.order.paymentStatus!=='unpaid'
    || result.order.tableSessionId!==result.revalidate.tableSessionId
    || JSON.stringify(result.order.cancellation.record)!==JSON.stringify(result.cancellation))ctx.addIssue({code:'custom',message:'Inconsistent cancelled order result'});
});
