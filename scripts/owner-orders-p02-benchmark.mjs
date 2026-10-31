import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { fixture, sql } from './lib/owner-orders-p02-fixtures.mjs';

const phase = process.argv[2]; assert(['before','after'].includes(phase));
const f = await fixture(501);
const probe=createServer();probe.listen(0,'127.0.0.1');await once(probe,'listening');const port=probe.address().port;await new Promise(done=>probe.close(done));
const base=`http://127.0.0.1:${port}`;
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname=127.0.0.1',`--port=${port}`],{windowsHide:true,stdio:['ignore','pipe','pipe'],env:{...process.env,NODE_ENV:'production',OWNER_BOOTSTRAP_ENABLED:'false',APP_ORIGIN:base,NEXT_PUBLIC_SUPABASE_URL:f.status.API_URL,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:f.status.ANON_KEY,SUPABASE_SERVICE_ROLE_KEY:f.status.SERVICE_ROLE_KEY}});
server.stdout.resume();server.stderr.resume();
const stats=values=>{const a=[...values].sort((a,b)=>a-b);return {n:a.length,p50:a[Math.ceil(a.length*.5)-1],p95:a.length>=20?a[Math.ceil(a.length*.95)-1]:null,min:a[0],max:a.at(-1)};};
const samples=[];
async function request(query,body,delayMs=0) {
 const at=performance.now();if(delayMs)await new Promise(done=>setTimeout(done,delayMs));
 const response=await fetch(base+'/api/owner/orders'+(body?'/sync':query),{method:body?'POST':'GET',headers:{cookie:f.cookie,origin:base,...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15000)});
 const raw=await response.text();assert.equal(response.status,200,`Unexpected status ${response.status}`);const data=JSON.parse(raw).data;
 return {data,ms:Math.round((performance.now()-at)*100)/100,bytes:Buffer.byteLength(raw)};
}
const report={phase,node:process.version,app:'local Next production build',fixture:'501 orders per view (1503 total); mixed types/states; timestamp ties',methodology:'Real Auth + HTTP + PostgreSQL; uncompressed JSON response bytes; n=20 initial per view, n=3 successive-page chain, n=5 count-as-limit1; p95 only for n>=20. No external provider. Slow-network delay is simulated client latency, not a mobile-device measurement.',samples};
try {
 for(let i=0;;i++){try{await fetch(base,{signal:AbortSignal.timeout(500)});break;}catch{if(i>100||server.exitCode!==null)throw Error('Production startup failed');await new Promise(r=>setTimeout(r,100));}}
 for(const view of ['queue','history','exceptions']) {
  const initial=[];
  for(let n=0;n<20;n++) initial.push(await request(`?view=${view}&limit=50`));
  samples.push({view,operation:'initial',latencyMs:stats(initial.map(s=>s.ms)),bytes:stats(initial.map(s=>s.bytes)),rows:initial[0].data.orders.length,total:initial[0].data.total??null});
  const chain=[];let cursor;const ids=[];const known={};let endCursor;
  for(let n=0;n<3;n++){const r=await request(`?view=${view}&limit=50${cursor?'&cursor='+encodeURIComponent(cursor):''}`);chain.push(r);ids.push(...r.data.orders.map(o=>o.id));Object.assign(known,r.data.rowRevisions);cursor=r.data.nextCursor;endCursor=r.data.endCursor;}
  assert.equal(new Set(ids).size,150);
  samples.push({view,operation:'three-page-chain',latencyMs:stats(chain.map(s=>s.ms)),bytes:stats(chain.map(s=>s.bytes)),uniqueLoaded:ids.length});
  if(phase==='after') {
   const steady=[];const body={view,endCursor,known:Object.entries(known)};
   for(let n=0;n<5;n++) steady.push(await request('',body));
   samples.push({view,operation:'unchanged-window-sync-150',latencyMs:stats(steady.map(s=>s.ms)),bytes:stats(steady.map(s=>s.bytes)),summaries:steady[0].data.orders.length});
   const changed=ids.slice(55,75);
   // A guarded update advances version/updated_at for every selected summary;
   // no invalid lifecycle transitions or payment gateway calls are introduced.
   sql(`update public.orders set updated_at=clock_timestamp() where id in('${changed.join("','")}');`);
   const burst=await request('',body);assert.equal(burst.data.orders.length,20);
   samples.push({view,operation:'20-row-update-sync',ms:burst.ms,bytes:burst.bytes,summaries:burst.data.orders.length});
   const delayed=await request('',body,400);assert.equal(delayed.data.total,501);assert.equal(delayed.data.orders.length,20);
   samples.push({view,operation:'simulated-400ms-client-latency-sync',ms:delayed.ms,bytes:delayed.bytes,summaries:delayed.data.orders.length,delayMs:400});
  } else {
   const refresh=await request(`?view=${view}&limit=50`);samples.push({view,operation:'refresh-150-loaded',ms:refresh.ms,bytes:refresh.bytes,returned:refresh.data.orders.length,retainedByOldHook:50});
  }
 }
 const count=[];for(let n=0;n<5;n++)count.push(await request('?view=history&limit=1'));
 samples.push({operation:'count-via-list-limit1',latencyMs:stats(count.map(s=>s.ms)),bytes:stats(count.map(s=>s.bytes)),total:count[0].data.total??null});
 report.plan=JSON.parse(sql(`explain(analyze,buffers,format json) select id from public.orders where store_id='${f.store}' and status in('completed','cancelled') order by created_at desc,id desc limit 51;`));
 report.result='PASS';
} finally {
 server.kill();await once(server,'exit');await f.cleanup();
 mkdirSync('docs/reports/evidence',{recursive:true});writeFileSync(`docs/reports/evidence/OWNER_ORDERS_P02_${phase.toUpperCase()}.json`,JSON.stringify(report,null,2)+'\n');
}
console.log(JSON.stringify({phase,result:report.result,samples:samples.length}));
