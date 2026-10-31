import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { mkdirSync,writeFileSync } from 'node:fs';
import { fixture } from './lib/owner-orders-p02-fixtures.mjs';

// Existing .next production build; real local Auth cookies and owner route chain.
const f=await fixture(3),foreign=await fixture(0),probe=createServer();
probe.listen(0,'127.0.0.1');await once(probe,'listening');const port=probe.address().port;await new Promise(done=>probe.close(done));
const base=`http://127.0.0.1:${port}`;
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname=127.0.0.1',`--port=${port}`],{
 windowsHide:true,stdio:['ignore','pipe','pipe'],env:{...process.env,NODE_ENV:'production',OWNER_BOOTSTRAP_ENABLED:'false',APP_ORIGIN:base,NEXT_PUBLIC_SUPABASE_URL:f.status.API_URL,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:f.status.ANON_KEY,SUPABASE_SERVICE_ROLE_KEY:f.status.SERVICE_ROLE_KEY},
});server.stdout.resume();server.stderr.resume();
const cases=[];
const request=async(path,body,cookie=f.cookie,origin=base)=>{
 const response=await fetch(base+path,{method:body?'POST':'GET',headers:{cookie,origin,...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15000)});
 return {status:response.status,cache:response.headers.get('cache-control'),body:await response.json()};
};
try {
 for(let i=0;;i++){try{await fetch(base+'/api/health',{signal:AbortSignal.timeout(500)});break;}catch{if(i>100||server.exitCode!==null)throw Error('C01 production startup failed');await new Promise(r=>setTimeout(r,100));}}
 const page=await request('/api/owner/orders?view=queue&type=dine_in');assert.equal(page.status,200);const order=page.body.data.orders[0];
 const detail=await request('/api/owner/orders?orderId='+order.id);assert.equal(detail.body.data.detail.cancellation.canCancel,true);cases.push('owner-selected-detail-eligibility');
 const url='/api/owner/orders/'+order.id+'/cancel',command={requestId:randomUUID(),expectedVersion:order.version,reasonCode:'ORDER_MISTAKE',note:'Local production HTTP fixture',acknowledgePreparation:true};
 assert.equal((await request(url,command,'')).status,401);cases.push('anonymous-401');
 assert.equal((await request(url,command,foreign.cookie)).status,404);cases.push('cross-store-404');
 assert.equal((await request(url,command,f.cookie,'https://foreign.invalid')).status,403);cases.push('cross-origin-403');
 assert.equal((await request(url,{...command,storeId:f.store})).status,400);cases.push('spoofed-store-400');
 const before=await request('/api/owner/table-sessions/'+f.session+'/bill');assert.equal(before.status,200);
 const result=await request(url,command);assert.equal(result.status,200);assert.equal(result.cache,'private, no-store');assert.equal(result.body.data.order.status,'cancelled');
 assert.equal(result.body.data.order.ticketNo,order.ticketNo);assert.equal(result.body.data.order.cancellation.record.eventId,result.body.data.cancellation.eventId);cases.push('cancel-success-original-ticket-audit-private-cache');
 assert.deepEqual((await request(url,command)).body,result.body);cases.push('same-key-replay');
 const conflict=await request(url,{...command,requestId:randomUUID()});assert.equal(conflict.status,409);assert.equal(conflict.body.error.code,'ORDER_ALREADY_CANCELLED');cases.push('different-key-conflict');
 const after=await request('/api/owner/table-sessions/'+f.session+'/bill');assert.equal(after.body.data.totalVnd,before.body.data.totalVnd-order.totalVnd);assert.equal(after.body.data.session.status,'open');cases.push('canonical-bill-recomputed-session-retained');
 const history=await request('/api/owner/orders?view=history&orderId='+order.id);assert.equal(history.body.data.detail.cancellation.record.eventId,result.body.data.cancellation.eventId);assert(history.body.data.orders.some(o=>o.id===order.id));cases.push('owner-history-queryable-record');
 mkdirSync('docs/reports/evidence',{recursive:true});writeFileSync('docs/reports/evidence/ORDER_CANCELLATION_C01_HTTP.json',JSON.stringify({result:'PASS',environment:'local Next production build + real Supabase Auth/membership/PostgREST',cases},null,2)+'\n');
 console.log(JSON.stringify({result:'PASS',cases:cases.length}));
}finally{
 server.kill();await once(server,'exit');await f.cleanup();await foreign.cleanup();
}
