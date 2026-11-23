import { randomUUID } from 'node:crypto';
import { createClient, type RealtimeChannel } from '@supabase/supabase-js';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { fixture, sql } from '../../../scripts/lib/owner-orders-p02-fixtures.mjs';
import { kitchenSnapshot, type KitchenSnapshot } from '@/features/kitchen/schemas';
import { SnapshotController } from '@/features/realtime/controller';
import { parseRealtimeHint, type RealtimeHint } from '@/features/realtime/types';
import { cancelOwnerOrder } from '@/server/orders/cancellation';
import { claimNextOrder, markOwnerOrderReady } from '@/server/orders/owner-service';

const command = () => ({ requestId: randomUUID() });
const options = { auth: { persistSession: false, autoRefreshToken: false } };
let f: Awaited<ReturnType<typeof fixture>>;
let other: Awaited<ReturnType<typeof fixture>>;
let secondOwner: string;
let deviceId: string;
let deviceToken: string;
let deviceEmail: string;
let devicePassword: string;
let enabled: boolean;
let nextTicket = 0;

function api(token?: string) {
  return createClient(f.status.API_URL, f.status.ANON_KEY, {
    ...options, ...(token && { accessToken: async () => token }),
  });
}
const owner = () => ({ storeId: f.store, authUserId: f.actor });

function seed(store: typeof f, count: number, status = 'accepted') {
  const ids = Array.from({ length: count }, () => randomUUID());
  sql(`begin;
  update public.table_sessions set claimed_by_guest_access_id='${store.grant}', claimed_at=clock_timestamp(), claim_version=1
    where id='${store.session}' and claimed_by_guest_access_id is null;
  ${ids.map(id => {
    const request = randomUUID();
    return `
      insert into public.orders(id,store_id,type,table_session_id,table_id,table_label_snapshot,status,client_request_id,
        ticket_no,service_date,accepted_at,total_vnd,item_count,note)
      values('${id}','${store.store}','dine_in','${store.session}','${store.table}','Snapshot table','${status}','${request}',
        ${++nextTicket},'2026-11-22',clock_timestamp(),31000,2,'Serve together');
      insert into public.order_items(store_id,order_id,ordinal,item_id,variant_name_snapshot,name_snapshot,
        base_unit_price_vnd,options_snapshot,unit_price_vnd,qty,line_total_vnd,note)
      values('${store.store}','${id}',1,'${store.item}','Large','Soup',20000,
        '[{"menu_option_id":"${randomUUID()}","name":"Herbs","price_delta_vnd":1000}]',21000,1,21000,'No onions'),
        ('${store.store}','${id}',2,'${store.item}',null,'Tea',10000,'[]',10000,1,10000,null);
      insert into public.order_requests(store_id,client_request_id,browser_context_hash,guest_access_id,order_id,request_fingerprint,result_json)
      values('${store.store}','${request}','${store.browser}','${store.grant}','${id}','${store.browser}','{}');
    `;
  }).join('\n')}commit;`);
  return ids;
}

async function snapshot(signal?: AbortSignal) {
  const request = api(deviceToken).rpc('kds_b01_execute', { action: 'snapshot' });
  const { data, error } = await (signal ? request.abortSignal(signal) : request);
  expect(error).toBeNull();
  return kitchenSnapshot.parse(data.data);
}

async function until(check: () => boolean) {
  await vi.waitFor(() => expect(check()).toBe(true), { timeout: 15000, interval: 40 });
}

beforeAll(async () => {
  f = await fixture(0);
  other = await fixture(0);
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', f.status.API_URL);
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', f.status.ANON_KEY);
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', f.status.SERVICE_ROLE_KEY);
  const admin = createClient(f.status.API_URL, f.status.SERVICE_ROLE_KEY, options);
  deviceEmail = `kds-${randomUUID()}@example.invalid`;
  devicePassword = randomUUID() + 'aA!9';
  const created = await admin.auth.admin.createUser({ email: deviceEmail, password: devicePassword, email_confirm: true });
  expect(created.error).toBeNull();
  deviceId = created.data.user!.id;
  secondOwner = randomUUID();
  enabled = sql('select owner_enabled from public.realtime_delivery_config where singleton') === 't';
  sql(`insert into public.kds_devices(auth_user_id,store_id,expires_at)
    values('${deviceId}','${f.store}',clock_timestamp()+interval '1 day');
    insert into auth.users(id) values('${secondOwner}');
    insert into public.owner_members(store_id,auth_user_id) values('${f.store}','${secondOwner}');
    update public.realtime_delivery_config set owner_enabled=true where singleton;`);
  const login = await api().auth.signInWithPassword({ email: deviceEmail, password: devicePassword });
  expect(login.error).toBeNull();
  deviceToken = login.data.session!.access_token;
});

