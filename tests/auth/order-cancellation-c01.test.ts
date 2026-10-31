import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { ApiFault } from '@/server/security/api';
const mocks=vi.hoisted(()=>({owner:vi.fn(),cancel:vi.fn()}));
vi.mock('@/server/security/owner',()=>({requireApiOwner:mocks.owner}));
vi.mock('@/server/orders/cancellation',()=>({cancelOwnerOrder:mocks.cancel}));
import { POST } from '@/app/api/owner/orders/[id]/cancel/route';
const id=randomUUID(),owner={storeId:randomUUID(),authUserId:randomUUID()};
const command={requestId:randomUUID(),expectedVersion:2,reasonCode:'OUT_OF_STOCK',acknowledgePreparation:true};
const params=()=>({params:Promise.resolve({id})});
const http=(body:unknown=command,extra:Record<string,string>={},query='')=>new Request('http://localhost/api/owner/orders/'+id+'/cancel'+query,{
  method:'POST',headers:{origin:'http://localhost','content-type':'application/json',...extra},body:JSON.stringify(body),
});
beforeEach(()=>{vi.clearAllMocks();vi.stubEnv('APP_ORIGIN','http://localhost');mocks.owner.mockResolvedValue(owner);mocks.cancel.mockResolvedValue({order:{id,status:'cancelled'}});});
afterEach(()=>vi.unstubAllEnvs());
it('denies anonymous/guest/nonmember before domain access',async()=>{
  for(const code of ['UNAUTHORIZED','FORBIDDEN'] as const){mocks.owner.mockRejectedValue(new ApiFault(code));expect((await POST(http(),params())).status).toBe(code==='UNAUTHORIZED'?401:403);}
  expect(mocks.cancel).not.toHaveBeenCalled();
});
it('rejects foreign Origin, query, overposted authority and malformed body',async()=>{
  expect((await POST(http(command,{origin:'https://foreign.invalid'}),params())).status).toBe(403);
  expect((await POST(http(command,{},'?storeId='+owner.storeId),params())).status).toBe(400);
  for(const extra of [{storeId:owner.storeId},{ownerId:owner.authUserId},{status:'cancelled'},{amountVnd:0},{reasonCode:'OTHER'},{note:'x'.repeat(501)}])expect((await POST(http({...command,...extra}),params())).status).toBe(400);
  expect(mocks.cancel).not.toHaveBeenCalled();
});
it('passes normalized data and server owner context and returns private/no-store',async()=>{
  const response=await POST(http({...command,note:' \u0001Hết món '}),params());expect(response.status).toBe(200);
  expect(response.headers.get('cache-control')).toBe('private, no-store');
  expect(mocks.cancel).toHaveBeenCalledWith(owner,id,{...command,note:'Hết món'});
});
it('maps stale and already-cancelled conflicts, review, expiry and retry cooldown',async()=>{
  for(const [code,status] of [['ORDER_VERSION_CONFLICT',409],['ORDER_ALREADY_CANCELLED',409],['PAYMENT_REVIEW_REQUIRED',409],['SESSION_EXPIRED',410]] as const){
    mocks.cancel.mockRejectedValue(new ApiFault(code));expect((await POST(http(),params())).status).toBe(status);
  }
  mocks.cancel.mockRejectedValue(new ApiFault('RATE_LIMITED',{retryAfterSeconds:4}));const response=await POST(http(),params());expect(response.status).toBe(429);expect(response.headers.get('retry-after')).toBe('4');
});
