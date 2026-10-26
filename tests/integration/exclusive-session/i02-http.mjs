// I02 HTTP contract smoke. Local Supabase + real Next.js API, no mocks.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { chromium } from 'playwright';
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, resolve, dirname, basename } from 'node:path';

const status=JSON.parse(execFileSync(process.execPath,['node_modules/supabase/dist/supabase.js','status','-o','json'],{encoding:'utf8',stdio:['ignore','pipe','pipe']}));
assert.equal(status.API_URL,'http://127.0.0.1:15421');
const base='http://127.0.0.1:13025', args=['exec','-i','supabase_db_qr-ordering-p1c02-local','psql','-U','postgres','-d','postgres','-Atq','-v','ON_ERROR_STOP=1'];
const sql=q=>execFileSync('docker',args,{input:q,encoding:'utf8',stdio:['pipe','pipe','pipe'],windowsHide:true}).trim();
const db=createClient(status.API_URL,status.SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const store=randomUUID(),table=randomUUID(),category=randomUUID(),item=randomUUID(),qr=randomUUID().replaceAll('-','').slice(0,32),ownerEmail=`i02-${randomUUID()}@example.invalid`,ownerPassword=`Q!${randomUUID()}Aa9`;
const root=process.cwd(),appDir=mkdtempSync(join(dirname(root),'qr-i02-http-'));
let logs='';let ownerId,server,browser;let ownerPage;const guests=new Map(),evidence={target:'verified local Supabase loopback + isolated Next dev + Chromium API',startedAt:new Date().toISOString(),checks:[],result:'FAIL'}; const env={...process.env,NODE_ENV:'development',OWNER_BOOTSTRAP_ENABLED:'false',APP_ORIGIN:base,APP_BASE_URL:base,NEXT_PUBLIC_SUPABASE_URL:status.API_URL,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:status.PUBLISHABLE_KEY||status.ANON_KEY,SUPABASE_SERVICE_ROLE_KEY:status.SERVICE_ROLE_KEY,TABLE_SESSION_ENCRYPTION_KEYS:JSON.stringify({v1:randomBytes(32).toString('base64')}),TABLE_SESSION_ACTIVE_KEY_ID:'v1',TABLE_PIN_HMAC_KEYS:JSON.stringify({v1:randomBytes(32).toString('base64')}),TABLE_PIN_ACTIVE_HMAC_KEY_ID:'v1'};
const token=()=>{const t=randomBytes(32).toString('base64url');return {raw:t,cookie:`qr_guest=${t}`};};
async function request(path,{body,cookie,method=body===undefined?'GET':'POST',origin=base}={}){
 const page=guests.get(cookie)||ownerPage;const result=await page.evaluate(async({path,body,method,origin})=>{
  const started=performance.now();const r=await fetch(path,{method,credentials:'include',cache:'no-store',headers:{accept:'application/json','content-type':'application/json',...(origin?{origin}:{})},body:body===undefined?undefined:JSON.stringify(body)});
  return {status:r.status,payload:await r.json(),cache:r.headers.get('cache-control'),retryAfter:r.headers.get('retry-after'),ms:performance.now()-started};
 },{path,body,method,origin});
 assert.match(result.cache,/no-store/);evidence.checks.push({path:path.replace(qr,'[QR]').replace(/[a-f0-9-]{36}/g,'[ID]'),method,status:result.status,code:result.payload.error?.code||null,ms:Math.round(result.ms)});return result;
}
try {
 sql(`insert into public.stores(id,name)values('${store}','I02 HTTP');insert into public.dining_tables(id,store_id,label)values('${table}','${store}','I02');insert into public.qr_codes(store_id,type,table_id,public_code)values('${store}','table','${table}','${qr}');insert into public.menu_categories(id,store_id,name)values('${category}','${store}','M');insert into public.menu_items(id,store_id,category_id,name,price_vnd)values('${item}','${store}','${category}','Pho',30000);`);
 const user=await db.auth.admin.createUser({email:ownerEmail,password:ownerPassword,email_confirm:true});ownerId=user.data.user.id;sql(`insert into public.owner_members(store_id,auth_user_id)values('${store}','${ownerId}')`);
 const auth=createClient(status.API_URL,status.PUBLISHABLE_KEY||status.ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false}});const signed=await auth.auth.signInWithPassword({email:ownerEmail,password:ownerPassword});const ownerCookie=`sb-127-auth-token=base64-${Buffer.from(JSON.stringify(signed.data.session)).toString('base64url')}`;
 for(const name of ['src','public','docs/contracts','package.json','tsconfig.json','next.config.ts','postcss.config.mjs'])cpSync(join(root,name),join(appDir,name),{recursive:true});
 symlinkSync(join(root,'node_modules'),join(appDir,'node_modules'),process.platform==='win32'?'junction':'dir');
 server=spawn(process.execPath,[join(root,'node_modules/next/dist/bin/next'),'dev','--webpack','--hostname=127.0.0.1','--port=13025'],{cwd:appDir,env,windowsHide:true,stdio:['ignore','pipe','pipe']});
 server.stdout.on('data',b=>{logs+=b;});server.stderr.on('data',b=>{logs+=b;});
 for(let i=0;i<120;i++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,250));if(server.exitCode!==null)throw Error('Next exited');}
 browser=await chromium.launch({headless:true});evidence.chromiumVersion=browser.version();
 const ownerContext=await browser.newContext();await ownerContext.addCookies([{name:'sb-127-auth-token',value:ownerCookie.split('=').slice(1).join('='),url:base,httpOnly:true,sameSite:'Lax'}]);ownerPage=await ownerContext.newPage();await ownerPage.goto(base+'/api/health');
 let r=await request('/api/owner/settings/ordering',{cookie:ownerCookie});assert.equal(r.status,200);const settings=r.payload.data;assert.equal(settings.tableEntryMode,'PIN_REQUIRED');
 r=await request('/api/owner/settings/ordering',{method:'PATCH',cookie:ownerCookie,body:{requestId:randomUUID(),expectedVersion:settings.version,tableEntryMode:'QR_QUICK',reason:'I02 TET activation',acknowledgeRemoteQrRisk:true}});assert.equal(r.status,200);assert.equal(r.payload.data.tableEntryMode,'QR_QUICK');
 r=await request(`/api/owner/tables/${table}/sessions`,{cookie:ownerCookie,body:{requestId:randomUUID()}});assert.equal(r.status,201);const session=r.payload.data.session.id;const menuRevision=sql(`select menu_revision from public.stores where id='${store}'`);
 const a=token(),b=token();for(const guest of [a,b]){const context=await browser.newContext();await context.addCookies([{name:guest.cookie.split('=')[0],value:guest.cookie.split('=').slice(1).join('='),url:base,httpOnly:true,sameSite:'Lax'}]);const page=await context.newPage();await page.goto(base+'/api/health');guests.set(guest.cookie,page);}
 r=await request(`/api/public/qr/${qr}`,{cookie:a.cookie});assert.equal(r.status,200);assert.equal(r.payload.data.requiresSessionCode,false);assert.equal(r.payload.data.canAttemptFirstOrder,true);const cookie=(await guests.get(a.cookie).context().cookies()).find(c=>c.name==='qr_guest');assert.ok(cookie.httpOnly);assert.equal(cookie.sameSite,'Lax');assert.equal(cookie.path,'/');assert.equal(await guests.get(a.cookie).evaluate(()=>document.cookie.includes('qr_guest')),false);assert.equal(JSON.stringify(r.payload).includes(cookie.value),false);evidence.cookie={httpOnly:cookie.httpOnly,sameSite:cookie.sameSite,path:cookie.path,secure:cookie.secure};
 r=await request(`/api/public/qr/${qr}`,{cookie:b.cookie});assert.equal(r.status,200);assert.equal(r.payload.data.canAttemptFirstOrder,true);
 r=await request('/api/public/table-sessions/authorize',{cookie:a.cookie,body:{qrCode:qr}});assert.equal(r.status,200);assert.equal(r.payload.data.entryAuthorized,true);assert.equal(r.payload.data.isSessionHolder,false);assert.equal(r.payload.data.canReadOwnOrders,false);
 const order=()=>({qrCode:qr,clientRequestId:randomUUID(),menuRevision,items:[{menuItemId:item,quantity:1,optionIds:[],note:null}],note:null});
 r=await request('/api/public/orders',{cookie:a.cookie,body:order()});assert.equal(r.status,201);const orderId=r.payload.data.id;
 r=await request('/api/public/orders',{cookie:b.cookie,body:order()});assert.equal(r.status,409);assert.equal(r.payload.error.code,'TABLE_IN_USE');
 r=await request(`/api/public/qr/${qr}`,{cookie:a.cookie});assert.equal(r.payload.data.isSessionHolder,true);assert.equal(r.payload.data.canReadOwnOrders,true);
 sql(`update public.orders set status='completed' where id='${orderId}'`);
 r=await request(`/api/owner/table-sessions/${session}/bill`,{cookie:ownerCookie});assert.equal(r.status,200);let bill=r.payload.data;
 r=await request(`/api/owner/table-sessions/${session}/settle`,{cookie:ownerCookie,body:{action:'begin_checkout',requestId:randomUUID(),expectedVersion:bill.session.version,expectedBillVersion:bill.billVersion}});assert.equal(r.status,200);bill=r.payload.data.bill;
 r=await request(`/api/owner/table-sessions/${session}/settle`,{cookie:ownerCookie,body:{action:'confirm_received',requestId:randomUUID(),expectedVersion:bill.session.version,expectedBillVersion:bill.billVersion,paymentMethod:'cash',receivedConfirmed:true}});assert.equal(r.status,200);assert.equal(r.payload.data.bill.session.status,'checkout_pending');bill=r.payload.data.bill;
 r=await request(`/api/owner/table-sessions/${session}/settle`,{cookie:ownerCookie,body:{action:'close',requestId:randomUUID(),expectedVersion:bill.session.version,confirm:true}});assert.equal(r.status,200);assert.equal(r.payload.data.bill.session.status,'closed');
 r=await request(`/api/public/table-sessions/${session}/receipt`,{cookie:a.cookie});assert.equal(r.status,200);assert.equal(r.payload.data.kind,'paid_receipt');
 r=await request(`/api/public/table-sessions/${session}/receipt`,{cookie:b.cookie});assert.equal(r.status,403);assert.equal(r.payload.error.code,'RECEIPT_ACCESS_DENIED');
 evidence.result='PASS';console.log(JSON.stringify({verdict:'PASS',cases:['owner mode persistence','QR Quick zero PIN','atomic A/B claim','holder refresh','paid remains checkout_pending','explicit close','receipt isolation'],target:'local Supabase loopback + Next dev HTTP',sessionId:session}));
} catch(error){evidence.error=error.message;process.exitCode=1;console.error(error.message); const sensitive=[...Object.values(env).filter(v=>typeof v==='string'&&v.length>20),ownerEmail,ownerPassword];let safe=logs;for(const v of sensitive)safe=safe.replaceAll(v,'[REDACTED]');console.error(safe.slice(-7000));} finally {
 if(browser)await browser.close();if(server){server.kill();}
 // Synthetic audit/order evidence remains intact. Pause only this test store.
 try{sql(`update public.stores set accepting_orders=false where id='${store}'`);}catch{}
 if(ownerId)await db.auth.admin.deleteUser(ownerId).catch(()=>{});

 if(dirname(resolve(appDir))!==dirname(resolve(root))||!basename(appDir).startsWith('qr-i02-http-'))throw Error('Unsafe test directory cleanup');
 try{rmSync(appDir,{recursive:true,force:true});}catch{evidence.cleanup='Temporary app directory in use; preserved';}
 evidence.finishedAt=new Date().toISOString();evidence.exitCode=process.exitCode||0;mkdirSync('docs/reports/evidence',{recursive:true});writeFileSync('docs/reports/evidence/TET_QR_QUICK_EXCLUSIVE_I02_BROWSER_API.json',JSON.stringify(evidence,null,2));
}
