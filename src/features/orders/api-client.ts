import type { CreateOrderV1Input, OrderDetail, PrivateOrderTrackingView, TakeawayPaymentViewState } from "@contracts";
import { menuRequest } from "@/features/customer/api-client";
export { MenuApiError as OrderApiError } from "@/features/customer/api-client";

/** Input/key belong to the caller's immutable submit intent. Never retry with a new key here. */
export const submitCustomerOrder = (input: CreateOrderV1Input): Promise<OrderDetail> => menuRequest("/api/public/orders", "POST", input);
export const getCustomerOrderTracking = (id: string, signal?: AbortSignal): Promise<OrderDetail> => menuRequest(`/api/public/orders/${encodeURIComponent(id)}`, "GET", undefined, signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000));
export const getPrivateOrderTracking = (id: string, signal?: AbortSignal): Promise<PrivateOrderTrackingView> => menuRequest(`/api/public/orders/${encodeURIComponent(id)}?includePickup=true`, "GET", undefined, signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000));
export const renewCustomerPayment = (intentId: string, signal?: AbortSignal): Promise<OrderDetail> =>
  menuRequest(`/api/public/payments/${encodeURIComponent(intentId)}/renew`, "POST", undefined,
    signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000));
export const getCustomerPayment = (intentId: string, signal?: AbortSignal, retryProvision = false): Promise<TakeawayPaymentViewState> =>
  menuRequest(
    `/api/public/payments/${encodeURIComponent(intentId)}`,
    "GET",
    undefined,
    signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000),
    retryProvision ? { 'X-Payment-Instruction-Retry': '1' } : undefined,
  );

export const requestTakeawayCashPayment = (
  orderId: string,
  input: { requestId: string },
  signal?: AbortSignal
): Promise<OrderDetail> =>
  menuRequest(
    `/api/public/orders/${encodeURIComponent(orderId)}/request-cash-payment`,
    "POST",
    input,
    signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000)
  );
