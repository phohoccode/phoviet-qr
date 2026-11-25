import type { OrderSummary, OwnerOrdersQuery, OwnerOrdersSyncInput, OwnerOrdersSyncView, OwnerOrdersView } from '@contracts';

export type OrdersFilter = Pick<OwnerOrdersQuery, 'view'|'type'|'status'>;
export interface OrdersWindowState {
  query: OrdersFilter;
  orders: OrderSummary[];
  total: number|null;
  countAsOf: string|null;
  nextCursor: string|null;
  endCursor: string|null;
  counts: OwnerOrdersView['counts'];
  detail: OwnerOrdersView['detail'];
  isLoading: boolean;
  isLoadingMore: boolean;
  isRefreshing: boolean;
  error: string|null;
  needsRevalidation: boolean;
  refreshAvailable: boolean;
  anchorId: string|null;
  newCount: number;
}
interface Api {
  list: (query: OwnerOrdersQuery, signal: AbortSignal) => Promise<OwnerOrdersView>;
  sync: (query: OwnerOrdersSyncInput, signal: AbortSignal) => Promise<OwnerOrdersSyncView>;
}
const normalizedTimestampCache = new Map<string, string>();
const MAX_TIMESTAMP_CACHE_SIZE = 4000;

function normalizeOrderTimestamp(s: string): string {
  const cached = normalizedTimestampCache.get(s);
  if (cached !== undefined) return cached;
  const m = /^(.*?)(?:\.(\d+))?(Z|[+-]\d\d:\d\d)$/.exec(s);
  const normalized = m
    ? `${new Date(m[1] + m[3]).toISOString().slice(0, 19)}.${(m[2] ?? '').padEnd(6, '0')}`
    : s;
  if (normalizedTimestampCache.size >= MAX_TIMESTAMP_CACHE_SIZE) {
    normalizedTimestampCache.clear();
  }
  normalizedTimestampCache.set(s, normalized);
  return normalized;
}

export function compareOrders(a: OrderSummary, b: OrderSummary, view = 'queue') {
  if (view === 'queue') return (a.serviceDate ?? '').localeCompare(b.serviceDate ?? '') || (a.ticketNo ?? 0)-(b.ticketNo ?? 0) || a.id.localeCompare(b.id);
  // PostgreSQL wire timestamps have consistent precision/timezone. Normalize
  // seconds and fractional part without dropping microseconds (Date loses them).
  return normalizeOrderTimestamp(b.createdAt).localeCompare(normalizeOrderTimestamp(a.createdAt)) || b.id.localeCompare(a.id);
}
const empty = (query: OrdersFilter): OrdersWindowState => ({ query, orders: [], total: null, countAsOf: null, nextCursor: null, endCursor: null,
  counts: { accepted: 0, preparing: 0, ready: 0, paymentException: 0 }, detail: null,
  isLoading: true, isLoadingMore: false, isRefreshing: false, error: null, needsRevalidation: false, refreshAvailable: false, anchorId: null, newCount: 0 });
const message = (error: unknown) => error instanceof Error ? error.message : 'Không thể cập nhật đơn hàng.';
const invalidCursor = (error: unknown) => (error as { error?: { code?: string } })?.error?.code === 'VALIDATION_ERROR';
const unauthorized = (error: unknown) => [401,403].includes((error as {status?:number})?.status ?? 0);
class WindowChanged extends Error { constructor() { super('Danh sách đang thay đổi. Vui lòng cập nhật lại.'); } }

/** One serialized read lane per filter, atomic versioned commits, no state from hints.
 * React-free so concurrency/error guarantees can be exercised with the real DB API.
 */
