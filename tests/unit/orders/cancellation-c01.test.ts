import { expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { cancelOwnerOrderInput } from '@/lib/validations/order-cancellation';
import { parseRealtimeHint } from '@/features/realtime/types';
const input={requestId:randomUUID(),expectedVersion:1,reasonCode:'OUT_OF_STOCK',acknowledgePreparation:true};
it('normalizes cancellation notes before idempotency and requires an explanation for OTHER',()=>{
  expect(cancelOwnerOrderInput.parse({...input,note:' \u0001Hết món\u009f '})).toMatchObject({note:'Hết món'});
  expect(cancelOwnerOrderInput.parse(input)).toMatchObject({note:null});
  for(const note of [undefined,null,' \u0001 '])expect(cancelOwnerOrderInput.safeParse({...input,reasonCode:'OTHER',note}).success).toBe(false);
  expect(cancelOwnerOrderInput.safeParse({...input,reasonCode:'OTHER',note:'Khách đặt trùng'}).success).toBe(true);
});
it('rejects unsafe versions, forged authority, missing acknowledgement and overlong notes',()=>{
  for(const extra of [{expectedVersion:0},{expectedVersion:1.5},{expectedVersion:Number.MAX_SAFE_INTEGER+1},{storeId:randomUUID()},
    {ownerId:randomUUID()},{status:'cancelled'},{amountVnd:0},{reasonCode:'REFUND'},{acknowledgePreparation:undefined},{note:'a'.repeat(501)}]) {
    expect(cancelOwnerOrderInput.safeParse({...input,...extra}).success).toBe(false);
  }
});
it('accepts canonical cancellation hints and rejects internal fields',()=>{
  const hint={eventId:randomUUID(),type:'order.cancelled',aggregateId:randomUUID(),aggregateType:'order',version:2,occurredAt:new Date().toISOString()};
  expect(parseRealtimeHint(hint)).toEqual(hint);
  expect(parseRealtimeHint({...hint,note:'internal'})).toBeNull();
});
