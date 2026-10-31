import { expect, it, vi } from 'vitest';
import { createClient, type RealtimeChannel } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fixture, sql } from '../../../scripts/lib/owner-orders-p02-fixtures.mjs';
import { cancelOwnerOrder } from '@/server/orders/cancellation';
import { getOwnerOrders, syncOwnerOrders } from '@/server/orders/owner-service';
import { OrdersWindow } from '@/features/owner/orders-window';
import { SnapshotController, type HintTransport, type TransportState } from '@/features/realtime/controller';
import { parseRealtimeHint, type RealtimeHint } from '@/features/realtime/types';
const wait=async(check:()=>boolean,label:string)=>{const end=Date.now()+20000;while(!check()){if(Date.now()>end)throw Error(label);await new Promise(r=>setTimeout(r,25));}};

it('committed cancellation reaches the private owner channel, preserves 149/150 rows, and survives publication failure/rejoin/poll recovery',async()=>{
 const f=await fixture(501),owner={storeId:f.store,authUserId:f.actor},enabled=sql('select owner_enabled from public.realtime_delivery_config where singleton');
 vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL',f.status.API_URL);vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',f.status.ANON_KEY);vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY',f.status.SERVICE_ROLE_KEY);
 const ws=createClient(f.status.API_URL,f.status.ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false},accessToken:async()=>f.accessToken});
 let channel:RealtimeChannel|undefined,mode='',reads=0,hintCallback:(h:RealtimeHint)=>void=()=>{},stateCallback:(s:TransportState)=>void=()=>{};
 const received:RealtimeHint[]=[],join=()=>{
  channel=ws.channel('owner:'+f.store,{config:{private:true}}).on('broadcast',{event:'invalidation'},event=>{const hint=parseRealtimeHint(event.payload);if(hint){received.push(hint);hintCallback(hint);}});
  channel.subscribe(state=>{if(state==='SUBSCRIBED')stateCallback('live');else if(['CLOSED','CHANNEL_ERROR','TIMED_OUT'].includes(state))stateCallback('reconnecting');});
 };
 const transport:HintTransport={subscribe(onHint,onState){hintCallback=onHint;stateCallback=onState;join();return()=>{if(channel)void ws.removeChannel(channel);};}};
 const cache=new OrdersWindow({list:q=>getOwnerOrders(owner,q),sync:q=>syncOwnerOrders(owner,q)});
 const controller=new SnapshotController({fetchSnapshot:async signal=>{reads++;return cache.refresh(signal);},applySnapshot:()=>{},onState:s=>{mode=s.mode;},transport});
 const trigger='c01_publish_failure_'+randomUUID().replaceAll('-','');
 try {
  sql('update public.realtime_delivery_config set owner_enabled=true where singleton');await ws.realtime.setAuth(f.accessToken);controller.start();
  await wait(()=>mode==='live'&&cache.getSnapshot().orders.length===50,'owner private join');
  await cache.loadMore();await cache.loadMore();expect(cache.getSnapshot().orders).toHaveLength(150);
  const target=cache.getSnapshot().orders.slice(90).find(o=>o.type==='dine_in')!;
  const result=await cancelOwnerOrder(owner,target.id,{requestId:randomUUID(),expectedVersion:target.version,reasonCode:'OTHER',note:'Private cancellation note',acknowledgePreparation:true});
  sql('select public.realtime_publish_batch(500)');
  await wait(()=>received.some(h=>h.eventId===result.cancellation.eventId),'canonical cancellation hint');
  await wait(()=>!cache.getSnapshot().orders.some(o=>o.id===target.id),'window reconciles cancellation');
  expect(cache.getSnapshot().orders).toHaveLength(149);expect(cache.getSnapshot().total).toBe(500);
  const hint=received.find(h=>h.eventId===result.cancellation.eventId)!;expect(Object.keys(hint).sort()).toEqual(['aggregateId','aggregateType','eventId','occurredAt','type','version']);
  expect(JSON.stringify(hint)).not.toContain('Private cancellation note');controller.hint(hint);controller.hint(hint);
  const second=cache.getSnapshot().orders.slice(90).find(o=>o.type==='dine_in')!;
  sql(`create function public.${trigger}() returns trigger language plpgsql as $$begin if new.topic='owner:${f.store}' then raise exception 'C01 test publication outage';end if;return new;end;$$;create trigger ${trigger} before insert on realtime.messages for each row execute function public.${trigger}();`);
  const failed=await cancelOwnerOrder(owner,second.id,{requestId:randomUUID(),expectedVersion:second.version,reasonCode:'CUSTOMER_REQUEST',acknowledgePreparation:true});
  sql('select public.realtime_publish_batch(500)');expect(sql(`select publication_error from public.outbox_events where id='${failed.cancellation.eventId}'`)).toBe('PUBLISH_FAILED');
  expect(sql(`select status from public.orders where id='${second.id}'`)).toBe('cancelled');
  await controller.retry();expect(cache.getSnapshot().orders).toHaveLength(148);expect(cache.getSnapshot().total).toBe(499);
  sql(`drop trigger ${trigger} on realtime.messages;drop function public.${trigger}();update public.outbox_events set next_attempt_at=clock_timestamp() where id='${failed.cancellation.eventId}';select public.realtime_publish_batch(500);`);
  await wait(()=>received.some(h=>h.eventId===failed.cancellation.eventId),'publication retry');
  const before=reads;await ws.removeChannel(channel!);join();await wait(()=>mode==='live'&&reads>before&&!cache.getSnapshot().isRefreshing,'rejoin reconciliation');
  controller.environment(true,false);controller.environment(true,true);await wait(()=>reads>before+1&&!cache.getSnapshot().isRefreshing,'visibility recovery');
  expect(cache.getSnapshot().orders).toHaveLength(148);expect(new Set(received.filter(h=>h.type==='order.cancelled').map(h=>h.eventId)).size).toBe(2);
  mkdirSync('docs/reports/evidence',{recursive:true});writeFileSync('docs/reports/evidence/ORDER_CANCELLATION_C01_REALTIME.json',JSON.stringify({result:'PASS',environment:'local Supabase actual private WS + production data/cache/controller code',initialLoaded:150,afterFirstCancel:149,afterSecondCancel:148,uniqueCancelledEvents:2,publicationFailure:'PUBLISH_FAILED with cancellation still committed',rejoin:true,visibilityRecovery:true,guestDelivery:'existing scoped polling; tested in C01 integration suite'},null,2)+'\n');
 }finally{
  controller.stop();cache.cancel();await ws.removeAllChannels();ws.realtime.disconnect();
  sql(`drop trigger if exists ${trigger} on realtime.messages;drop function if exists public.${trigger}();update public.realtime_delivery_config set owner_enabled=${enabled==='t'} where singleton`);
  await f.cleanup();vi.unstubAllEnvs();
 }
},90000);