export class OrdersWindow {
  private state: OrdersWindowState;
  private rows = new Map<string, OrderSummary>();
  private revisions: Record<string,string> = {};
  /** Explicit page metadata; sync retains the inclusive last page boundary. */
  private pages: { endCursor: string|null; ids: string[] }[] = [];
  private listeners = new Set<() => void>();
  private generation = 0;
  private requests = new Set<AbortController>();
  private lane: Promise<unknown> = Promise.resolve();
  private refreshing: Promise<OrdersWindowState>|null = null;
  private loadingMore: Promise<void>|null = null;
  constructor(private api: Api, initial: OrderSummary[] = []) {
    this.state = { ...empty({view:'queue'}), orders: initial, isLoading: initial.length === 0 };
    this.rows = new Map(initial.map(o => [o.id,o]));
  }
  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  private update(patch: Partial<OrdersWindowState>) { this.state = { ...this.state, ...patch }; for (const f of this.listeners) f(); }
  cancel = () => { this.generation++; for (const r of this.requests) r.abort(); this.requests.clear(); this.refreshing=null; this.loadingMore=null; this.lane=Promise.resolve(); };
  reset(query: OrdersFilter) {
    this.cancel(); this.rows.clear(); this.revisions={}; this.pages=[]; this.state=empty(query); this.update({});
  }
  deny() { const query=this.state.query; this.reset(query); this.update({isLoading:false,error:'Phiên làm việc hết hạn. Vui lòng đăng nhập lại.'}); }
  private enqueue<T>(work: (signal: AbortSignal, active: () => boolean, current: () => boolean) => Promise<T>, signal?: AbortSignal): Promise<T> {
    const generation=this.generation, request=new AbortController(); this.requests.add(request);
    const combined=AbortSignal.any([request.signal, ...(signal ? [signal] : []), AbortSignal.timeout(15000)]);
    const current=()=>generation===this.generation;
    const active=()=>current() && !combined.aborted;
    const task=this.lane.catch(()=>{}).then(async()=> { if (!active()) throw new DOMException('Aborted','AbortError'); return work(combined,active,current); });
    this.lane=task; return task.finally(()=>this.requests.delete(request));
  }
  private commit(data: OwnerOrdersView, rows: Map<string,OrderSummary>, revisions: Record<string,string>, anchorId: string|null) {
    const orders=[...rows.values()].sort((a,b)=>compareOrders(a,b,this.state.query.view));
    if (orders.length>data.total) throw new WindowChanged();
    const previous=new Set(this.state.orders.map(o=>o.id));
    this.rows=rows; this.revisions=revisions;
    this.update({orders,total:data.total,countAsOf:data.countAsOf,nextCursor:data.nextCursor,endCursor:data.endCursor,counts:data.counts,detail:data.detail,
      isLoading:false,error:null,needsRevalidation:false,refreshAvailable:false,anchorId:anchorId && rows.has(anchorId)?anchorId:orders[0]?.id??null,
      newCount:orders.filter(o=>!previous.has(o.id)).length});
  }
  /** Always pass an immutable original known manifest through a delta drain. */
  private async reconcile(data: Pick<OwnerOrdersView,'endCursor'|'detail'>, signal: AbortSignal, baseRows = this.rows, baseRevisions = this.revisions, orderId = data.detail?.id): Promise<{data:OwnerOrdersSyncView; rows:Map<string,OrderSummary>; revisions:Record<string,string>}> {
    if (!data.endCursor) throw new WindowChanged();
    for (let retry=0;retry<3;retry++) {
      const rows=new Map(baseRows), revisions={...baseRevisions};
      const known=Object.entries(baseRevisions), endCursor=data.endCursor;
      let continuation: string|undefined, result: OwnerOrdersSyncView;
      for (let n=0;n<201;n++) {
        result=await this.api.sync({...this.state.query,endCursor,known,...(continuation?{continuation}:{}),...(orderId?{orderId}:{})},signal);
        if (result.needsRevalidation) break;
        for (const id of result.removedIds) { rows.delete(id); delete revisions[id]; }
        for (const order of result.orders) rows.set(order.id,order);
        Object.assign(revisions,result.rowRevisions);
        if (!result.continuation) return {data:result,rows,revisions};
        continuation=result.continuation;
      }
    }
    throw new WindowChanged();
  }
  refresh = (signal?: AbortSignal, orderId?: string, forceReload = false): Promise<OrdersWindowState> => {
    if (this.refreshing) return this.refreshing;
    const task=this.enqueue(async (request,active,current)=> {
      this.update({isRefreshing:!this.state.isLoading});
      try {
        const anchorId=this.state.orders[0]?.id??null;
        if (this.state.endCursor && !forceReload) {
          const result=await this.reconcile({endCursor:this.state.endCursor,detail:null},request,this.rows,this.revisions,orderId);
          if (active()) this.commit(result.data,result.rows,result.revisions,anchorId);
        } else {
          // Explicit recovery only: rewalk at most the old loaded boundary,
          // then reconcile before atomic swap; never silently reset to 50.
          const oldLast=forceReload?this.state.orders.at(-1):undefined;
          const rows=new Map<string,OrderSummary>(), revisions:Record<string,string>={};
          let cursor:string|undefined, page:OwnerOrdersView; const pages:typeof this.pages=[];
          do {
            page=await this.api.list({...this.state.query,limit:50,...(cursor?{cursor}:{}),...(orderId?{orderId}:{})},request);
            for (const row of page.orders) rows.set(row.id,row); Object.assign(revisions,page.rowRevisions);
            pages.push({endCursor:page.endCursor,ids:page.orders.map(o=>o.id)});
            cursor=page.nextCursor??undefined;
            if (!oldLast || !page.orders.length || compareOrders(page.orders.at(-1)!,oldLast,this.state.query.view)>=0) break;
          } while(cursor && rows.size<10000);
          if (oldLast && page!.endCursor) {
            const result=await this.reconcile(page!,request,rows,revisions);
            if(active()) { this.commit(result.data,result.rows,result.revisions,anchorId); this.pages=pages; }
          } else if(active()) { this.commit(page!,rows,revisions,anchorId); this.pages=pages; }
        }
      } catch(error) {
        if(current() && (active() || request.reason?.name==='TimeoutError')) {
          if(unauthorized(error))this.deny();
          else this.update({isLoading:false,error:message(error),needsRevalidation:true,refreshAvailable:true});
        }
        throw error;
      } finally { if(current()) this.update({isRefreshing:false}); }
      return this.state;
    },signal);
    this.refreshing=task;
    void task.finally(()=>{if(this.refreshing===task)this.refreshing=null;}).catch(()=>{});
    return task;
  };
  applyRefresh = (orderId?:string) => this.refresh(undefined,orderId,true);
  loadMore = (): Promise<void> => {
    if(this.loadingMore)return this.loadingMore;
    if(this.state.isLoading || this.state.isRefreshing || this.state.needsRevalidation || !this.state.nextCursor)return Promise.resolve();
    const task=this.enqueue(async(signal,active,current)=> {
      this.update({isLoadingMore:true});
      try {
        if(!this.state.nextCursor)return;
        const page=await this.api.list({...this.state.query,limit:50,cursor:this.state.nextCursor},signal);
        const rows=new Map(this.rows); for(const row of page.orders)rows.set(row.id,row);
        const revisions={...this.revisions,...page.rowRevisions};
        // Exact total can shrink or old rows can move filters while paging.
        // Reconcile the extended boundary before making any append visible.
        const boundary=page.endCursor??this.state.endCursor;
        const result=boundary?await this.reconcile({...page,endCursor:boundary},signal,rows,revisions):null;
        if(active()) {
          if(result)this.commit(result.data,result.rows,result.revisions,this.state.orders[0]?.id??null);
          else this.commit({...page,endCursor:this.state.endCursor},rows,revisions,this.state.orders[0]?.id??null);
          this.pages.push({endCursor:page.endCursor,ids:page.orders.map(o=>o.id)});
        }
      } catch(error) {
        if(current() && (active() || signal.reason?.name==='TimeoutError')) {
          if(unauthorized(error))this.deny();
          else this.update({error:message(error),needsRevalidation:invalidCursor(error),refreshAvailable:true});
        }
      } finally {if(current())this.update({isLoadingMore:false});}
    });
    this.loadingMore=task; void task.finally(()=>{if(this.loadingMore===task)this.loadingMore=null;}).catch(()=>{});return task;
  };
}
