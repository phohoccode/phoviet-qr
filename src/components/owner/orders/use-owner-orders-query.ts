import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type Dispatch, type SetStateAction } from 'react';
import type { OwnerOrdersQuery, OrderDetail } from '@contracts';
import { getOwnerOrders, syncOwnerOrders } from '@/features/owner/api-client';
import { OrdersWindow, type OrdersWindowState, type OrdersFilter } from '@/features/owner/orders-window';
import { useAuthorizedSnapshot } from '@/features/realtime/use-authorized-snapshot';
import { ownerHintTransport } from '@/features/realtime/owner-transport';
import type { ToastVariant } from '@/components/ui/Toast';
import type { QueueViewType, OrderTypeFilter, OrderStatusFilter } from './OrderFilters';

interface Input {
  initialOrders: OrderDetail[];
  setIsMobileSheetOpen: Dispatch<SetStateAction<boolean>>;
  showToast: (type: ToastVariant, message: string) => void;
}

/** Codex-owned data hook. Gemini consumes this interface; UI/observer stay outside. */
export function useOwnerOrdersQuery({ initialOrders, setIsMobileSheetOpen, showToast }: Input) {
  const [cache] = useState(() => new OrdersWindow({list:getOwnerOrders,sync:syncOwnerOrders}, initialOrders));
  const state = useSyncExternalStore(cache.subscribe,cache.getSnapshot,cache.getSnapshot);
  const view: QueueViewType = state.query.view ?? 'queue';
  const typeFilter: OrderTypeFilter = state.query.type ?? 'all';
  const statusFilter: OrderStatusFilter = state.query.status ?? 'all';
  const [selectedOrderId,setSelectedOrderId]=useState<string|null>(initialOrders[0]?.id??null);
  const [selectedOrder,setSelectedOrderState]=useState<OrderDetail|null>(initialOrders[0]??null);
  const [isLoadingDetail,setIsLoadingDetail]=useState(false);
  const [isManualRefreshing,setIsManualRefreshing]=useState(false);
  const manualRefreshGeneration=useRef(0);
  const manualRefreshTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const selectedOrderIdRef=useRef(selectedOrderId);
  const detailGeneration=useRef(0);
  const requests=useRef(new Set<AbortController>());
  const detailCache=useRef<Map<string,OrderDetail>>(new Map(initialOrders.map(o=>[o.id,o])));
  const rememberDetail=useCallback((detail:OrderDetail|null|undefined)=>{
    if(!detail||!detail.lines)return;
    const prev=detailCache.current.get(detail.id);
    if(prev&&prev.version>detail.version)return;
    detailCache.current.delete(detail.id);
    detailCache.current.set(detail.id,detail);
    if(detailCache.current.size>100){
      const oldest=detailCache.current.keys().next().value;
      if(oldest)detailCache.current.delete(oldest);
    }
  },[]);
  const setSelectedOrder:Dispatch<SetStateAction<OrderDetail|null>>=useCallback((action)=>{
    setSelectedOrderState(prev=>{
      const next=typeof action==='function'?action(prev):action;
      if(next)rememberDetail(next);
      return next;
    });
  },[rememberDetail]);
  useEffect(()=>{selectedOrderIdRef.current=selectedOrderId;},[selectedOrderId]);
  const cancelDetails=useCallback(()=>{
    detailGeneration.current++;
    for(const request of requests.current)request.abort();requests.current.clear();
  },[]);
  useEffect(()=>()=>{
    cache.cancel();
    cancelDetails();
    manualRefreshGeneration.current++;
    if(manualRefreshTimer.current){clearTimeout(manualRefreshTimer.current);manualRefreshTimer.current=null;}
  },[cache,cancelDetails]);
  useEffect(()=>{
    if(!state.isLoading && state.total===null && state.orders.length===0 && state.error){
      cancelDetails();detailCache.current.clear();selectedOrderIdRef.current=null;
      // Keep selection in sync with an authorization-cleared cache, including
      // a denial on the load-more lane before the polling controller observes it.
      const timer=setTimeout(()=>{setSelectedOrderId(null);setSelectedOrderState(null);setIsLoadingDetail(false);setIsMobileSheetOpen(false);},0);
      return()=>clearTimeout(timer);
    }
  },[state.isLoading,state.total,state.orders.length,state.error,cancelDetails,setIsMobileSheetOpen]);
  const fetchDetail=useCallback(async(orderId:string)=>{
    const request=new AbortController();requests.current.add(request);
    try{return await getOwnerOrders({orderId,limit:1},AbortSignal.any([request.signal,AbortSignal.timeout(15000)]));}
    finally{requests.current.delete(request);}
  },[]);
  const reset=useCallback((query:OrdersFilter)=>{
    manualRefreshGeneration.current++;
    if(manualRefreshTimer.current){clearTimeout(manualRefreshTimer.current);manualRefreshTimer.current=null;}
    setIsManualRefreshing(false);
    cancelDetails();detailCache.current.clear();selectedOrderIdRef.current=null;setSelectedOrderId(null);setSelectedOrderState(null);
    setIsLoadingDetail(false);setIsMobileSheetOpen(false);cache.reset(query);
  },[cache,cancelDetails,setIsMobileSheetOpen]);
  const handleViewChange=useCallback((next:QueueViewType)=>{
    if(next!==view)reset({view:next,...(state.query.type?{type:state.query.type}:{})});
  },[view,state.query.type,reset]);
  const handleTypeChange=useCallback((next:OrderTypeFilter)=>{
    if(next!==typeFilter)reset({view,...(state.query.status?{status:state.query.status}:{}),...(next==='all'?{}:{type:next})});
  },[view,typeFilter,state.query.status,reset]);
  const handleStatusChange=useCallback((next:OrderStatusFilter)=>{
    if(next!==statusFilter)reset({view,...(state.query.type?{type:state.query.type}:{}),...(next==='all'?{}:{status:next})});
  },[view,statusFilter,state.query.type,reset]);
  const acceptSnapshot=useCallback((snapshot:OrdersWindowState)=>{
    rememberDetail(snapshot.detail);
    const currentId=selectedOrderIdRef.current;
    const summaryById=new Map(snapshot.orders.map(o=>[o.id,o]));
    const nextId=currentId&&summaryById.has(currentId)?currentId:snapshot.orders[0]?.id??null;
    if(nextId!==currentId){detailGeneration.current++;setSelectedOrderState(null);}
    selectedOrderIdRef.current=nextId;setSelectedOrderId(nextId);
    if(!nextId){setSelectedOrderState(null);setIsLoadingDetail(false);setIsMobileSheetOpen(false);return;}
    if(snapshot.detail?.id===nextId){setSelectedOrderState(snapshot.detail);setIsLoadingDetail(false);return;}
    const summary=summaryById.get(nextId);
    const cached=detailCache.current.get(nextId);
    if(cached&&(!summary||(cached.version>=summary.version&&cached.status===summary.status&&cached.paymentStatus===summary.paymentStatus))){
      setSelectedOrderState(cached);setIsLoadingDetail(false);return;
    }
    const readGeneration=++detailGeneration.current;
    setIsLoadingDetail(true);
    void fetchDetail(nextId).then(data=>{
      if(data.detail)rememberDetail(data.detail);
      if(readGeneration===detailGeneration.current&&selectedOrderIdRef.current===nextId)setSelectedOrderState(data.detail);
    }).catch(()=>{}).finally(()=>{if(readGeneration===detailGeneration.current)setIsLoadingDetail(false);});
  },[fetchDetail,rememberDetail,setIsMobileSheetOpen]);
  const queueSync=useAuthorizedSnapshot({
    scope:`owner-orders:${view}:${typeFilter}:${statusFilter}`,audience:'owner',transport:ownerHintTransport,
    fetchSnapshot:signal=>cache.refresh(signal,selectedOrderIdRef.current??undefined),
    onSnapshot:acceptSnapshot,
    onConnectionModeChange:mode=>{
      if(mode==='unauthorized'){cache.deny();cancelDetails();detailCache.current.clear();selectedOrderIdRef.current=null;setSelectedOrderState(null);setSelectedOrderId(null);setIsMobileSheetOpen(false);}
    },
  });
  const {retry}=queueSync;
  const loadOrders=useCallback(async(isManual?: boolean)=>{
    if(!isManual){await retry();return;}
    const generation=++manualRefreshGeneration.current;
    if(manualRefreshTimer.current){clearTimeout(manualRefreshTimer.current);manualRefreshTimer.current=null;}
    setIsManualRefreshing(true);
    const startedAt=Date.now();
    try{
      await retry();
      const remainingMs=Math.max(0,180-(Date.now()-startedAt));
      if(remainingMs>0){
        await new Promise<void>(resolve=>{
          manualRefreshTimer.current=setTimeout(()=>{
            manualRefreshTimer.current=null;
            resolve();
          },remainingMs);
        });
      }
    }finally{
      if(generation===manualRefreshGeneration.current)setIsManualRefreshing(false);
    }
  },[retry]);
  const applyRefresh=useCallback(async()=>{
    try{acceptSnapshot(await cache.applyRefresh(selectedOrderIdRef.current??undefined));}
    catch{showToast('error','Không thể cập nhật');}
  },[cache,acceptSnapshot,showToast]);
  const handleSelectOrder=useCallback(async(orderId:string)=>{
    selectedOrderIdRef.current=orderId;setSelectedOrderId(orderId);setIsMobileSheetOpen(true);
    if(selectedOrder?.id===orderId&&selectedOrder.lines)return;
    const summary=cache.getSnapshot().orders.find(o=>o.id===orderId);
    const cached=detailCache.current.get(orderId);
    if(cached&&(!summary||(cached.version>=summary.version&&cached.status===summary.status&&cached.paymentStatus===summary.paymentStatus))){
      setSelectedOrderState(cached);setIsLoadingDetail(false);return;
    }
    setSelectedOrderState(null);setIsLoadingDetail(true);
    const readGeneration=++detailGeneration.current;
    try{
      const data=await fetchDetail(orderId);
      if(data.detail)rememberDetail(data.detail);
      if(readGeneration===detailGeneration.current&&selectedOrderIdRef.current===orderId)setSelectedOrderState(data.detail);
    }
    catch{if(readGeneration===detailGeneration.current)showToast('error','Lỗi tải chi tiết');}
    finally{if(readGeneration===detailGeneration.current)setIsLoadingDetail(false);}
  },[cache,selectedOrder,fetchDetail,rememberDetail,setIsMobileSheetOpen,showToast]);
  const query:OwnerOrdersQuery=state.query;
  return {
    view,typeFilter,statusFilter,query,orders:state.orders,counts:state.counts,
    selectedOrderId,setSelectedOrderId,selectedOrderIdRef,selectedOrder,setSelectedOrder,isLoadingDetail,
    isLoading:state.isLoading,isRefreshing:state.isRefreshing,isManualRefreshing,isLoadingMore:state.isLoadingMore,
    error:state.error,errorMessage:state.error,lastUpdated:state.countAsOf?new Date(state.countAsOf):null,
    total:state.total,loadedCount:state.orders.length,countAsOf:state.countAsOf,
    nextCursor:state.nextCursor,hasMore:Boolean(state.nextCursor),endCursor:state.endCursor,
    refreshAvailable:state.refreshAvailable,needsRevalidation:state.needsRevalidation,
    anchorId:state.anchorId,newCount:state.newCount,applyRefresh,refresh:applyRefresh,
    handleViewChange,handleTypeChange,handleStatusChange,
    handleLoadMore:cache.loadMore,loadMore:cache.loadMore,handleSelectOrder,loadOrders,queueSync,
  };
}
