import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type Dispatch, type SetStateAction } from 'react';
import type { OwnerOrdersQuery, OrderDetail } from '@contracts';
import { getOwnerOrders, syncOwnerOrders, MenuApiError } from '@/features/owner/api-client';
import { OrdersWindow, type OrdersWindowState, type OrdersFilter } from '@/features/owner/orders-window';
import { useAuthorizedSnapshot } from '@/features/realtime/use-authorized-snapshot';
import type { QueueViewType, OrderTypeFilter, OrderStatusFilter } from './OrderFilters';

interface Input {
  initialOrders: OrderDetail[];
  setIsMobileSheetOpen: Dispatch<SetStateAction<boolean>>;
  showToast: (type: 'success' | 'info' | 'error', message: string) => void;
}

/** Codex-owned data hook. Gemini consumes this interface; UI/observer stay outside. */
export function useOwnerOrdersQuery({ initialOrders, setIsMobileSheetOpen, showToast }: Input) {
  const [cache] = useState(() => new OrdersWindow({list:getOwnerOrders,sync:syncOwnerOrders}, initialOrders));
  const state = useSyncExternalStore(cache.subscribe,cache.getSnapshot,cache.getSnapshot);
  const view: QueueViewType = state.query.view ?? 'queue';
  const typeFilter: OrderTypeFilter = state.query.type ?? 'all';
  const statusFilter: OrderStatusFilter = state.query.status ?? 'all';
  const [selectedOrderId,setSelectedOrderId]=useState<string|null>(initialOrders[0]?.id??null);
  const [selectedOrder,setSelectedOrder]=useState<OrderDetail|null>(initialOrders[0]??null);
  const [isLoadingDetail,setIsLoadingDetail]=useState(false);
  const selectedOrderIdRef=useRef(selectedOrderId);
  const detailGeneration=useRef(0);
  const requests=useRef(new Set<AbortController>());
  useEffect(()=>{selectedOrderIdRef.current=selectedOrderId;},[selectedOrderId]);
  const cancelDetails=useCallback(()=>{
    detailGeneration.current++;
    for(const request of requests.current)request.abort();requests.current.clear();
  },[]);
  useEffect(()=>()=>{cache.cancel();cancelDetails();},[cache,cancelDetails]);
  useEffect(()=>{
    if(!state.isLoading && state.total===null && state.orders.length===0 && state.error){
      cancelDetails();selectedOrderIdRef.current=null;
      // Keep selection in sync with an authorization-cleared cache, including
      // a denial on the load-more lane before the polling controller observes it.
      const timer=setTimeout(()=>{setSelectedOrderId(null);setSelectedOrder(null);setIsLoadingDetail(false);setIsMobileSheetOpen(false);},0);
      return()=>clearTimeout(timer);
    }
  },[state.isLoading,state.total,state.orders.length,state.error,cancelDetails,setIsMobileSheetOpen]);
  const fetchDetail=useCallback(async(orderId:string)=>{
    const request=new AbortController();requests.current.add(request);
    try{return await getOwnerOrders({orderId,limit:1},AbortSignal.any([request.signal,AbortSignal.timeout(15000)]));}
    finally{requests.current.delete(request);}
  },[]);
  const reset=useCallback((query:OrdersFilter)=>{
    cancelDetails();selectedOrderIdRef.current=null;setSelectedOrderId(null);setSelectedOrder(null);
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
    const currentId=selectedOrderIdRef.current;
    const nextId=currentId&&snapshot.orders.some(o=>o.id===currentId)?currentId:snapshot.orders[0]?.id??null;
    if(nextId!==currentId){detailGeneration.current++;setSelectedOrder(null);}
    selectedOrderIdRef.current=nextId;setSelectedOrderId(nextId);
    if(!nextId){setSelectedOrder(null);setIsLoadingDetail(false);setIsMobileSheetOpen(false);return;}
    if(snapshot.detail?.id===nextId){setSelectedOrder(snapshot.detail);setIsLoadingDetail(false);return;}
    const readGeneration=++detailGeneration.current;
    setIsLoadingDetail(true);
    void fetchDetail(nextId).then(data=>{
      if(readGeneration===detailGeneration.current&&selectedOrderIdRef.current===nextId)setSelectedOrder(data.detail);
    }).catch(()=>{}).finally(()=>{if(readGeneration===detailGeneration.current)setIsLoadingDetail(false);});
  },[fetchDetail,setIsMobileSheetOpen]);
  const queueSync=useAuthorizedSnapshot({
    scope:`owner-orders:${view}:${typeFilter}:${statusFilter}`,audience:'owner',
    fetchSnapshot:signal=>cache.refresh(signal,selectedOrderIdRef.current??undefined),
    onSnapshot:acceptSnapshot,
    onConnectionModeChange:mode=>{
      if(mode==='unauthorized'){cache.deny();cancelDetails();selectedOrderIdRef.current=null;setSelectedOrder(null);setSelectedOrderId(null);setIsMobileSheetOpen(false);}
    },
  });
  const {retry}=queueSync;
  const loadOrders=useCallback(async(_isManual?: boolean)=>{void _isManual; await retry();},[retry]);
  const applyRefresh=useCallback(async()=>{
    try{acceptSnapshot(await cache.applyRefresh(selectedOrderIdRef.current??undefined));}
    catch(error){showToast('error',error instanceof MenuApiError?error.error.message:'Không thể cập nhật đơn hàng.');}
  },[cache,acceptSnapshot,showToast]);
  const handleSelectOrder=useCallback(async(orderId:string)=>{
    selectedOrderIdRef.current=orderId;setSelectedOrderId(orderId);setIsMobileSheetOpen(true);
    if(selectedOrder?.id===orderId&&selectedOrder.lines)return;
    setSelectedOrder(null);setIsLoadingDetail(true);
    const readGeneration=++detailGeneration.current;
    try{const data=await fetchDetail(orderId);if(readGeneration===detailGeneration.current&&selectedOrderIdRef.current===orderId)setSelectedOrder(data.detail);}
    catch(error){if(readGeneration===detailGeneration.current)showToast('error',error instanceof MenuApiError?error.error.message:'Không thể tải chi tiết đơn.');}
    finally{if(readGeneration===detailGeneration.current)setIsLoadingDetail(false);}
  },[selectedOrder,fetchDetail,setIsMobileSheetOpen,showToast]);
  const query:OwnerOrdersQuery=state.query;
  return {
    view,typeFilter,statusFilter,query,orders:state.orders,counts:state.counts,
    selectedOrderId,setSelectedOrderId,selectedOrderIdRef,selectedOrder,setSelectedOrder,isLoadingDetail,
    isLoading:state.isLoading,isRefreshing:state.isRefreshing,isLoadingMore:state.isLoadingMore,
    error:state.error,errorMessage:state.error,lastUpdated:state.countAsOf?new Date(state.countAsOf):null,
    total:state.total,loadedCount:state.orders.length,countAsOf:state.countAsOf,
    nextCursor:state.nextCursor,hasMore:Boolean(state.nextCursor),endCursor:state.endCursor,
    refreshAvailable:state.refreshAvailable,needsRevalidation:state.needsRevalidation,
    anchorId:state.anchorId,newCount:state.newCount,applyRefresh,refresh:applyRefresh,
    handleViewChange,handleTypeChange,handleStatusChange,
    handleLoadMore:cache.loadMore,loadMore:cache.loadMore,handleSelectOrder,loadOrders,queueSync,
  };
}