afterAll(async () => {
  if (f) {
    sql(`update public.realtime_delivery_config set owner_enabled=${enabled} where singleton;
      delete from public.kds_devices where store_id='${f.store}';
      delete from public.security_rate_buckets where key_hash in (
        select encode(extensions.digest(key,'sha256'),'hex') from unnest(array[
          'kds:${deviceId}:authorize','kds:${deviceId}:snapshot','owner:${f.actor}:write','owner:${secondOwner}:write'
        ]) as keys(key)
      );`);
    await f.cleanup();
    sql(`delete from auth.users where id in('${deviceId}','${secondOwner}')`);
  }
  if (other) await other.cleanup();
  vi.unstubAllEnvs();
});

it('reconciles real private broadcasts, FIFO claims, out-of-order ready, C01 and reconnect', async () => {
  const [a, b, c, d] = seed(f, 4);
  seed(other, 1, 'preparing');
  const client = api(deviceToken);
  const received: RealtimeHint[] = [];
  let channel: RealtimeChannel | undefined;
  let current: KitchenSnapshot | undefined;
  let mode = '';
  const controller = new SnapshotController({
    fetchSnapshot: snapshot, applySnapshot: value => { current = value; },
    onState: state => { mode = state.mode; },
    transport: {
      subscribe(onHint, onState) {
        channel = client.channel(`kitchen:${f.store}`, { config: { private: true } })
          .on('broadcast', { event: 'invalidation' }, message => {
            const hint = parseRealtimeHint(message.payload);
            if (hint) { received.push(hint); onHint(hint); }
          });
        channel.subscribe(status => {
          if (status === 'SUBSCRIBED') onState('live');
          else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') onState('reconnecting');
        });
        return () => { if (channel) void client.removeChannel(channel); };
      },
    },
  });
  const ids = () => current?.orders.map(o => o.id).join(',');
  try {
    await client.realtime.setAuth(deviceToken);
    controller.start();
    await until(() => mode === 'live' && ids() === '');
    const firstCommand = command();
    const [first, replay] = await Promise.all([claimNextOrder(owner(), firstCommand), claimNextOrder(owner(), firstCommand)]);
    expect(first?.id).toBe(a);
    expect(replay).toEqual(first);
    const claims = await Promise.all([
      claimNextOrder(owner(), command()),
      claimNextOrder({ ...owner(), authUserId: secondOwner }, command()),
    ]);
    expect(claims.map(o => o?.id).sort()).toEqual([b, c].sort());
    sql('select public.realtime_publish_batch(500)');
    await until(() => ids() === [a, b, c].join(','));
    expect(current?.orders[0]).toMatchObject({
      id: a, tableLabel: 'Snapshot table', claimedAt: expect.any(String), note: 'Serve together',
      lines: [
        { name: 'Soup', variantName: 'Large', quantity: 1, toppings: ['Herbs'], note: 'No onions' },
        { name: 'Tea', variantName: null, quantity: 1, toppings: [], note: null },
      ],
    });
    const ready = { ...command(), expectedVersion: 2 };
    const result = await markOwnerOrderReady(owner(), b, ready);
    expect(result.status).toBe('ready');
    expect(await markOwnerOrderReady(owner(), b, ready)).toEqual(result);
    sql('select public.realtime_publish_batch(500)');
    await until(() => ids() === [a, c].join(','));
    expect(sql(`select status from public.orders where id='${d}'`)).toBe('accepted');
    const oldHint = received.find(hint => hint.aggregateId === b && hint.type === 'order.preparing')!;
    expect(Object.keys(oldHint).sort()).toEqual(['aggregateId','aggregateType','eventId','occurredAt','type','version']);
    controller.hint(oldHint);
    controller.hint({ ...oldHint, eventId: randomUUID() });

    const race = await Promise.allSettled([
      cancelOwnerOrder(owner(), c, { ...command(), expectedVersion: 2, reasonCode: 'CUSTOMER_REQUEST', acknowledgePreparation: true }),
      markOwnerOrderReady({ ...owner(), authUserId: secondOwner }, c, { ...command(), expectedVersion: 2 }),
    ]);
    expect(race.filter(r => r.status === 'fulfilled')).toHaveLength(1);
    const loser = race.find(r => r.status === 'rejected') as PromiseRejectedResult;
    expect(['ORDER_VERSION_CONFLICT', 'INVALID_STATE_TRANSITION']).toContain(loser.reason.code);

    const cancelled = await cancelOwnerOrder(owner(), a, {
      ...command(), expectedVersion: 2, reasonCode: 'OTHER', note: 'Private cancellation audit', acknowledgePreparation: true,
    });
    sql('select public.realtime_publish_batch(500)');
    await until(() => ids() === '' && received.some(hint => hint.eventId === cancelled.cancellation.eventId));
    expect(sql(`select count(*) from public.order_events where order_id='${a}' and event_type='order.cancelled'`)).toBe('1');
    expect(JSON.stringify(received)).not.toContain('Private cancellation audit');

    controller.environment(false, true);
    await client.removeAllChannels();
    expect((await claimNextOrder(owner(), command()))?.id).toBe(d);
    sql('select public.realtime_publish_batch(500)');
    controller.environment(true, true);
    await until(() => mode === 'live' && ids() === d);
    expect((await snapshot()).orders.map(o => o.id)).toEqual([d]);
  } finally {
    controller.stop();
    await client.removeAllChannels();
    client.realtime.disconnect();
  }
}, 60000);

