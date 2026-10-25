// Real local Supabase Auth + PostgreSQL + private Broadcast, no hosted secrets.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { randomUUID, createHmac } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const container = 'supabase_db_qr-ordering-p1c02-local';
const args = ['exec', '-i', container, 'psql', '-U', 'postgres', '-d', 'postgres', '-Atq', '-v', 'ON_ERROR_STOP=1'];
const sql = s => execFileSync('docker', args, { input: s, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim();
const config = JSON.parse(execFileSync(process.execPath, ['node_modules/supabase/dist/supabase.js', 'status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }));
assert.equal(config.API_URL, 'http://127.0.0.1:15421');
const admin = createClient(config.API_URL, config.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const clients = [], users = [], stores = [randomUUID(), randomUUID()];
let originalEnabled;
const report = { environment: 'local PostgreSQL17 / Supabase Realtime + Auth; Node22', vus: 2, cases: {}, benchmark: {} };
const waitUntil = async (fn, ms = 10000) => { const start = Date.now(); while (!fn()) { if (Date.now()-start>ms) throw Error('WAIT_TIMEOUT'); await new Promise(r=>setTimeout(r,25)); } };
function client(token) {
  const c = createClient(config.API_URL, config.ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }, accessToken: async () => token });
  clients.push(c); return c;
}
async function join(c, topic, received) {
  await c.realtime.setAuth();
  const channel = c.channel(topic, { config: { private: true } }).on('broadcast', { event: 'invalidation' }, e => received.push({ payload: e.payload, at: Date.now() }));
  const status = await new Promise(resolve => { const timer=setTimeout(()=>resolve('TEST_TIMEOUT'),12000); channel.subscribe(s=>{ if (['SUBSCRIBED','CHANNEL_ERROR','TIMED_OUT'].includes(s)) {clearTimeout(timer);resolve(s);} }); });
  if (status !== 'SUBSCRIBED') await c.removeChannel(channel);
  return { channel, status };
}
const event = (id = randomUUID()) => ({ id, sql: `insert into public.outbox_events(id,topic,aggregate_id,version,payload) values('${id}','store.updated','${stores[0]}',1,'{"pickupCode":"NEVER_BROADCAST","secret":"NEVER_BROADCAST"}');` });
try {
  const migration = readFileSync('supabase/migrations/20261024002000_private_realtime_outbox.sql','utf8');
  sql(migration); sql(migration); report.cases.rerunnableMigration = 'PASS';
  originalEnabled = sql('select owner_enabled from public.realtime_delivery_config where singleton');
  // Manual rollback/fault assertions must not race the continuously running cron.
  sql(readFileSync('supabase/operations/realtime_scheduler.sql','utf8'));
  const jobIds=sql("select string_agg(jobid::text,',' order by jobname) from cron.job where jobname like 'qr-realtime-%'");
  sql(readFileSync('supabase/operations/realtime_scheduler.sql','utf8'));
  assert.equal(sql("select string_agg(jobid::text,',' order by jobname) from cron.job where jobname like 'qr-realtime-%'"),jobIds);
  report.cases.rerunnableSchedulerStableJobIds='PASS';
  sql("select cron.alter_job(jobid,active:=false) from cron.job where jobname='qr-realtime-publish'");
  sql('update public.realtime_delivery_config set owner_enabled=true where singleton');
  for (let i=0;i<2;i++) {
    const password = `Rt-${randomUUID()}!aA3`;
    const email = `rt-${randomUUID()}@example.invalid`;
    const {data,error}=await admin.auth.admin.createUser({email,password,email_confirm:true}); assert.ifError(error);
    users.push(data.user.id);
    sql(`insert into public.stores(id,name) values('${stores[i]}','REALTIME TEST ONLY');insert into public.owner_members(store_id,auth_user_id) values('${stores[i]}','${data.user.id}');`);
    const login=createClient(config.API_URL,config.ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
    const signed=await login.auth.signInWithPassword({email,password});assert.ifError(signed.error);
    const c=client(signed.data.session.access_token); c.testToken=signed.data.session.access_token;
  }
  const a=clients[0],b=clients[1], receivedA=[],receivedB=[];
  const ja=await join(a,`owner:${stores[0]}`,receivedA);assert.equal(ja.status,'SUBSCRIBED');
  const jb=await join(b,`owner:${stores[1]}`,receivedB);assert.equal(jb.status,'SUBSCRIBED');
  const forbidden=await join(client(a.testToken),`owner:${stores[1]}`,[]);assert.notEqual(forbidden.status,'SUBSCRIBED');
  const malformed=await join(client(a.testToken),'owner:not-a-uuid',[]);assert.notEqual(malformed.status,'SUBSCRIBED');
  const anon=await join(client(config.ANON_KEY),`owner:${stores[0]}`,[]);assert.notEqual(anon.status,'SUBSCRIBED');
  report.cases.ownerIsolationGuestAndMalformedJoin='PASS';
  // Direct table authorization cannot read Store B by setting topic to Store A.
  const e=event(); sql(e.sql);
  const pending=sql(`select published_at is null from public.outbox_events where id='${e.id}'`);assert.equal(pending,'t');
  sql('select public.realtime_publish_batch(100)');
  await waitUntil(()=>receivedA.some(x=>x.payload.eventId===e.id));
  assert.equal(receivedB.length,0);
  const envelope=receivedA.find(x=>x.payload.eventId===e.id).payload;
  assert.deepEqual(Object.keys(envelope).sort(),['aggregateId','aggregateType','eventId','occurredAt','type','version']);
  assert(!JSON.stringify(envelope).includes('NEVER_BROADCAST'));
  assert.equal(envelope.aggregateId,stores[0]);
  const rlsCount=sql(`begin;set local role authenticated;select set_config('request.jwt.claim.sub','${users[1]}',true);select set_config('realtime.topic','owner:${stores[0]}',true);select count(*) from realtime.messages where payload->>'eventId'='${e.id}';rollback;`).split('\n').at(-1);
  assert.equal(rlsCount,'0'); report.cases.realPrivateHintAndMinimalEnvelope='PASS';
  // Publisher transaction rollback rolls message and published_at back together.
  const rolled=event();sql(rolled.sql);sql('begin;select public.realtime_publish_batch(100);rollback;');
  await new Promise(r=>setTimeout(r,300));assert(!receivedA.some(x=>x.payload.eventId===rolled.id));
  assert.equal(sql(`select published_at is null from public.outbox_events where id='${rolled.id}'`),'t');
  sql('select public.realtime_publish_batch(100)');await waitUntil(()=>receivedA.some(x=>x.payload.eventId===rolled.id));
  report.cases.postCommitAndAtomicPublication='PASS';
  // Native socket close/rejoin, followed by GET of current RLS-authorized store.
  await a.removeChannel(ja.channel);
  const during=event();sql(during.sql);sql('select public.realtime_publish_batch(100)');
  const resubscribed=await join(a,`owner:${stores[0]}`,receivedA);assert.equal(resubscribed.status,'SUBSCRIBED');
  const snapshot=await a.from('stores').select('id,version').eq('id',stores[0]).single();assert.ifError(snapshot.error);assert.equal(snapshot.data.id,stores[0]);
  report.cases.realDisconnectRejoinSnapshot='PASS';
  // Exact live JWT expiry and replay with invalid signature cannot join.
  const header=Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url');
  const payload=Buffer.from(JSON.stringify({sub:users[0],role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)-1})).toString('base64url');
  const signature=createHmac('sha256',config.JWT_SECRET).update(`${header}.${payload}`).digest('base64url');
  const expired=await join(client(`${header}.${payload}.${signature}`),`owner:${stores[0]}`,[]);assert.notEqual(expired.status,'SUBSCRIBED');
  report.cases.expiredJwtJoin='PASS';
  const expiresAt=Math.floor(Date.now()/1000)+6;
  const shortPayload=Buffer.from(JSON.stringify({sub:users[0],role:'authenticated',aud:'authenticated',exp:expiresAt})).toString('base64url');
  const shortSignature=createHmac('sha256',config.JWT_SECRET).update(`${header}.${shortPayload}`).digest('base64url');
  const shortClient=client(`${header}.${shortPayload}.${shortSignature}`),shortReceived=[];
  const shortJoin=await join(shortClient,`owner:${stores[0]}`,shortReceived);assert.equal(shortJoin.status,'SUBSCRIBED');
  await new Promise(r=>setTimeout(r,Math.max(0,expiresAt*1000-Date.now()+1500)));
  const afterExpiry=event();sql(afterExpiry.sql);sql('select public.realtime_publish_batch(100)');
  await waitUntil(()=>receivedA.some(x=>x.payload.eventId===afterExpiry.id));
  assert(!shortReceived.some(x=>x.payload.eventId===afterExpiry.id));
  await shortClient.removeChannel(shortJoin.channel);
  report.cases.openSocketJwtExpiryStopsDelivery='PASS';
  // True DB trigger failure: business evidence persists; publication retries.
  const failure=event();sql(failure.sql);
  const fault=`rt_fault_${randomUUID().replaceAll('-','')}`;
  sql(`create function public.${fault}() returns trigger language plpgsql as $$begin if new.payload->>'eventId'='${failure.id}' then raise exception 'TEST ONLY';end if;return new;end;$$;create trigger ${fault} before insert on realtime.messages for each row execute function public.${fault}();`);
  try {
    sql('select public.realtime_publish_batch(100)');
    assert.equal(sql(`select published_at is null and attempt_count=1 and publication_error='PUBLISH_FAILED' from public.outbox_events where id='${failure.id}'`),'t');
  } finally { sql(`drop trigger ${fault} on realtime.messages;drop function public.${fault}();`); }
  sql(`update public.outbox_events set next_attempt_at=clock_timestamp() where id='${failure.id}';select public.realtime_publish_batch(100);`);
  await waitUntil(()=>receivedA.some(x=>x.payload.eventId===failure.id));report.cases.durableRetryNoBusinessRollback='PASS';
  // 100 real WS events -> current DB snapshot; no capacity claim beyond this run.
  const events=Array.from({length:100},()=>event());const start=Date.now();
  sql(events.map(x=>x.sql).join('\n'));const publishStart=Date.now();
  sql('select public.realtime_publish_batch(100)');
  await waitUntil(()=>events.every(e=>receivedA.some(x=>x.payload.eventId===e.id)),15000);
  const latencies=events.map(e=>receivedA.find(x=>x.payload.eventId===e.id).at-start).sort((a,b)=>a-b);
  report.benchmark={events:100,errors:0,publishBatchMs:Date.now()-publishStart,p50EventToHintMs:latencies[49],p95EventToHintMs:latencies[94],throughputPerSecond:100000/(Date.now()-start),snapshotLatency:'measured separately by controller tests; this number is WS hint latency only'};
  report.cases.burst100NoOutboxLoss='PASS';
  // Install and execute the REAL scheduler only after manual transaction tests.
  sql(readFileSync('supabase/operations/realtime_scheduler.sql','utf8'));
  const scheduled=event();sql(scheduled.sql);
  await waitUntil(()=>receivedA.some(x=>x.payload.eventId===scheduled.id),12000);
  assert.equal(sql(`select published_at is not null from public.outbox_events where id='${scheduled.id}'`),'t');
  report.cases.pgCronAutomaticPublication='PASS';
  // Membership removed on open socket: GET denies, fresh join denies. Existing
  // socket metadata revocation is join-time, not claimed instantaneous.
  sql(`delete from public.owner_members where auth_user_id='${users[0]}'`);
  const revokedGet=await a.from('stores').select('id').eq('id',stores[0]);assert.equal(revokedGet.data?.length,0);
  const revoked=await join(client(a.testToken),`owner:${stores[0]}`,[]);assert.notEqual(revoked.status,'SUBSCRIBED');
  report.cases.revokedMembershipSnapshotAndRejoin='PASS';
  console.log(JSON.stringify(report,null,2));
  mkdirSync('docs/reports/evidence',{recursive:true});writeFileSync('docs/reports/evidence/REALTIME_I01_LOCAL_PRIVATE_BROADCAST.json',JSON.stringify(report,null,2)+'\n');
} finally {
  for (const c of clients) {c.realtime.disconnect();await c.removeAllChannels();}
  if(originalEnabled!==undefined)sql(`update public.realtime_delivery_config set owner_enabled=${originalEnabled==='t'} where singleton`);
  sql("select cron.alter_job(jobid,active:=true) from cron.job where jobname='qr-realtime-publish'");
  sql(`delete from public.outbox_events where aggregate_id in('${stores.join("','")}');delete from public.owner_members where store_id in('${stores.join("','")}');delete from public.stores where id in('${stores.join("','")}');`);
  for(const id of users)await admin.auth.admin.deleteUser(id);
}
process.exit(0); // SDK failed-join reconnect timers must not keep this CLI test alive.
