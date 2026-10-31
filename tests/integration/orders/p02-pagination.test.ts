import { beforeAll, afterAll, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { fixture, sql } from '../../../scripts/lib/owner-orders-p02-fixtures.mjs';
import { getOwnerOrders, syncOwnerOrders } from '@/server/orders/owner-service';
import { OrdersWindow } from '@/features/owner/orders-window';
import type { OwnerOrdersQuery } from '@contracts';

let f: Awaited<ReturnType<typeof fixture>>;
beforeAll(async()=>{
  f=await fixture(501);
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL',f.status.API_URL);vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',f.status.ANON_KEY);vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY',f.status.SERVICE_ROLE_KEY);
});
afterAll(async()=>{await f?.cleanup();vi.unstubAllEnvs();});
const owner=()=>({storeId:f.store,authUserId:f.actor});
const list=(query:OwnerOrdersQuery)=>getOwnerOrders(owner(),query);
function resetRate(){sql(`delete from public.security_rate_buckets where key_hash=encode(extensions.digest('owner:${f.actor}:read','sha256'),'hex');`);}

it('exact total and terminal cursor at 0,1,49,50,51,150,501 matching rows across all three views',async()=>{
  for(const n of [0,1,49,50,51,150,501]) {
    const sample=await fixture(n);
    try {
      for(const view of ['queue','history','exceptions'] as const) {
        const ids:string[]=[];let cursor:string|undefined;
        do {
          const page=await getOwnerOrders({storeId:sample.store,authUserId:sample.actor},{view,cursor});
          expect(page.total).toBe(n);expect(page.orders.length).toBeLessThanOrEqual(50);expect(page.countAsOf).toBe(page.updatedAt);
          expect(Object.keys(page.rowRevisions).sort()).toEqual(page.orders.map(o=>o.id).sort());
          ids.push(...page.orders.map(o=>o.id));cursor=page.nextCursor??undefined;
          expect(Boolean(cursor)).toBe(ids.length<n);
        }while(cursor);
        expect(ids).toHaveLength(n);expect(new Set(ids).size).toBe(n);
      }
    } finally {await sample.cleanup();}
  }
},90000);

it('all existing type/status chips use identical exact count predicates, including impossible dine-in exceptions',async()=>{
  resetRate();
  const statuses={queue:['accepted','preparing','ready'],history:['completed','cancelled'],exceptions:['pending_payment','payment_exception','accepted','preparing','ready','completed']} as const;
  for(const view of ['queue','history','exceptions'] as const)for(const type of [undefined,'dine_in','takeaway'] as const)for(const status of [undefined,...statuses[view]]) {
    const page=await list({view,type,status});
    const expected=Number(sql(`select count(*) from public.orders where store_id='${f.store}' and note like 'P02 ${view} %' ${type?`and type='${type}'`:''} ${status?`and status='${status}'`:''}`));
    expect(page.total).toBe(expected);expect(page.orders).toHaveLength(Math.min(50,expected));
  }
  const page=await list({view:'history'});
  const expected=JSON.parse(sql(`select json_agg(id order by created_at desc,id desc) from(select id,created_at from public.orders where store_id='${f.store}' and status in('completed','cancelled') order by created_at desc,id desc limit 50) q`));
  expect(page.orders.map(o=>o.id)).toEqual(expected);
});

it('authenticated, expiring cursor rejects malformed/tampered/legacy/cross-filter/cross-store/purpose tokens',async()=>{
  resetRate();const page=await list({view:'queue'});
  for(const cursor of ['bad','e30',page.endCursor!,page.nextCursor!.slice(0,-3)+'aaa'])await expect(list({cursor})).rejects.toMatchObject({code:'VALIDATION_ERROR'});
  for(const query of [{view:'history' as const},{status:'ready' as const},{type:'takeaway' as const}])await expect(list({...query,cursor:page.nextCursor!})).rejects.toMatchObject({code:'VALIDATION_ERROR'});
  await expect(getOwnerOrders({storeId:randomUUID(),authUserId:f.actor},{cursor:page.nextCursor!})).rejects.toMatchObject({code:'VALIDATION_ERROR'});
  const now=Date.now();vi.spyOn(Date,'now').mockReturnValue(now+3_600_001);
  await expect(list({cursor:page.nextCursor!})).rejects.toMatchObject({code:'VALIDATION_ERROR'});vi.restoreAllMocks();
  await expect(list({limit:51})).rejects.toMatchObject({code:'VALIDATION_ERROR'});
  expect(sql("select prosecdef,has_function_privilege('anon','public.p02_owner_orders_sync(jsonb)','execute'),has_function_privilege('authenticated','public.p02_owner_orders_sync(jsonb)','execute') from pg_proc where oid='public.p02_owner_orders_sync(jsonb)'::regprocedure")).toBe('f|f|f');
  await expect(getOwnerOrders({storeId:f.store,authUserId:randomUUID()})).rejects.toMatchObject({code:'FORBIDDEN'});
});

