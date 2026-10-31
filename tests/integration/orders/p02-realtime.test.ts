import { expect, it } from 'vitest';
import { createClient, type RealtimeChannel } from '@supabase/supabase-js';
import { fixture, sql } from '../../../scripts/lib/owner-orders-p02-fixtures.mjs';
import { getOwnerOrders, syncOwnerOrders, markOwnerOrderReady } from '@/server/orders/owner-service';
import { OrdersWindow } from '@/features/owner/orders-window';
import { SnapshotController, type HintTransport, type TransportState } from '@/features/realtime/controller';
import { parseRealtimeHint, type RealtimeHint } from '@/features/realtime/types';
import { randomUUID } from 'node:crypto';
import { vi } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
const wait=async(check:()=>boolean,label:string)=>{const end=Date.now()+20000;while(!check()){if(Date.now()>end)throw Error(label);await new Promise(r=>setTimeout(r,25));}};

it('real private Broadcast burst, duplicate/out-of-order hints, reconnect and visibility sync preserve 150 loaded rows',async()=>{
  const f=await fixture(501), owner={storeId:f.store,authUserId:f.actor};
  const enabled=sql('select owner_enabled from public.realtime_delivery_config where singleton');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL',f.status.API_URL);vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',f.status.ANON_KEY);vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY',f.status.SERVICE_ROLE_KEY);
  const ws=createClient(f.status.API_URL,f.status.ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false},accessToken:async()=>f.accessToken});
  let channel:RealtimeChannel|undefined, mode='',reads=0,rowsTransferred=0;
  let hintCallback:(h:RealtimeHint)=>void=()=>{},stateCallback:(s:TransportState)=>void=()=>{};
  const received:RealtimeHint[]=[];
  const join=()=>{
    channel=ws.channel('owner:'+f.store,{config:{private:true}}).on('broadcast',{event:'invalidation'},event=>{
      const h=parseRealtimeHint(event.payload);if(h){received.push(h);hintCallback(h);}
    });
    channel.subscribe(s=>{if(s==='SUBSCRIBED')stateCallback('live');else if(['CLOSED','CHANNEL_ERROR','TIMED_OUT'].includes(s))stateCallback('reconnecting');});
  };
  const transport:HintTransport={subscribe(onHint,onState){hintCallback=onHint;stateCallback=onState;join();return()=>{if(channel)void ws.removeChannel(channel);};}};
  const cache=new OrdersWindow({list:(q)=>getOwnerOrders(owner,q),sync:async q=>{const d=await syncOwnerOrders(owner,q);rowsTransferred+=d.orders.length;return d;}});
  const controller=new SnapshotController({fetchSnapshot:async signal=>{reads++;return cache.refresh(signal);},applySnapshot:()=>{},onState:s=>{mode=s.mode;},transport});
  try {
    sql('update public.realtime_delivery_config set owner_enabled=true where singleton');
    await ws.realtime.setAuth(f.accessToken);controller.start();await wait(()=>mode==='live'&&!cache.getSnapshot().isRefreshing,'Private join baseline');
    await cache.loadMore();await cache.loadMore();expect(cache.getSnapshot().orders).toHaveLength(150);
    const selected=cache.getSnapshot().orders.filter(o=>o.status==='preparing').slice(0,20);
    expect(selected).toHaveLength(20);const beforeReads=reads, beforeRows=rowsTransferred;
    for(const o of selected)await markOwnerOrderReady(owner,o.id,{requestId:randomUUID(),expectedVersion:o.version});
    // Existing trusted publisher, local test invocation (not invented payloads).
    sql('select public.realtime_publish_batch(500)');
    await wait(()=>selected.every(o=>cache.getSnapshot().orders.find(x=>x.id===o.id)?.status==='ready'),'Burst rows converged');
    await wait(()=>received.filter(h=>selected.some(o=>o.id===h.aggregateId)).length>=20,'20 private hints delivered');
    expect(cache.getSnapshot().orders).toHaveLength(150);expect(rowsTransferred-beforeRows).toBe(20);
    const hints=received.filter(h=>selected.some(o=>o.id===h.aggregateId));
    for(const h of [...hints].reverse()){controller.hint(h);controller.hint({...h,eventId:randomUUID(),version:Math.max(0,h.version-1)});}
    await new Promise(r=>setTimeout(r,450));expect(selected.every(o=>cache.getSnapshot().orders.find(x=>x.id===o.id)?.status==='ready')).toBe(true);
    const afterBurstReads=reads;
    await ws.removeChannel(channel!);join();await wait(()=>mode==='live'&&reads>afterBurstReads,'Private socket rejoin');
    expect(cache.getSnapshot().orders).toHaveLength(150);
    controller.environment(true,false);controller.environment(true,true);
    await wait(()=>reads>afterBurstReads+1&&!cache.getSnapshot().isRefreshing,'Visibility resume');
    expect(cache.getSnapshot().orders).toHaveLength(150);
    controller.environment(false,true);expect(mode).toBe('offline');controller.environment(true,true);
    await wait(()=>mode==='live'&&!cache.getSnapshot().isRefreshing,'Offline/online reconnect');
    await controller.retry();expect(cache.getSnapshot().orders).toHaveLength(150);
    mkdirSync('docs/reports/evidence',{recursive:true});writeFileSync('docs/reports/evidence/OWNER_ORDERS_P02_REALTIME.json',JSON.stringify({result:'PASS',environment:'local Supabase real private Broadcast + unchanged SnapshotController + P02 cache/service; OS visibility supplied as controller input',loaded:150,domainUpdates:20,privateHints:hints.length,burstReads:afterBurstReads-beforeReads,transferredSummaryRows:rowsTransferred-beforeRows,finalLoaded:cache.getSnapshot().orders.length},null,2)+'\n');
  } finally {
    controller.stop();cache.cancel();await ws.removeAllChannels();ws.realtime.disconnect();
    sql(`update public.realtime_delivery_config set owner_enabled=${enabled==='t'} where singleton`);
    await f.cleanup();vi.unstubAllEnvs();
  }
},90000);