it('returning more than a page never omits preparing orders or exposes private columns', async () => {
  const added = seed(f, 70, 'preparing');
  const result = await snapshot();
  expect(result.storeId).toBe(f.store);
  expect(result.orders.map(o => o.id)).toEqual(expect.arrayContaining(added));
  expect(result.orders.filter(o => added.includes(o.id)).every(o => o.claimedAt === null)).toBe(true);
  expect(Object.keys(result.orders[0]).sort()).toEqual([
    'claimedAt','id','lines','note','serviceDate','status','tableLabel','ticketNo','type',
  ]);
});

it('uses visibility resume and fallback polling to recover without a broadcast', async () => {
  let current: KitchenSnapshot | undefined;
  const controller = new SnapshotController({
    fetchSnapshot: snapshot, applySnapshot: value => { current = value; },
    onState: () => {}, pollMs: 800,
  });
  try {
    controller.start(true, true);
    await until(() => Boolean(current));
    const order = current!.orders.find(o => o.claimedAt)!;
    await markOwnerOrderReady(owner(), order.id, { ...command(), expectedVersion: 2 });
    await until(() => !current!.orders.some(o => o.id === order.id));
    controller.environment(true, false);
    const extra = seed(f, 1, 'preparing')[0];
    controller.environment(true, true);
    await until(() => current!.orders.some(o => o.id === extra));
  } finally {
    controller.stop();
  }
});

