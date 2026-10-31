import { expect, it, vi } from 'vitest';
import { OrdersWindow, compareOrders } from '@/features/owner/orders-window';
import type { OrderSummary, OwnerOrdersView, OwnerOrdersSyncView } from '@contracts';
const row=(n:number):OrderSummary=>({id:`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`,storeId:'00000000-0000-4000-8000-000000000999',type:'dine_in',tableSessionId:'s',table:{id:'t',label:'Test'},ticketNo:n,serviceDate:'2026-10-31',acceptedAt:'2026-10-31T00:00:00Z',status:'accepted',statusLabel:'Chờ làm',fulfillmentStatus:'awaiting_preparation',paymentStatus:'unpaid',totalVnd:1,itemCount:1,createdAt:'2026-10-31T00:00:00Z',updatedAt:'2026-10-31T00:00:00Z',version:1});
const page=(start=1,count=50):OwnerOrdersView=>({storeId:'s',orders:Array.from({length:count},(_,i)=>row(start+i)),total:200,countAsOf:'2026-10-31T00:00:00Z',updatedAt:'2026-10-31T00:00:00Z',counts:{accepted:200,preparing:0,ready:0,paymentException:0},detail:null,nextCursor:`page-${start+count}`,endCursor:`end-${start+count-1}`,rowRevisions:Object.fromEntries(Array.from({length:count},(_,i)=>[row(start+i).id,'a'.repeat(32)]))});
const delta=(overrides:Partial<OwnerOrdersSyncView>={}):OwnerOrdersSyncView=>({...page(),orders:[],rowRevisions:{},endCursor:'end-50',removedIds:[],continuation:null,snapshotRevision:'b'.repeat(32),needsRevalidation:false,...overrides});
function deferred<T>(){let resolve!:(v:T)=>void,reject!:(e:unknown)=>void;const promise=new Promise<T>((a,b)=>{resolve=a;reject=b;});return{promise,resolve,reject};}

it('same-frame observer calls coalesce; refresh serializes behind append and never shrinks window',async()=>{
  const second=deferred<OwnerOrdersView>();let calls=0;
  const list=vi.fn(async()=>++calls===1?page():second.promise);
  const sync=vi.fn(async()=>delta({endCursor:'end-100',nextCursor:'page-101'}));
  const c=new OrdersWindow({list,sync});await c.refresh();
  const a=c.loadMore(),b=c.loadMore();expect(a).toBe(b);
  const refresh=c.refresh();second.resolve(page(51));await Promise.all([a,b,refresh]);
  expect(list).toHaveBeenCalledTimes(2);expect(c.getSnapshot().orders).toHaveLength(100);
  expect(c.getSnapshot().isLoadingMore).toBe(false);
});
it('late old-filter responses and old errors cannot contaminate a switched filter',async()=>{
  const old=deferred<OwnerOrdersView>();let n=0;
  const c=new OrdersWindow({list:async()=>++n===1?old.promise:page(200,1),sync:async()=>delta()});
  const first=c.refresh();await vi.waitFor(()=>expect(n).toBe(1));
  c.reset({view:'history',type:'takeaway'});await c.refresh();old.resolve(page());await first;
  expect(c.getSnapshot().query).toEqual({view:'history',type:'takeaway'});expect(c.getSnapshot().orders.map(o=>o.id)).toEqual([row(200).id]);
});
it('multi-part deltas commit atomically using immutable original known, including same-version derived payment changes',async()=>{
  const last=deferred<OwnerOrdersSyncView>();let calls=0;
  const paid={...row(1),paymentStatus:'paid' as const};
  const sync=vi.fn(async()=>++calls===1?delta({orders:[paid],rowRevisions:{[paid.id]:'c'.repeat(32)},continuation:'next'}):last.promise);
  const c=new OrdersWindow({list:async()=>page(),sync});await c.refresh();const pending=c.refresh();
  await vi.waitFor(()=>expect(sync).toHaveBeenCalledTimes(2));
  expect(c.getSnapshot().orders[0].paymentStatus).toBe('unpaid');
  last.resolve(delta({removedIds:[row(2).id],total:199}));await pending;
  expect(sync.mock.calls[1][0].known).toEqual(sync.mock.calls[0][0].known);
  expect(c.getSnapshot().orders[0].paymentStatus).toBe('paid');expect(c.getSnapshot().orders.some(o=>o.id===row(2).id)).toBe(false);
});
it('failed/unstable reconciliation retains rows,total,cursor atomically, stops auto-load and allows explicit recovery',async()=>{
  let stable=false;
  const c=new OrdersWindow({list:async()=>page(),sync:async()=>delta({needsRevalidation:!stable})});
  await c.refresh();const before=c.getSnapshot();await expect(c.refresh()).rejects.toThrow();
  expect(c.getSnapshot().orders).toBe(before.orders);expect(c.getSnapshot().total).toBe(before.total);expect(c.getSnapshot().nextCursor).toBe(before.nextCursor);
  expect(c.getSnapshot().needsRevalidation).toBe(true);await c.loadMore();expect(c.getSnapshot().orders).toHaveLength(50);
  stable=true;await c.applyRefresh();expect(c.getSnapshot().needsRevalidation).toBe(false);
});
it('timeouts/retry preserve old window; auth denial clears private state',async()=>{
  let fail=false;
  const c=new OrdersWindow({list:async()=>page(),sync:async()=>{if(fail)throw Error('Timeout');return delta();}});
  await c.refresh();fail=true;await expect(c.refresh()).rejects.toThrow('Timeout');expect(c.getSnapshot().orders).toHaveLength(50);
  fail=false;await c.refresh();expect(c.getSnapshot().error).toBeNull();c.deny();expect(c.getSnapshot().orders).toHaveLength(0);expect(c.getSnapshot().total).toBeNull();
});
it('deterministic creation ordering preserves PostgreSQL microsecond ties and timezone normalization',()=>{
  const a={...row(1),createdAt:'2026-10-31T07:00:00.000001+07:00'},b={...row(2),createdAt:'2026-10-31T00:00:00.000002Z'};
  expect(compareOrders(a,b,'history')).toBeGreaterThan(0);expect(compareOrders(row(1),row(2),'history')).toBeGreaterThan(0);
  expect(compareOrders({...row(50),serviceDate:'2026-10-30'},row(1),'queue')).toBeLessThan(0);
});

it('AbortSignal timeout clears loading flags, retains the snapshot and permits recovery',async()=>{
  const timeout=new AbortController();
  let block=false;
  const c=new OrdersWindow({list:async()=>page(),sync:async(_query,signal)=>{
    if(!block)return delta();
    return new Promise((_resolve,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}));
  }});
  await c.refresh();const before=c.getSnapshot();block=true;
  const spy=vi.spyOn(AbortSignal,'timeout').mockReturnValue(timeout.signal);
  try {
    const pending=c.refresh();
    await vi.waitFor(()=>expect(c.getSnapshot().isRefreshing).toBe(true));
    timeout.abort(new DOMException('Read timed out','TimeoutError'));
    await expect(pending).rejects.toThrow('Read timed out');
    expect(c.getSnapshot().isRefreshing).toBe(false);
    expect(c.getSnapshot().orders).toBe(before.orders);
    expect(c.getSnapshot().total).toBe(before.total);
    expect(c.getSnapshot().needsRevalidation).toBe(true);
  } finally {spy.mockRestore();}
  block=false;await c.applyRefresh();
  expect(c.getSnapshot().needsRevalidation).toBe(false);
  expect(c.getSnapshot().error).toBeNull();
});