it('real API cache preserves 150+ loaded rows, detects tail transitions, drains >50 changes atomically',async()=>{
  resetRate();let returned=0;
  const cache=new OrdersWindow({list:async q=>list(q),sync:async q=>{const d=await syncOwnerOrders(owner(),q);returned+=d.orders.length;return d;}});
  await cache.refresh();await cache.loadMore();await cache.loadMore();expect(cache.getSnapshot().orders).toHaveLength(150);
  const anchor=cache.getSnapshot().orders[0].id;
  for(let i=0;i<4;i++)await cache.refresh();expect(returned).toBe(0);expect(cache.getSnapshot().orders).toHaveLength(150);expect(cache.getSnapshot().anchorId).toBe(anchor);
  const leaving=cache.getSnapshot().orders[110];
  sql(`update public.orders set status='completed' where id='${leaving.id}' and type='dine_in';`);
  // Pick a dine-in tail even if the selected index was takeaway.
  const tail=cache.getSnapshot().orders.slice(70).find(o=>o.type==='dine_in')!;
  sql(`update public.orders set status='completed' where id='${tail.id}';`);
  await cache.refresh();expect(cache.getSnapshot().orders.some(o=>o.id===tail.id)).toBe(false);expect(cache.getSnapshot().total).toBeLessThan(501);
  const changed=cache.getSnapshot().orders.slice(20,90).filter(o=>o.type==='dine_in');
  sql(`update public.orders set status='ready' where id in('${changed.map(o=>o.id).join("','")}');`);
  await cache.refresh();for(const o of changed)expect(cache.getSnapshot().orders.find(x=>x.id===o.id)?.status).toBe('ready');
  const allKnown=cache.getSnapshot().orders.map(o=>o.id);
  sql(`update public.orders set status='preparing' where id in('${allKnown.join("','")}');`);
  await cache.refresh();expect(cache.getSnapshot().orders.every(o=>o.status==='preparing')).toBe(true);expect(cache.getSnapshot().orders.length).toBeGreaterThan(140);expect(cache.getSnapshot().needsRevalidation).toBe(false);
  await cache.applyRefresh();expect(cache.getSnapshot().orders.length).toBeGreaterThan(140);
  expect(cache.getSnapshot().orders.length).toBeLessThanOrEqual(cache.getSnapshot().total!);
});

it('insert before history page one during load-more is reconciled without missing or duplicate rows',async()=>{
  resetRate();let insertDuringAppend=false;const inserted=randomUUID(),requestId=randomUUID();
  const cache=new OrdersWindow({list:async query=>{
    const page=await list(query);
    if(insertDuringAppend && query.cursor){
      insertDuringAppend=false;
      sql(`begin;
        insert into public.orders(id,store_id,type,table_session_id,table_id,table_label_snapshot,status,client_request_id,ticket_no,service_date,accepted_at,total_vnd,item_count,note)
        select '${inserted}',store_id,type,table_session_id,table_id,table_label_snapshot,'completed','${requestId}',
          (select max(ticket_no)+1 from public.orders where store_id='${f.store}'),service_date,clock_timestamp(),total_vnd,item_count,'P02 inserted history'
        from public.orders where store_id='${f.store}' and type='dine_in' limit 1;
        insert into public.order_items(store_id,order_id,ordinal,item_id,name_snapshot,base_unit_price_vnd,options_snapshot,unit_price_vnd,qty,line_total_vnd)
        values('${f.store}','${inserted}',1,'${f.item}','P02 soup',30000,'[]',30000,1,30000);
        insert into public.order_requests(store_id,client_request_id,browser_context_hash,guest_access_id,order_id,request_fingerprint,result_json)
        values('${f.store}','${requestId}','${f.browser}','${f.grant}','${inserted}','${f.browser}','{}');
        set constraints all immediate;commit;`);
    }
    return page;
  },sync:query=>syncOwnerOrders(owner(),query)});
  cache.reset({view:'history'});await cache.refresh();await cache.loadMore();await cache.loadMore();
  const before=cache.getSnapshot(),anchor=before.orders[0].id;
  expect(before.orders).toHaveLength(150);insertDuringAppend=true;
  await cache.loadMore();const after=cache.getSnapshot();
  expect(after.orders).toHaveLength(201);expect(after.total).toBe(before.total!+1);
  expect(after.orders[0].id).toBe(inserted);expect(after.anchorId).toBe(anchor);
  expect(new Set(after.orders.map(o=>o.id)).size).toBe(201);
  for(const row of before.orders)expect(after.orders.some(o=>o.id===row.id)).toBe(true);
});

it('sync continuation rejects changed window revision; no partial rows are committed',async()=>{
  resetRate();const page=await list({view:'history'});
  // Empty known manifest makes the inclusive history prefix a full delta.
  const second=await list({view:'history',cursor:page.nextCursor!});
  const first=await syncOwnerOrders(owner(),{view:'history',endCursor:second.endCursor!,known:[]});
  expect(first.orders).toHaveLength(50);expect(first.continuation).not.toBeNull();
  const target=second.orders.find(o=>o.type==='dine_in'&&o.status==='completed')!;
  sql(`update public.orders set status='cancelled' where id='${target.id}';`);
  const next=await syncOwnerOrders(owner(),{view:'history',endCursor:second.endCursor!,known:[],continuation:first.continuation!});
  expect(next.needsRevalidation).toBe(true);expect(next.continuation).toBeNull();
});