it('rejects cross-store and owner channel joins, raw data access, writes and revoked/expired device access', async () => {
  const client = api(deviceToken);
  const ownerClient = api(f.accessToken);
  async function joinStatus(peer: ReturnType<typeof api>, token: string, topic: string) {
    await peer.realtime.setAuth(token);
    const channel = peer.channel(topic, { config: { private: true } }).on('broadcast', { event: 'invalidation' }, () => {});
    try {
      return await new Promise<string>(resolve => {
        channel.subscribe(status => {
          if (['SUBSCRIBED', 'CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(status)) resolve(status);
        }, 6000);
      });
    } finally {
      await peer.removeChannel(channel);
      peer.realtime.disconnect();
    }
  }
  expect(await joinStatus(client, deviceToken, `kitchen:${other.store}`)).not.toBe('SUBSCRIBED');
  expect(await joinStatus(client, deviceToken, `owner:${f.store}`)).not.toBe('SUBSCRIBED');
  expect(await joinStatus(ownerClient, f.accessToken, `kitchen:${f.store}`)).not.toBe('SUBSCRIBED');
  expect((await api().rpc('kds_b01_execute', { action: 'snapshot' })).error).not.toBeNull();
  expect((await ownerClient.rpc('kds_b01_execute', { action: 'snapshot' })).data).toEqual({ error: 'FORBIDDEN' });
  expect((await client.from('orders').select()).error).not.toBeNull();
  expect((await client.from('orders').update({ status: 'ready' }).eq('store_id', f.store)).error).not.toBeNull();
  expect((await client.rpc('p3_owner_orders_execute', { action: 'claim', input: {} })).error).not.toBeNull();
  sql(`update public.kds_devices set revoked_at=clock_timestamp() where auth_user_id='${deviceId}'`);
  expect((await client.rpc('kds_b01_execute', { action: 'snapshot' })).data).toEqual({ error: 'FORBIDDEN' });
  expect(await joinStatus(client, deviceToken, `kitchen:${f.store}`)).not.toBe('SUBSCRIBED');
  sql(`update public.kds_devices set revoked_at=null,created_at=clock_timestamp()-interval '1 hour',
    expires_at=clock_timestamp()-interval '1 second' where auth_user_id='${deviceId}'`);
  expect((await client.rpc('kds_b01_execute', { action: 'authorize' })).data).toEqual({ error: 'FORBIDDEN' });
  sql(`update public.kds_devices set expires_at=clock_timestamp()+interval '1 day' where auth_user_id='${deviceId}'`);
});

const httpOrigin = process.env.KDS_TEST_HTTP_ORIGIN;
it.runIf(Boolean(httpOrigin))('serves real device HTTP login, kitchen-only cookies, snapshot, and realtime authorization', async () => {
  if (httpOrigin !== 'http://127.0.0.1:3078') throw Error('Refusing non-local KDS HTTP checks');
  const request = (path: string, init?: RequestInit) => fetch(httpOrigin + path, init);
  const loginBody = JSON.stringify({ email: deviceEmail, password: devicePassword });
  const bad = await request('/api/kitchen/auth', {
    method: 'POST', headers: { Origin: 'https://example.invalid', 'Content-Type': 'application/json' }, body: loginBody,
  });
  expect(bad.status).toBe(403);
  expect((await request('/api/kitchen/snapshot')).status).toBe(401);
  expect((await request('/api/kitchen/snapshot', { headers: { Cookie: f.cookie } })).status).toBe(401);
  const login = await request('/api/kitchen/auth', {
    method: 'POST', headers: { Origin: httpOrigin, 'Content-Type': 'application/json' }, body: loginBody,
  });
  expect(login.status).toBe(200);
  expect(await login.json()).toEqual({ data: { storeId: f.store }, error: null });
  const cookies = login.headers.getSetCookie();
  expect(cookies.some(cookie => /^pv-kitchen-auth(?:\.\d+)?=/.test(cookie) && /httponly/i.test(cookie))).toBe(true);
  const Cookie = cookies.map(cookie => cookie.split(';')[0]).join('; ');
  const get = await request('/api/kitchen/snapshot', { headers: { Cookie } });
  expect(get.status).toBe(200);
  expect(get.headers.get('cache-control')).toBe('private, no-store');
  expect(kitchenSnapshot.parse((await get.json()).data).storeId).toBe(f.store);
  expect((await request('/api/kitchen/snapshot?storeId=' + other.store, { headers: { Cookie } })).status).toBe(400);
  const realtime = await request('/api/kitchen/realtime/authorization', {
    method: 'POST', headers: { Cookie, Origin: httpOrigin },
  });
  expect(realtime.status).toBe(200);
  expect((await realtime.json()).data).toMatchObject({ enabled: true, topic: `kitchen:${f.store}`, principalId: deviceId });
  expect((await request('/api/owner/queue/claim-next', {
    method: 'POST', headers: { Cookie, Origin: httpOrigin, 'Content-Type': 'application/json' },
    body: JSON.stringify(command()),
  })).status).toBe(401);
});
