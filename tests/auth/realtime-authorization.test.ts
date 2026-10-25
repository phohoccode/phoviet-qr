import { beforeEach, expect, it, vi } from 'vitest';
const f = vi.hoisted(() => ({ verify: vi.fn(), session: vi.fn(), policy: vi.fn() }));
vi.mock('@/server/realtime/policy', () => ({ ownerRealtimeEnabled: f.policy }));
vi.mock('@/lib/supabase/server', () => ({ createServerSupabaseClient: async () => ({ auth: { getSession: f.session } }) }));
vi.mock('@/server/auth/verify-owner', async original => ({ ...await original<typeof import('@/server/auth/verify-owner')>(), verifyOwner: f.verify }));
import { POST } from '@/app/api/owner/realtime/authorization/route';
const user='10000000-0000-4000-8000-000000000001', store='20000000-0000-4000-8000-000000000001';
beforeEach(() => {
  vi.stubEnv('APP_ORIGIN', 'http://localhost:3000'); vi.stubEnv('OWNER_REALTIME_ENABLED','true');
  f.verify.mockReset().mockResolvedValue({ authUserId: user, storeId: store });
  f.policy.mockReset().mockResolvedValue(true);
  f.session.mockReset().mockResolvedValue({ data: { session: { user: { id: user }, access_token:'TEST_ONLY_NATIVE_ACCESS', refresh_token:'NEVER_RETURN', expires_at:Date.now()/1000+3600 } }, error:null });
});
const request = (origin='http://localhost:3000', path='/api/owner/realtime/authorization') => new Request('http://localhost:3000'+path, { method:'POST',headers:{origin} });
it('derives topic from verified owner; no refresh token, no cache', async () => {
  const r=await POST(request()); expect(r.status).toBe(200);
  const data=(await r.json()).data;
  expect(data).toMatchObject({ principalId:user,storeId:store,topic:`owner:${store}`,accessToken:'TEST_ONLY_NATIVE_ACCESS' });
  expect(JSON.stringify(data)).not.toContain('NEVER_RETURN'); expect(r.headers.get('cache-control')).toContain('no-store');
  expect(f.verify.mock.invocationCallOrder[0]).toBeLessThan(f.session.mock.invocationCallOrder[0]);
});
it('disabled flag returns no JWT and still requires owner authorization', async () => {
  vi.stubEnv('OWNER_REALTIME_ENABLED','false');const r=await POST(request());
  expect((await r.json()).data).toEqual({enabled:false,reason:'DISABLED'});expect(f.session).not.toHaveBeenCalled();
  f.verify.mockResolvedValue(null);expect((await POST(request())).status).toBe(401);
});
it('cross origin, input topic/query and guest cannot mint authorization', async () => {
  expect((await POST(request('https://foreign.invalid'))).status).toBe(403);
  expect((await POST(request(undefined,'/api/owner/realtime/authorization?storeId=foreign'))).status).toBe(400);
  expect(f.verify).not.toHaveBeenCalled();
  f.verify.mockResolvedValue(null);expect((await POST(request())).status).toBe(401);
});
it('mismatched or expired native session cannot reuse verified principal', async () => {
  f.session.mockResolvedValue({data:{session:{user:{id:'foreign'},expires_at:Date.now()/1000+3600}},error:null});
  expect((await POST(request())).status).toBe(401);
  f.session.mockResolvedValue({data:{session:{user:{id:user},expires_at:Date.now()/1000-1}},error:null});
  expect((await POST(request())).status).toBe(401);
});
