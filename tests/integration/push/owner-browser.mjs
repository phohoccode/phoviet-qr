import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import { hostname, tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { chromium } from 'playwright';
import webpush from 'web-push';

const startedAt=new Date().toISOString(),root=process.cwd(),cases=[];
const status=JSON.parse(execFileSync(process.execPath,['node_modules/supabase/dist/supabase.js','status','-o','json'],{encoding:'utf8',stdio:['ignore','pipe','pipe'],windowsHide:true}));
assert.equal(status.API_URL,'http://127.0.0.1:15421');
const sql=input=>execFileSync('docker',['exec','-i','supabase_db_qr-ordering-p1c02-local','psql','-U','postgres','-d','postgres','-Atq','-v','ON_ERROR_STOP=1'],{input,encoding:'utf8',stdio:['pipe','pipe','pipe'],windowsHide:true}).trim();
const admin=createClient(status.API_URL,status.SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const port=await new Promise(resolve=>{const s=createServer();s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));});});
const origin=`http://127.0.0.1:${port}`,store=randomUUID(),vapid=webpush.generateVAPIDKeys(),dispatchSecret=randomBytes(32).toString('base64url');
const ring=()=>JSON.stringify({v1:randomBytes(32).toString('base64')});
const env={...process.env,NODE_ENV:'production',OWNER_BOOTSTRAP_ENABLED:'false',NEXT_PUBLIC_SUPABASE_URL:status.API_URL,
 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:status.PUBLISHABLE_KEY||status.ANON_KEY,SUPABASE_SERVICE_ROLE_KEY:status.SERVICE_ROLE_KEY,
 APP_ORIGIN:origin,APP_BASE_URL:origin,WEB_PUSH_ENABLED:'true',VAPID_PUBLIC_KEY:vapid.publicKey,VAPID_PRIVATE_KEY:vapid.privateKey,
 VAPID_SUBJECT:'https://phoviet.work',VAPID_KEY_ID:'v1',WEB_PUSH_ENCRYPTION_KEYS:ring(),WEB_PUSH_ACTIVE_ENCRYPTION_KEY_ID:'v1',WEB_PUSH_DISPATCH_SECRET:dispatchSecret,
 TABLE_SESSION_ENCRYPTION_KEYS:ring(),TABLE_SESSION_ACTIVE_KEY_ID:'v1',TABLE_PIN_HMAC_KEYS:ring(),TABLE_PIN_ACTIVE_HMAC_KEY_ID:'v1',
 PICKUP_ENCRYPTION_KEYS:ring(),PICKUP_ACTIVE_ENCRYPTION_KEY_ID:'v1',PICKUP_HMAC_KEYS:ring(),PICKUP_ACTIVE_HMAC_KEY_ID:'v1',
 PAYOS_CLIENT_ID:'P01_TEST_ONLY',PAYOS_API_KEY:'P01_TEST_ONLY',PAYOS_CHECKSUM_KEY:'P01_TEST_ONLY',PAYOS_STORE_ID:store,PAYOS_ACCOUNT_NUMBER:'12345678',
 PAYMENT_RETURN_ORIGIN:origin,OWNER_TAKEAWAY_QUICK_PIN_ENABLED:'false',OWNER_REALTIME_ENABLED:'false'};
