import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { createClient, type SupabaseClient, type RealtimeChannel } from '@supabase/supabase-js';
import { beforeAll, afterAll, expect, it } from 'vitest';
import { SnapshotController, type HintTransport } from '@/features/realtime/controller';
import { parseRealtimeHint, type OwnerRealtimeAuthorization } from '@/features/realtime/types';

const status=JSON.parse(execFileSync(process.execPath,['node_modules/supabase/dist/supabase.js','status','-o','json'],{encoding:'utf8',stdio:['ignore','pipe','pipe']}));
if(status.API_URL!=='http://127.0.0.1:15421')throw Error('Local Supabase required');
const sql=(input:string)=>execFileSync('docker',['exec','-i','supabase_db_qr-ordering-p1c02-local','psql','-U','postgres','-d','postgres','-Atq','-v','ON_ERROR_STOP=1'],{input,encoding:'utf8',stdio:['pipe','pipe','pipe']}).trim();
let base='';
const store=randomUUID(),foreign=randomUUID(),qr=randomUUID(),category=randomUUID(),item=randomUUID();
const admin=createClient(status.API_URL,status.SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const users:string[]=[],cookies:string[]=[],clients:SupabaseClient[]=[];
const hash=(s:string)=>createHash('sha256').update(s).digest('hex');
let server:ChildProcess|undefined,originalEnabled:string|undefined,controller:SnapshotController<{version:number;storeId:string}>|undefined;
let logs='';
const env={...process.env,NODE_ENV:'production',OWNER_BOOTSTRAP_ENABLED:'false',OWNER_REALTIME_ENABLED:'true',APP_ORIGIN:base,APP_BASE_URL:base,
 NEXT_PUBLIC_SUPABASE_URL:status.API_URL,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:status.PUBLISHABLE_KEY||status.ANON_KEY,SUPABASE_SERVICE_ROLE_KEY:status.SERVICE_ROLE_KEY,
 TABLE_SESSION_ENCRYPTION_KEYS:JSON.stringify({v1:randomBytes(32).toString('base64')}),TABLE_SESSION_ACTIVE_KEY_ID:'v1',
 TABLE_PIN_HMAC_KEYS:JSON.stringify({v1:randomBytes(32).toString('base64')}),TABLE_PIN_ACTIVE_HMAC_KEY_ID:'v1',
 PICKUP_ENCRYPTION_KEYS:JSON.stringify({v1:randomBytes(32).toString('base64')}),PICKUP_ACTIVE_ENCRYPTION_KEY_ID:'v1',
 PICKUP_HMAC_KEYS:JSON.stringify({v1:randomBytes(32).toString('base64')}),PICKUP_ACTIVE_HMAC_KEY_ID:'v1',
 PAYOS_STORE_ID:store,PAYOS_CLIENT_ID:'REALTIME_TEST_ONLY',PAYOS_API_KEY:'TEST_ONLY',PAYOS_CHECKSUM_KEY:'TEST_ONLY',PAYOS_ACCOUNT_NUMBER:'12345678',
 PAYMENT_RETURN_ORIGIN:base,PAYMENT_RECONCILE_SECRET:'REALTIME_TEST_ONLY_NOT_A_REAL_SECRET_12345'};
const wait=async(fn:()=>boolean,ms=15000)=>{const start=Date.now();while(!fn()){if(Date.now()-start>ms)throw Error('Condition timeout');await new Promise(r=>setTimeout(r,25));}};
const api=(path:string,cookie?:string,method='GET',origin=base)=>fetch(base+path,{method,headers:{origin,...(cookie?{cookie}:{}),accept:'application/json'},signal:AbortSignal.timeout(15000)});
beforeAll(async()=>{
 const port=await new Promise<number>((resolve,reject)=>{
  const probe=createServer();probe.once('error',reject);
  probe.listen(0,'127.0.0.1',()=>{const address=probe.address();const port=typeof address==='object'&&address?address.port:0;probe.close(()=>resolve(port));});
 });
 base='http://127.0.0.1:'+port;Object.assign(env,{APP_ORIGIN:base,APP_BASE_URL:base,PAYMENT_RETURN_ORIGIN:base});
 originalEnabled=sql('select owner_enabled from public.realtime_delivery_config where singleton');
 // This local-only suite exercises the production pg_cron publisher. A fresh
 // Supabase stack provides pg_cron but has no jobs until the existing, named,
 // rerunnable operational scheduler is installed. Never substitute manual
 // publication or a larger observation timeout for the real prerequisite.
 sql(readFileSync('supabase/operations/realtime_scheduler.sql','utf8'));
 sql('update public.realtime_delivery_config set owner_enabled=true where singleton');
 await new Promise<void>((resolve,reject)=>{
  const p=spawn(process.execPath,['node_modules/next/dist/bin/next','build'],{env,windowsHide:true,stdio:['ignore','pipe','pipe']});
  let buildOutput='';
  p.stdout?.on('data',b=>{buildOutput=(buildOutput+b).slice(-12000);});p.stderr?.on('data',b=>{buildOutput=(buildOutput+b).slice(-12000);});
  p.once('error',reject);p.once('exit',code=>{
   const safeOutput=[status.SERVICE_ROLE_KEY,status.ANON_KEY,status.PUBLISHABLE_KEY].filter(Boolean).reduce((out,key)=>out.split(key).join('[REDACTED]'),buildOutput);
   if(code===0)resolve();else reject(Error('Next build failed: '+safeOutput));
  });
 });
 sql(`insert into public.stores(id,name) values('${store}','RT HTTP TEST'),('${foreign}','RT FOREIGN TEST');
 insert into public.qr_codes(store_id,type,public_code) values('${store}','takeaway','${qr}');
 insert into public.menu_categories(id,store_id,name) values('${category}','${store}','RT TEST');
 insert into public.menu_items(id,store_id,category_id,name,price_vnd) values('${item}','${store}','${category}','RT TEST FOOD',10000);`);
 for(const sid of [store,foreign,store]){
  const email=`rt-${randomUUID()}@example.invalid`,password=randomUUID()+'aA!9';
  const created=await admin.auth.admin.createUser({email,password,email_confirm:true});if(created.error)throw Error('User fixture failed');
  const id=created.data.user!.id;users.push(id);sql(`insert into public.owner_members(store_id,auth_user_id) values('${sid}','${id}')`);
  const c=createClient(status.API_URL,status.ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false}});clients.push(c);
  const login=await c.auth.signInWithPassword({email,password});if(login.error)throw Error('Login fixture failed');
  cookies.push(`sb-127-auth-token=base64-${Buffer.from(JSON.stringify(login.data.session)).toString('base64url')}`);
 }
 server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname=127.0.0.1','--port='+port],{env,windowsHide:true,stdio:['ignore','pipe','pipe']});
 server.stdout?.on('data',b=>{logs+=b;});server.stderr?.on('data',b=>{logs+=b;});
 for(let n=0;;n++){try{await fetch(base,{signal:AbortSignal.timeout(700)});break;}catch{if(n>60||server.exitCode!==null)throw Error('Next startup failed: '+logs.slice(-12000));await new Promise(r=>setTimeout(r,150));}}
},180000);
afterAll(async()=>{
 controller?.stop();for(const c of clients){c.realtime.disconnect();await c.removeAllChannels();}
 server?.kill();
 if(originalEnabled!==undefined)sql(`update public.realtime_delivery_config set owner_enabled=${originalEnabled==='t'} where singleton`);
 // Only these generated fixtures, with evidence guards disabled for cleanup.
 sql(`begin;set local session_replication_role=replica;
 delete from public.outbox_events where aggregate_id in('${store}','${foreign}') or aggregate_id in(select id from public.orders where store_id='${store}');
 delete from public.order_events where store_id='${store}';delete from public.takeaway_requests where store_id='${store}';delete from public.payment_intents where store_id='${store}';
 delete from public.order_items where store_id='${store}';delete from public.order_requests where store_id='${store}';delete from public.orders where store_id='${store}';
 delete from public.operation_requests where store_id in('${store}','${foreign}');delete from public.menu_items where store_id='${store}';delete from public.menu_categories where store_id='${store}';
 delete from public.qr_codes where store_id='${store}';delete from public.owner_members where store_id in('${store}','${foreign}');delete from public.stores where id in('${store}','${foreign}');commit;`);
 for(const user of users)await admin.auth.admin.deleteUser(user);
},60000);

