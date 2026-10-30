import { spawn, execFileSync } from 'node:child_process';
import { createServer } from 'node:net';
import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { hostname, tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const startedAt=new Date().toISOString(), results=[];
const headless=process.env.P01_BROWSER_HEADED!=='true';
const status=JSON.parse(execFileSync(process.execPath,['node_modules/supabase/dist/supabase.js','status','-o','json'],{encoding:'utf8',stdio:['ignore','pipe','pipe']}));
assert.equal(status.API_URL,'http://127.0.0.1:15421');
const port=await new Promise(resolve=>{const s=createServer();s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));});});
const origin=`http://127.0.0.1:${port}`;
const env={...process.env,NODE_ENV:'production',NEXT_PUBLIC_SUPABASE_URL:status.API_URL,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:status.PUBLISHABLE_KEY||status.ANON_KEY,SUPABASE_SERVICE_ROLE_KEY:status.SERVICE_ROLE_KEY,APP_ORIGIN:origin,APP_BASE_URL:origin,WEB_PUSH_ENABLED:'false'};
const app=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname=127.0.0.1',`--port=${port}`],{env,windowsHide:true,stdio:'ignore'});
const waitFor=async(fn,ms=15000)=>{const until=Date.now()+ms;while(Date.now()<until){try{const result=await fn();if(result)return result;}catch{}await new Promise(r=>setTimeout(r,100));}throw Error('Observation timed out');};
let exitCode=0;
try{
 await waitFor(async()=>{const r=await fetch(origin+'/api/health');return r.ok;});
 const sw=await fetch(origin+'/sw.js');assert.equal(sw.status,200);assert.match(sw.headers.get('content-type'),/javascript/);assert.match(sw.headers.get('cache-control'),/no-store/);assert.equal(sw.headers.get('service-worker-allowed'),'/');
 const manifest=await(await fetch(origin+'/site.webmanifest')).json();assert.equal(manifest.scope,'/');assert.equal(manifest.start_url,'/dashboard');
 results.push({case:'local HTTP SW MIME/no-store/scope and manifest',result:'TESTED'});
 for(const channel of ['chrome','msedge']){
  let browser, context, page, profile, stage='launch';
  try{
   profile=mkdtempSync(join(tmpdir(),'p01-push-browser-'));
   context=await chromium.launchPersistentContext(profile,{channel,headless,...(!headless?{args:['--start-minimized']}: {})});browser=context.browser();await context.grantPermissions(['notifications'],{origin});
   stage='open local login';page=await context.newPage();await page.goto(origin+'/login');
   const cdp=await context.newCDPSession(page);let registrationId;
   cdp.on('ServiceWorker.workerRegistrationUpdated',({registrations})=>{for(const r of registrations)if(r.scopeURL===origin+'/')registrationId=r.registrationId;});
   await cdp.send('ServiceWorker.enable');
   stage='register SW';const scope=await page.evaluate(async()=>{const r=await navigator.serviceWorker.register('/sw.js',{scope:'/',updateViaCache:'none'});const ready=await navigator.serviceWorker.ready;await new Promise((resolve,reject)=>{const worker=ready.active;if(!worker)return reject(Error('No active worker'));if(worker.state==='activated')return resolve();worker.addEventListener('statechange',()=>{if(worker.state==='activated')resolve();else if(worker.state==='redundant')reject(Error('Worker redundant'));});});return r.scope;});assert.equal(scope,origin+'/');await waitFor(()=>registrationId);
   const worker=await waitFor(()=>context.serviceWorkers().find(w=>w.url()===origin+'/sw.js'));
   await worker.evaluate(()=>{
    self.__p01Smoke={pushSeen:0,showAttempts:0,showCompleted:0,showFailure:null,permission:Notification.permission};
    self.addEventListener('push',()=>{self.__p01Smoke.pushSeen++;});
    const original=self.registration.showNotification.bind(self.registration);
    self.registration.showNotification=async(...args)=>{self.__p01Smoke.showAttempts++;try{const value=await original(...args);self.__p01Smoke.showCompleted++;return value;}catch(error){self.__p01Smoke.showFailure=error?.name||'Error';throw error;}};
   });
   const eventId=randomUUID(),message=JSON.stringify({v:1,eventId,type:'cash_requested',url:'https://evil.invalid',title:'PAID attacker'});
   stage='inject push';await cdp.send('ServiceWorker.deliverPushMessage',{origin,registrationId,data:message});
   const notifications=()=>page.evaluate(async()=>{const r=await navigator.serviceWorker.ready;return(await r.getNotifications()).map(n=>({title:n.title,tag:n.tag,body:n.body,url:n.data.url}));});
   stage='observe fixed notification';let notices=await waitFor(async()=>{const n=await notifications();return n.some(x=>x.tag===`phoviet:${eventId}`)?n:null;});assert.equal(notices.find(n=>n.tag===`phoviet:${eventId}`).title,'Phở Việt · Chờ thu tiền');assert.equal(notices.find(n=>n.tag===`phoviet:${eventId}`).url,'/dashboard?tab=orders');
   stage='same-tag dedupe';await cdp.send('ServiceWorker.deliverPushMessage',{origin,registrationId,data:message});await new Promise(r=>setTimeout(r,300));notices=await notifications();assert.equal(notices.filter(n=>n.tag===`phoviet:${eventId}`).length,1);
   results.push({browser:channel,case:'real SW registration, DevTools-injected push, defensive visible notification and same-tag replacement',result:'TESTED',providerDelivery:false});
   stage='closed origin tabs';const control=await context.newPage();await control.goto('about:blank');const detached=await context.newCDPSession(control);await detached.send('ServiceWorker.enable');await page.close();
   const closedEvent=randomUUID();await detached.send('ServiceWorker.deliverPushMessage',{origin,registrationId,data:JSON.stringify({v:1,eventId:closedEvent,type:'test'})});
   page=await context.newPage();await page.goto(origin+'/login');await waitFor(async()=>{const n=await notifications();return n.some(x=>x.tag===`phoviet:${closedEvent}`);});
   results.push({browser:channel,case:'all origin tabs closed, injected push retained as browser notification then observable on reopen',result:'TESTED',providerDelivery:false,osBannerVerified:false});
   await context.clearPermissions();await context.grantPermissions([],{origin});
   results.push({browser:channel,case:'manual OS banner/sound, real provider, offline, DND, native notification click',result:'NOT VERIFIED'});
   await context.close();
  }catch(error){
   exitCode=1;let diagnostics;
   try{const worker=context.serviceWorkers().find(w=>w.url()===origin+'/sw.js');diagnostics={version:browser.version(),worker:await worker?.evaluate(()=>self.__p01Smoke),page:await page.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration('/');return{permission:Notification.permission,state:r?.active?.state,notifications:r?(await r.getNotifications()).length:0};})};}catch{/* Diagnostics must not mask the original failure. */}
   results.push({browser:channel,case:'browser SW smoke',result:'FAIL',stage,failure:error?.name === 'AssertionError' ? 'assertion' : error?.message === 'Observation timed out' ? 'timeout' : 'browser operation',diagnostics,detail:'No credentials or browser logs persisted'});
  }finally{
   await context?.close();await browser?.close();
   if(profile){const target=resolve(profile);if(dirname(target)!==resolve(tmpdir())||!basename(target).startsWith('p01-push-browser-'))throw Error('Unsafe temporary profile cleanup path');rmSync(target,{recursive:true,force:false,maxRetries:5,retryDelay:100});}
  }
 }
}catch{exitCode=1;results.push({case:'local app/SW smoke',result:'FAIL'});}finally{
 app.kill();mkdirSync('docs/reports/evidence',{recursive:true});const file=`docs/reports/evidence/WEB_PUSH_P01_browser_${startedAt.replaceAll(/[:.]/g,'-')}.json`;
 writeFileSync(file,JSON.stringify({startedAt,completedAt:new Date().toISOString(),host:hostname(),headless,originScope:'ephemeral local app only',injection:'CDP ServiceWorker.deliverPushMessage bypasses push provider; no claim of live delivery',results},null,2),{flag:'wx'});
 process.stdout.write(JSON.stringify({results,evidence:file})+'\n');process.exitCode=exitCode;
}