mkdirSync(join(root,'tmp'),{recursive:true});const appDir=mkdtempSync(join(root,'tmp','p01-owner-browser-'));
const profile=mkdtempSync(join(tmpdir(),'p01-push-owner-'));
let app,context,userId,phase='setup',exitCode=0;
async function waitFor(fn,ms=30000){const deadline=Date.now()+ms;while(Date.now()<deadline){try{const v=await fn();if(v)return v;}catch{}await new Promise(r=>setTimeout(r,200));}throw Error('P01_WAIT_TIMEOUT');}
function record(name){cases.push({name,result:'TESTED'});}
const authenticatedApi=async(path,secret=false)=>{const r=await fetch(origin+path,{method:secret?'POST':'GET',headers:secret?{authorization:`Bearer ${dispatchSecret}`}:{}});return{status:r.status,json:await r.json().catch(()=>null)};};
try{
 phase='isolated build';
 for(const p of ['src','public','docs/contracts','package.json','tsconfig.json','next.config.ts','postcss.config.mjs'])cpSync(join(root,p),join(appDir,p),{recursive:true});
 symlinkSync(join(root,'node_modules'),join(appDir,'node_modules'),'junction');
 await new Promise((resolve,reject)=>{const child=spawn(process.execPath,[join(root,'node_modules/next/dist/bin/next'),'build'],{cwd:appDir,env,windowsHide:true,stdio:'ignore'});child.once('error',reject);child.once('exit',code=>code===0?resolve():reject(Error('P01_BUILD_FAILED')));});
 phase='local Auth fixture';sql(`insert into public.stores(id,name) values('${store}','P01 disposable owner browser')`);
 const email=`p01-${randomUUID()}@example.invalid`,password=randomUUID()+'aA!9';
 const created=await admin.auth.admin.createUser({email,password,email_confirm:true});assert.equal(created.error,null);userId=created.data.user.id;
 sql(`insert into public.owner_members(store_id,auth_user_id) values('${store}','${userId}')`);
 const auth=createClient(status.API_URL,status.ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
 const signed=await auth.auth.signInWithPassword({email,password});assert.equal(signed.error,null);
 const cookie=`base64-${Buffer.from(JSON.stringify(signed.data.session)).toString('base64url')}`;
 app=spawn(process.execPath,[join(root,'node_modules/next/dist/bin/next'),'start','--hostname=127.0.0.1',`--port=${port}`],{cwd:appDir,env,windowsHide:true,stdio:'ignore'});
 await waitFor(async()=>{try{return(await fetch(origin+'/api/health')).ok;}catch{return false;}});
 phase='guest and method authorization';assert.equal((await authenticatedApi('/api/owner/push/config')).status,401);
 assert.equal((await authenticatedApi('/api/internal/push/dispatch')).status,405);
 record('guest push API cannot read owner config');
 phase='regular Edge profile and owner UI';
 context=await chromium.launchPersistentContext(profile,{channel:'msedge',headless:false,args:['--start-minimized'],ignoreDefaultArgs:['--disable-background-networking']});
 await context.grantPermissions(['notifications'],{origin});
 await context.addCookies([{name:'sb-127-auth-token',value:cookie,url:origin,httpOnly:false,sameSite:'Lax'}]);
 let page=await context.newPage();await page.goto(origin+'/dashboard');
 await page.getByRole('button',{name:'Cài đặt',exact:true}).click();
 const card=page.getByTestId('owner-web-push-card');await card.waitFor();
 phase='UI register -> authenticated API';
 const post=page.waitForResponse(r=>r.url().endsWith('/api/owner/push/subscriptions')&&r.request().method()==='POST',{timeout:30000}).catch(()=>null);
 await card.getByRole('button',{name:'Bật thông báo trên thiết bị này',exact:true}).click();
 const postResponse=await post;assert.ok(postResponse);assert.equal(postResponse.status(),200);await card.getByTestId('push-status-badge-active').waitFor();
 const device=await page.evaluate(async()=>{const r=await fetch('/api/owner/push/subscriptions/me');return{status:r.status,body:await r.json()};});
 assert.equal(device.status,200);assert.equal(device.body.data.status,'active');
 assert.equal(sql(`select count(*) from public.owner_push_subscriptions where store_id='${store}' and subscription_ciphertext is not null and status='active'`),'1');
 assert.equal(JSON.stringify(device.body).includes('endpoint'),false);record('owner UI enable stores encrypted scoped subscription through real API/Auth');
 phase='UI queue test';const testResponse=page.waitForResponse(r=>r.url().endsWith('/api/owner/push/test')&&r.request().method()==='POST').catch(()=>null);
 await card.getByRole('button',{name:'Gửi thông báo thử nghiệm',exact:true}).click();const tested=await testResponse;assert.ok(tested);
 assert.equal(tested.status(),200);const eventId=(await tested.json()).data.eventId;assert.match(eventId,/^[0-9a-f-]{36}$/);
 const worker=await waitFor(()=>context.serviceWorkers().find(w=>w.url()===origin+'/sw.js'));
 const control=await context.newPage();await control.goto('about:blank');
 for(const p of context.pages())if(p.url().startsWith(origin))await p.close();
 assert.ok(context.pages().every(p=>!p.url().startsWith(origin)));
 phase='authenticated dispatcher -> provider with origin tabs closed';const dispatch=await authenticatedApi('/api/internal/push/dispatch',true);
 assert.equal(dispatch.status,200);assert.ok(dispatch.json.data.providerAccepted>=1);
 await waitFor(()=>worker.evaluate(async id=>(await self.registration.getNotifications()).some(n=>n.tag===`phoviet:${id}`),eventId));
 assert.ok(context.pages().every(p=>!p.url().startsWith(origin)));record('real protected dispatcher/provider notification observed with all origin tabs closed; debugger attached');
 phase='reload and device disable';page=await context.newPage();await page.goto(origin+'/dashboard');
 await page.getByRole('button',{name:'Cài đặt',exact:true}).click();const reopened=page.getByTestId('owner-web-push-card');
 await reopened.getByTestId('push-status-badge-active').waitFor();record('owner UI reload reconciles server and real browser subscription active');
 const removed=page.waitForResponse(r=>r.url().endsWith('/api/owner/push/subscriptions')&&r.request().method()==='DELETE').catch(()=>null);
 await reopened.getByRole('button',{name:'Tắt thông báo trên thiết bị này',exact:true}).click();const removedResponse=await removed;assert.ok(removedResponse);assert.equal(removedResponse.status(),200);
 await reopened.getByTestId('push-status-badge-default').waitFor();
 assert.equal(sql(`select count(*) from public.owner_push_subscriptions where store_id='${store}' and status='revoked' and subscription_ciphertext is null`),'1');
 assert.equal(await page.evaluate(async()=>!!(await(await navigator.serviceWorker.ready).pushManager.getSubscription())),false);
 record('explicit disable removes only current association and unsubscribes actual browser');
}catch(error){exitCode=1;cases.push({name:phase,result:'FAIL',failure:error?.code==='ERR_ASSERTION'?'assertion':error?.message==='P01_WAIT_TIMEOUT'?'timeout':'operation',detail:'Raw errors, endpoints, keys and Auth cookies suppressed'});}
finally{
 await context?.close();
 if(app){app.kill();await new Promise(resolve=>app.exitCode!==null?resolve():app.once('exit',resolve));}
 sql(`begin;delete from public.push_notification_deliveries where event_id in(select event_id from public.push_events where store_id='${store}');delete from public.push_events where store_id='${store}';delete from public.owner_push_subscriptions where store_id='${store}';delete from public.owner_members where store_id='${store}';delete from public.stores where id='${store}';commit;`);
 if(userId)await admin.auth.admin.deleteUser(userId);
 for(const [target,parent,prefix]of[[appDir,join(root,'tmp'),'p01-owner-browser-'],[profile,tmpdir(),'p01-push-owner-']]){
  const absolute=resolve(target);if(dirname(absolute)!==resolve(parent)||!basename(absolute).startsWith(prefix))throw Error('Unsafe disposable fixture cleanup path');rmSync(absolute,{recursive:true,force:false,maxRetries:5,retryDelay:100});
 }
 const file=`docs/reports/evidence/WEB_PUSH_P01_owner-browser_${startedAt.replaceAll(/[:.]/g,'-')}.json`;
 mkdirSync('docs/reports/evidence',{recursive:true});writeFileSync(file,JSON.stringify({startedAt,completedAt:new Date().toISOString(),host:hostname(),exitCode,scope:'isolated local Next/Auth/Postgres + ephemeral Edge provider; no hosted DB/production mutation',permissionGrantedByAutomation:true,osBannerVerified:false,nativeNotificationClickVerified:false,cases},null,2),{flag:'wx'});
 console.log(JSON.stringify({cases,evidence:file}));process.exitCode=exitCode;
}
