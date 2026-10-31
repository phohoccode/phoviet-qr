import { expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { cancelOwnerOrderInput } from '@/lib/validations/order-cancellation';
import { parseRealtimeHint } from '@/features/realtime/types';
import { selectVoiceEvent } from '@/features/voice/selector';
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
it('accepts canonical cancellation hints and never speaks a cancellation as an acceptance or ready event',()=>{
  const hint={eventId:randomUUID(),type:'order.cancelled',aggregateId:randomUUID(),aggregateType:'order',version:2,occurredAt:new Date().toISOString()};
  const parsed=parseRealtimeHint(hint);expect(parsed).not.toBeNull();
  expect(parseRealtimeHint({...hint,note:'internal'})).toBeNull();
  expect(selectVoiceEvent(parsed!,{audience:'owner',principalId:'o',storeId:'s',order:{id:hint.aggregateId,ownerStoreId:'s',channel:'dine_in',status:'cancelled',version:2,ticketNo:12}})).toBeNull();
});
