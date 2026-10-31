import { apiSuccess, checkOrigin, noQuery, readJson } from '@/server/security/api';
import { withApiTrace } from '@/server/security/trace';
import { requireApiOwner } from '@/server/security/owner';
import { ownerOrdersSyncInput } from '@/lib/validations/owner-orders';
import { syncOwnerOrders } from '@/server/orders/owner-service';
import { orderFailure } from '@/server/orders/database';
export const runtime = 'nodejs';
/** Read-only POST keeps the bounded ID/revision manifest out of URL/logs. */
export async function POST(request: Request) {
  return withApiTrace(request, async () => {
    try {
      checkOrigin(request); noQuery(request);
      const owner = await requireApiOwner();
      return apiSuccess(await syncOwnerOrders(owner, await readJson(request, ownerOrdersSyncInput, 1048576)));
    } catch (error) { return orderFailure(error); }
  });
}