it('real private hint -> authorized HTTP snapshot; socket failure polls/recovery; disabled/auth and guest isolation',async()=>{
 expect((await api('/api/owner/realtime/authorization',undefined,'POST')).status).toBe(401);
 expect((await api('/api/owner/realtime/authorization',cookies[0],'POST','https://foreign.invalid')).status).toBe(403);
 expect((await api('/api/owner/realtime/authorization?topic=foreign',cookies[0],'POST')).status).toBe(400);
 const response=await api('/api/owner/realtime/authorization',cookies[0],'POST');expect(response.headers.get('cache-control')).toContain('no-store');
 const auth:OwnerRealtimeAuthorization=(await response.json()).data;if(!auth.enabled)throw Error('Publisher disabled');
 expect(auth.topic).toBe('owner:'+store);expect(auth.principalId).toBe(users[0]);expect('refreshToken' in auth).toBe(false);
 const other=(await(await api('/api/owner/realtime/authorization',cookies[1],'POST')).json()).data;expect(other.topic).toBe('owner:'+foreign);
 const ws=createClient(status.API_URL,status.ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false},accessToken:async()=>auth.accessToken});clients.push(ws);
 await ws.realtime.setAuth(auth.accessToken);
 let mode='connecting',channel:RealtimeChannel|undefined,fetches=0,snapshot={storeId:'',version:0};
 let transportState:((s:'live'|'reconnecting')=>void)|undefined;
 const pending:{version:number;at:number;transactionId:string;outboxId:string;latency?:number}[]=[];
 const received:{eventId:string;at:number;version:number}[]=[];
 const reads:{startedAt:number;finishedAt:number;version:number}[]=[];
 const transport:HintTransport={subscribe(onHint,onState){
  transportState=onState;
  channel=ws.channel(auth.topic,{config:{private:true}}).on('broadcast',{event:'invalidation'},e=>{
   const h=parseRealtimeHint(e.payload);
   if(h){received.push({eventId:h.eventId,at:Date.now(),version:h.version});onHint(h);}
  });
  channel.subscribe(s=>{if(s==='SUBSCRIBED')onState('live');else if(['CLOSED','CHANNEL_ERROR','TIMED_OUT'].includes(s))onState('reconnecting');});
  return()=>{if(channel)void ws.removeChannel(channel);};
 }};
 const fetchSnapshot=async(signal:AbortSignal)=>{
  const startedAt=Date.now();fetches++;const r=await fetch(base+'/api/owner/settings/ordering',{headers:{cookie:cookies[0]},signal});
  if(!r.ok)throw {status:r.status};
  const data=(await r.json()).data as {storeId:string;version:number};
  reads.push({startedAt,finishedAt:Date.now(),version:data.version});return data;
 };
 const applySnapshot=(s:typeof snapshot)=>{snapshot=s;for(const p of pending)if(p.latency===undefined&&s.version>=p.version)p.latency=Date.now()-p.at;};
 controller=new SnapshotController({fetchSnapshot,applySnapshot,onState:s=>{mode=s.mode;},transport,pollMs:6000});
 controller.start();await wait(()=>mode==='live'&&snapshot.storeId===store);
 const change=(actor=users[0])=>{
  const version=Number(sql(`select version from public.stores where id='${store}'`));
  const input=JSON.stringify({storeId:store,ownerId:actor,requestId:randomUUID(),expectedVersion:version,acceptingOrders:true});
  const written=JSON.parse(sql(`set role service_role;select jsonb_build_object('result',public.p6_ordering_execute('patch','${input}'),'writtenAt',clock_timestamp(),'transactionId',pg_current_xact_id()::text)`));
  const result=written.result;
  expect(result.error).toBeUndefined();
  const outboxId=sql(`select id from public.outbox_events where aggregate_id='${store}' and topic='store.updated' and version=${result.data.version}`);
  expect(outboxId).toMatch(/^[a-f0-9-]{36}$/);
  pending.push({version:result.data.version,at:Date.parse(written.writtenAt),transactionId:written.transactionId,outboxId});
 };
 // 20 events from real domain writer, not fabricated business notifications.
 const baselineFetches=fetches;
 for(let n=0;n<20;n++){change(users[2]);await new Promise(r=>setTimeout(r,25));}
 await wait(()=>pending.every(p=>p.latency!==undefined));
 await wait(()=>pending.every(p=>received.some(h=>h.eventId===p.outboxId)));
 // A snapshot may converge before the last hint. Wait for the real trailing
 // invalidation GET before claiming frame -> authorized read correlation.
 await wait(()=>pending.every(p=>{
  const hint=received.find(h=>h.eventId===p.outboxId);
  return hint&&reads.some(r=>r.startedAt>=hint.at&&r.version>=p.version);
 }));
 const live=[...pending.map(p=>p.latency!)].sort((a,b)=>a-b),liveFetches=fetches-baselineFetches;
 expect(liveFetches).toBeLessThan(20);expect(snapshot.storeId).toBe(store);
 const liveTrace=pending.map(p=>{
  const hint=received.find(h=>h.eventId===p.outboxId)!;
  const read=reads.find(r=>r.startedAt>=hint.at&&r.version>=p.version);
  expect(read).toBeDefined();
  const publication=JSON.parse(sql(`select jsonb_build_object('attempt',attempt_count,'publishedAt',published_at) from public.outbox_events where id='${p.outboxId}'`));
  expect(publication.attempt).toBe(1);expect(publication.publishedAt).toBeTruthy();
  return {transactionId:p.transactionId,outboxId:p.outboxId,type:'store.updated',version:p.version,...publication,
   topic:auth.topic,event:'invalidation',private:true,wsReceivedAt:hint.at,snapshotStartedAt:read!.startedAt,
   snapshotFinishedAt:read!.finishedAt,snapshotVersion:read!.version,eventToAppliedSnapshotMs:p.latency};
 });
 // Kill actual WS. The real HTTP scheduler must continue without another hint.
 await new Promise(r=>setTimeout(r,700));
 ws.realtime.disconnect();transportState?.('reconnecting');
 const beforeFallback=fetches,fallbackStart=pending.length;
 for(let n=0;n<20;n++){change();await new Promise(r=>setTimeout(r,25));}
 await wait(()=>fetches>beforeFallback&&pending.slice(fallbackStart).every(p=>p.latency!==undefined),10000);
 const fallback=pending.slice(fallbackStart).map(p=>p.latency!).sort((a,b)=>a-b);expect(mode).toBe('fallback');
 // Rejoin then force baseline through the same production controller callback.
 ws.realtime.connect();await wait(()=>mode==='live',12000);await wait(()=>snapshot.version>=pending.at(-1)!.version);
 controller.stop();
 // Two buyers share one QR; no token swap grants access to the other order.
 const buyers=[randomBytes(32).toString('base64url'),randomBytes(32).toString('base64url')],orders:string[]=[];
 for(const token of buyers){
  sql(`insert into public.guest_browser_contexts(token_hash) values('${hash(token)}')`);
  const command={qrCode:qr,clientRequestId:randomUUID(),menuRevision:sql(`select menu_revision from public.stores where id='${store}'`),items:[{menuItemId:item,quantity:1,optionIds:[],note:null}],note:null};
  const input={browserHash:hash(token),grantProof:hash('qr-guest-grant-v1:'+token),command,channelHash:hash('REALTIME_TEST_ONLY'),accountNumber:'12345678',configuredStoreId:store};
  const result=JSON.parse(sql(`set role service_role;select public.p4_checkout('${JSON.stringify(input)}')`));expect(result.error).toBeUndefined();orders.push(result.data.id);
 }
 const buyerCookie=buyers.map(t=>'__Host-qr_guest='+t);
 expect((await api('/api/public/orders/'+orders[0],buyerCookie[0])).status).toBe(200);
 expect((await api('/api/public/orders/'+orders[1],buyerCookie[0])).status).toBe(404);
 expect((await api('/api/public/orders/'+orders[0],buyerCookie[1])).status).toBe(404);
 expect((await api('/api/owner/realtime/authorization',buyerCookie[0],'POST')).status).toBe(401);
 sql('update public.realtime_delivery_config set owner_enabled=false where singleton');
 expect((await(await api('/api/owner/realtime/authorization',cookies[0],'POST')).json()).data).toEqual({enabled:false,reason:'DISABLED'});
 expect((await api('/api/owner/settings/ordering',cookies[0])).status).toBe(200);
 const report={environment:'Next production build + real local Auth/PostgreSQL17/Reatime + pg_cron; Node22',vus:2,
  cases:{nativeAuthorization:'PASS',privateHintToAuthorizedHttpSnapshot:'PASS',realWsKillFallbackAndRejoin:'PASS',twoTakeawayBrowserScopes:'PASS',disabledStillGetsSnapshot:'PASS'},
  benchmark:{eventsPerMode:20,errorRate:0,eventToSnapshotP50Ms:live[9],eventToSnapshotP95Ms:live[18],liveFetches,fallbackPollMs:6000,fallbackEventToSnapshotP50Ms:fallback[9],fallbackEventToSnapshotP95Ms:fallback[18],measurement:'Database writer timestamp to applied authorized HTTP snapshot; sequential burst per mode, correlated samples, not browser render/capacity'},
  notification:'No notification callback exists in controller; snapshot read cannot emit toast/voice',secretsInLogs:logs.includes(auth.accessToken)?'FAIL':'NONE'};
 expect(report.secretsInLogs).toBe('NONE');mkdirSync('docs/reports/evidence',{recursive:true});writeFileSync('docs/reports/evidence/REALTIME_I01_LOCAL_HTTP_SNAPSHOT.json',JSON.stringify(report,null,2)+'\n');
 const traceReport={environment:report.environment,scope:'Actual Node SDK private WebSocket and production controller/HTTP; no mounted browser or DOM timing',
  source:'Real p6_ordering_execute store.updated transactions; not fabricated outbox rows or order business events',
  samples:20,published:liveTrace.length,delivered:liveTrace.length,missing:0,
  duplicateFrames:received.filter(h=>liveTrace.some(t=>t.outboxId===h.eventId)).length-liveTrace.length,
  snapshotRequests:liveFetches,benchmark:report.benchmark,trace:liveTrace};
 writeFileSync('docs/reports/evidence/REALTIME_QA01_HTTP_TRACE.json',JSON.stringify(traceReport,null,2)+'\n');
},90000);
