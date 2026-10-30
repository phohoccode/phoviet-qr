import { createServer } from "node:http";
import { readFileSync, mkdirSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { hostname, tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import webpush from "web-push";
import { expect, it, vi } from "vitest";
import { sendWebPush } from "@/server/push/transport";
import { pushPayload } from "@/server/push/payload";
import type { PushSubscriptionInput } from "@/lib/validations/push";

it.skipIf(process.env.P01_LIVE_PROVIDER_TEST !== "true")("isolated real browser/provider transport, with no owner or production association", async () => {
  const startedAt = new Date().toISOString();
  const headless=process.env.P01_BROWSER_HEADED!=="true";
  const results: Array<Record<string, unknown>> = [];
  const vapid = webpush.generateVAPIDKeys();
  for (const [key, value] of Object.entries({ WEB_PUSH_ENABLED: "true", VAPID_PUBLIC_KEY: vapid.publicKey,
    VAPID_PRIVATE_KEY: vapid.privateKey, VAPID_SUBJECT: "https://phoviet.work", VAPID_KEY_ID: "p01-ephemeral-test" })) vi.stubEnv(key, value);
  const server = createServer((request, response) => {
    response.setHeader("Cache-Control", "no-store");
    if (request.url === "/sw.js") {
      response.setHeader("Content-Type", "application/javascript");
      response.setHeader("Service-Worker-Allowed", "/");
      response.end(readFileSync("public/sw.js"));
    } else {
      response.setHeader("Content-Type", "text/html");
      response.end("<!doctype html><title>P01 isolated temporary transport test</title>");
    }
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw Error("Local listener failed");
  const origin = `http://127.0.0.1:${address.port}`;
  try {
    for (const channel of ["chrome", "msedge"]) {
      let stage = "launch";
      const profile = mkdtempSync(join(tmpdir(), "p01-push-provider-"));
      // A regular disposable profile models a supported installed browser;
      // incognito contexts may disable PushManager provider registration.
      const context = await chromium.launchPersistentContext(profile, { channel, headless,
        ...(!headless?{args:["--start-minimized"]}:{}),
        ignoreDefaultArgs: ["--disable-background-networking"] });
      let subscriptionPage;
      try {
        await context.grantPermissions(["notifications"], { origin });
        subscriptionPage = await context.newPage();
        await subscriptionPage.goto(origin);
        stage = "subscribe";
        const subscription = await subscriptionPage.evaluate(async publicKey => {
          await navigator.serviceWorker.register("/sw.js", { scope: "/" });
          const registration = await navigator.serviceWorker.ready;
          const bytes = Uint8Array.from(atob(publicKey.replaceAll("-", "+").replaceAll("_", "/")), c => c.charCodeAt(0));
          let timer:ReturnType<typeof setTimeout>|undefined;
          try {
            const value = await Promise.race([registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes }),
              new Promise<never>((_resolve,reject)=>{timer=setTimeout(()=>reject(Error('P01_SUBSCRIBE_TIMEOUT')),15000);})]);
            return value.toJSON();
          } finally { clearTimeout(timer); }
        }, vapid.publicKey);
        stage = "send";
        const eventId = randomUUID();
        const result = await sendWebPush({ ...subscription, expirationTime: subscription.expirationTime ?? null } as PushSubscriptionInput,
          pushPayload(eventId, "test", new Date().toISOString()));
        if (result.status < 200 || result.status >= 300) {
          results.push({ browser: channel, result: "NOT VERIFIED", stage, providerStatus: result.status });
          continue;
        }
        stage = "observe";
        const deadline = Date.now() + 15000;
        let observed = false;
        while (Date.now() < deadline && !observed) {
          observed = await subscriptionPage.evaluate(async id => {
            const r = await navigator.serviceWorker.ready;
            return (await r.getNotifications()).some(n => n.tag === `phoviet:${id}`);
          }, eventId);
          if (!observed) await new Promise(resolve => setTimeout(resolve, 200));
        }
        results.push({ browser: channel, result: observed ? "TESTED" : "PARTIAL", stage,
          providerStatus: result.status, providerAccepted: true, notificationObserved: observed, osBannerVerified: false });
        if(observed){
          const control=await context.newPage();await control.goto('about:blank');await subscriptionPage.close();
          stage="closed-tab provider send";const closedId=randomUUID();
          const closedResult=await sendWebPush({...subscription,expirationTime:subscription.expirationTime??null} as PushSubscriptionInput,
            pushPayload(closedId,"test",new Date().toISOString()));
          const worker=context.serviceWorkers().find(w=>w.url()===origin+'/sw.js');
          expect(worker).toBeDefined();
          let closedObserved=false;const closedDeadline=Date.now()+15000;
          while(Date.now()<closedDeadline&&!closedObserved){
            closedObserved=await worker!.evaluate(async id=>{
              const registration=(globalThis as unknown as {registration:ServiceWorkerRegistration}).registration;
              return(await registration.getNotifications()).some(n=>n.tag===`phoviet:${id}`);
            },closedId);
            if(!closedObserved)await new Promise(resolve=>setTimeout(resolve,200));
          }
          const originTabsStillClosed=context.pages().every(p=>!p.url().startsWith(origin));
          results.push({browser:channel,result:closedObserved?"TESTED":"PARTIAL",stage,providerStatus:closedResult.status,
            allOriginTabsClosedAtSend:true,allOriginTabsClosedAtObservation:originTabsStillClosed,
            notificationObserved:closedObserved,osBannerVerified:false,debuggerAttached:true});
          expect(originTabsStillClosed).toBe(true);
          subscriptionPage=await context.newPage();await subscriptionPage.goto(origin);
        }
      } catch(error) {
        const message=error instanceof Error?error.message:"";
        const code=message.includes("push service not available")?"PUSH_SERVICE_UNAVAILABLE":
          message.includes("P01_SUBSCRIBE_TIMEOUT")?"SUBSCRIBE_TIMEOUT":
          message.includes("NotAllowedError")?"PERMISSION_NOT_ALLOWED":
          message.includes("AbortError")?"BROWSER_ABORT":
          message.includes("InvalidStateError")?"INVALID_BROWSER_STATE":"BROWSER_OR_PROVIDER_ERROR";
        results.push({ browser: channel, result: "NOT VERIFIED", stage,
          code, reason: "Browser/provider operation failed; endpoint, keys and raw browser logs suppressed" });
      } finally {
        try { await subscriptionPage?.evaluate(async () => {
          const r = await navigator.serviceWorker.getRegistration("/");
          for (const n of await r?.getNotifications() ?? []) n.close();
          await (await r?.pushManager.getSubscription())?.unsubscribe();
          await r?.unregister();
        }); } catch { /* Browser context teardown also removes its ephemeral profile. */ }
        await context.close();
        const target = resolve(profile);
        if (dirname(target) !== resolve(tmpdir()) || !basename(target).startsWith("p01-push-provider-")) throw Error("Unsafe temporary profile cleanup path");
        rmSync(target, { recursive: true, force: false, maxRetries: 5, retryDelay: 100 });
      }
    }
  } finally {
    server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
    vi.unstubAllEnvs();
    mkdirSync("docs/reports/evidence", { recursive: true });
    writeFileSync(`docs/reports/evidence/WEB_PUSH_P01_live-provider_${startedAt.replaceAll(/[:.]/g, "-")}.json`, JSON.stringify({
      startedAt, completedAt: new Date().toISOString(), host: hostname(), headless,
      scope: "Ephemeral local browser subscriptions and VAPID pair, no Auth/DB/production association", results,
    }, null, 2), { flag: "wx" });
    console.log(JSON.stringify({ results }));
  }
  expect(results.some(r => r.notificationObserved === true && r.allOriginTabsClosedAtObservation === true),
    "Closed-tab real provider notification observation remains unverified").toBe(true);
}, 150000);
