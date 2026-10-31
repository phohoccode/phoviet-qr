import 'server-only';
import type { CancelOwnerOrderInput, CancelOwnerOrderResult } from '@contracts';
import type { OwnerContext } from '@/server/auth/verify-owner';
import { cancelOwnerOrderInput, cancelOwnerOrderResponse } from '@/lib/validations/order-cancellation';
import { orderId } from '@/lib/validations/orders';
import { validate } from '@/server/security/api';
import { executeOwnerOrderCancellation } from './owner-database';
import { OrderFault } from './database';

export async function cancelOwnerOrder(owner: OwnerContext, id: string, input: CancelOwnerOrderInput): Promise<CancelOwnerOrderResult> {
  const target=validate(orderId,id),command=validate(cancelOwnerOrderInput,input);
  const parsed=cancelOwnerOrderResponse.safeParse(await executeOwnerOrderCancellation({...command,orderId:target,storeId:owner.storeId,ownerId:owner.authUserId}));
  if(!parsed.success || parsed.data.order.storeId!==owner.storeId || parsed.data.order.id!==target
    || parsed.data.cancellation.cancelledBy!==owner.authUserId || parsed.data.cancellation.requestId!==command.requestId)throw new OrderFault('INTERNAL_ERROR');
  return parsed.data;
}
