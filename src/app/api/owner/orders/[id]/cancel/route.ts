import { withApiTrace } from '@/server/security/trace';
import { apiSuccess, checkOrigin, noQuery, readJson } from '@/server/security/api';
import { requireApiOwner } from '@/server/security/owner';
import { cancelOwnerOrderInput } from '@/lib/validations/order-cancellation';
import { cancelOwnerOrder } from '@/server/orders/cancellation';
import { orderFailure } from '@/server/orders/database';
export const runtime='nodejs';
export async function POST(request: Request,context: {params: Promise<{id:string}>}) {
  return withApiTrace(request,async()=>{
    try {
      const owner=await requireApiOwner();checkOrigin(request);noQuery(request);
      return apiSuccess(await cancelOwnerOrder(owner,(await context.params).id,await readJson(request,cancelOwnerOrderInput)));
    } catch(error){return orderFailure(error);}
  });
}
