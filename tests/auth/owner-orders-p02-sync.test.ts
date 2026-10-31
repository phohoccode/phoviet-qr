import { randomUUID } from 'node:crypto';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { ApiFault } from '@/server/security/api';
const mocks=vi.hoisted(()=>({owner:vi.fn(),sync:vi.fn()}));
vi.mock('@/server/security/owner',()=>({requireApiOwner:mocks.owner}));
vi.mock('@/server/orders/owner-service',()=>({syncOwnerOrders:mocks.sync}));
import { POST } from '@/app/api/owner/orders/sync/route';
const owner={storeId:randomUUID(),authUserId:randomUUID()};
const input={view:'queue',endCursor:'opaque-boundary',known:[[randomUUID(),'a'.repeat(32)]]};
const request=(body:unknown=input,origin='http://localhost',query='')=>new Request('http://localhost/api/owner/orders/sync'+query,{
  method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body),
});
beforeEach(()=>{vi.stubEnv('APP_ORIGIN','http://localhost');vi.clearAllMocks();mocks.owner.mockResolvedValue(owner);mocks.sync.mockResolvedValue({total:1,orders:[]});});
afterEach(()=>vi.unstubAllEnvs());
it('requires verified owner authorization before resolving a private manifest',async()=>{
  mocks.owner.mockRejectedValue(new ApiFault('UNAUTHORIZED'));
  expect((await POST(request())).status).toBe(401);expect(mocks.sync).not.toHaveBeenCalled();
});
it('denies foreign origin and query overrides before domain access',async()=>{
  expect((await POST(request(input,'https://foreign.invalid'))).status).toBe(403);
  expect((await POST(request(input,undefined,'?storeId='+randomUUID()))).status).toBe(400);
  expect(mocks.owner).not.toHaveBeenCalled();expect(mocks.sync).not.toHaveBeenCalled();
});
it('rejects spoofed identity, duplicate manifest IDs, and oversized manifests',async()=>{
  for(const body of [{...input,storeId:randomUUID()},{...input,ownerId:randomUUID()},
    {...input,known:[input.known[0],input.known[0]]},{...input,known:Array.from({length:10001},()=>[randomUUID(),'a'.repeat(32)])}]) {
    expect((await POST(request(body))).status).toBe(400);
  }
  expect(mocks.sync).not.toHaveBeenCalled();
});
it('uses server-verified identity, returns private/no-store, and propagates cursor validation',async()=>{
  const response=await POST(request());expect(response.status).toBe(200);
  expect(response.headers.get('cache-control')).toBe('private, no-store');
  expect(mocks.sync).toHaveBeenCalledWith(owner,input);
  mocks.sync.mockRejectedValue(new ApiFault('VALIDATION_ERROR'));
  expect((await POST(request())).status).toBe(400);
});
