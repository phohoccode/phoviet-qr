import { createECDH, randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { beforeEach, expect, it, vi } from "vitest";
import { endpointUrl, publicAddress, validateSubscription } from "@/server/push/subscription";
import { sealSubscription, openSubscription } from "@/server/push/crypto";
import { pushConfig } from "@/server/push/config";
import { pushPayload } from "@/server/push/payload";
import { deliveryOutcome, verifyPushDispatchSecret } from "@/server/push/dispatcher";
import { retryAfterSeconds } from "@/server/push/transport";
import { pushSubscribeInput, pushPreferencePatch } from "@/lib/validations/push";
import { PUSH_EVENT_TYPES } from "@/types/contracts/push";

function fixture() { const ec=createECDH("prime256v1"); ec.generateKeys(); return { endpoint:"https://fcm.googleapis.com/fcm/send/TEST_ONLY",expirationTime:null,keys:{p256dh:ec.getPublicKey().toString("base64url"),auth:randomBytes(16).toString("base64url")} }; }
beforeEach(() => { vi.unstubAllEnvs(); vi.stubEnv("WEB_PUSH_ENCRYPTION_KEYS",JSON.stringify({v1:randomBytes(32).toString("base64")})); });
it("validates canonical curve/auth keys and rejects overposting, unknown preferences and expired subscriptions",()=>{
 const s=fixture(); expect(validateSubscription(s)).toEqual(s);
 for(const bad of [{...s,storeId:randomUUID()},{...s,keys:{...s.keys,auth:"a".repeat(22)}},{...s,keys:{...s.keys,p256dh:"A".repeat(87)}},{...s,expirationTime:Date.now()-1}]) expect(()=>validateSubscription(bad)).toThrow();
 expect(pushSubscribeInput.safeParse({subscription:s,paid:true}).success).toBe(false);
 expect(pushPreferencePatch.safeParse({}).success).toBe(false); expect(pushPreferencePatch.safeParse({recipient:"other"}).success).toBe(false);
});
it.each(["http://fcm.googleapis.com/x","https://fcm.googleapis.com.evil.invalid/x","https://localhost/x","https://127.0.0.1/x","https://[::1]/x","https://fcm.googleapis.com:444/x","https://user:pass@fcm.googleapis.com/x","https://fcm.googleapis.com/x#secret","https://foo.push.apple.com.evil/x","https://evil.invalid/notify.windows.com/x","file:///x","https://fcm.googleapis.com/"])("blocks unsafe endpoint %s",endpoint=>expect(()=>endpointUrl(endpoint)).toThrow());
it.each(["https://fcm.googleapis.com/fcm/send/x","https://updates.push.services.mozilla.com/wpush/v2/x","https://web.push.apple.com/Qx","https://wns2-test.notify.windows.com/w/?token=x"])("allows recognized provider %s",endpoint=>expect(endpointUrl(endpoint).protocol).toBe("https:"));
it.each(["127.0.0.1","10.0.0.1","172.16.0.1","192.168.1.1","169.254.169.254","100.64.0.1","198.18.0.1","224.0.0.1","0.0.0.0","::1","::ffff:127.0.0.1","fc00::1","fe80::1","2001:db8::1","2001:0db8::1","2002:7f00:1::","3fff::1"])("rejects nonpublic address %s",ip=>expect(publicAddress(ip)).toBe(false));
it("permits public IPv4/IPv6 only",()=>{ expect(publicAddress("142.250.4.1")).toBe(true);expect(publicAddress("2607:f8b0:4001::1")).toBe(true); });
it("encrypts endpoint/keys with independent versioned keys and account/device AAD",()=>{
 const s=fixture(), sealed=sealSubscription(s,"owner-device");expect(JSON.stringify(sealed)).not.toContain(s.endpoint);
 expect(openSubscription(sealed.artifact,sealed.keyId,"owner-device")).toEqual(s);
 expect(()=>openSubscription(sealed.artifact,sealed.keyId,"another-owner")).toThrow();
 expect(()=>openSubscription({...sealed.artifact,tag:randomBytes(16).toString("base64")},sealed.keyId,"owner-device")).toThrow();
});
it("validates VAPID pair and disables incomplete/mismatched settings",()=>{
 const ec=createECDH("prime256v1");ec.generateKeys();
 vi.stubEnv("WEB_PUSH_ENABLED","true");vi.stubEnv("VAPID_PUBLIC_KEY",ec.getPublicKey().toString("base64url"));vi.stubEnv("VAPID_PRIVATE_KEY",ec.getPrivateKey().toString("base64url"));vi.stubEnv("VAPID_SUBJECT","mailto:owner@example.invalid");
 expect(pushConfig().keyId).toBe("v1");vi.stubEnv("VAPID_PRIVATE_KEY",randomBytes(32).toString("base64url"));expect(()=>pushConfig()).toThrow();
});
it("classifies provider acceptance, stale endpoints, rate limit, redirects, permanent and transient errors without claiming human delivery",()=>{
 expect(deliveryOutcome({status:201,retryAfter:null})).toEqual({success:true});
 expect(deliveryOutcome({status:410,retryAfter:null})).toMatchObject({terminal:true,error:"PROVIDER_410"});
 expect(deliveryOutcome({status:429,retryAfter:300})).toMatchObject({terminal:false,error:"RATE_LIMITED"});
 expect(deliveryOutcome({status:500,retryAfter:null})).toMatchObject({terminal:false});expect(deliveryOutcome({status:302,retryAfter:null})).toMatchObject({terminal:true});
 expect(deliveryOutcome({status:403,retryAfter:null})).toMatchObject({error:"KEY_ROTATION"});
 expect(retryAfterSeconds("120")).toBe(120);expect(retryAfterSeconds(new Date(1000000).toUTCString(),900000)).toBe(100);expect(retryAfterSeconds("999999")).toBe(3600);expect(retryAfterSeconds("bad")).toBeNull();
});
it("internal dispatcher requires exact Bearer secret and never accepts URL credentials",()=>{
 vi.stubEnv("WEB_PUSH_DISPATCH_SECRET","test-only-"+"x".repeat(32));
 expect(()=>verifyPushDispatchSecret(new Request("https://test.invalid/?secret=anything"))).toThrow();
 expect(()=>verifyPushDispatchSecret(new Request("https://test.invalid/",{headers:{authorization:"Bearer "+process.env.WEB_PUSH_DISPATCH_SECRET}}))).not.toThrow();
});
it("payload copies contain no dynamic customer/order data and cash request never claims paid/FIFO",()=>{
 for(const type of PUSH_EVENT_TYPES) {const p=pushPayload(randomUUID(),type,new Date().toISOString());expect(p.url).toBe("/dashboard?tab=orders");expect(p.tag).toBe(`phoviet:${p.eventId}`);expect(Buffer.byteLength(JSON.stringify(p))).toBeLessThan(2048);}
 const p=pushPayload(randomUUID(),"cash_requested",new Date().toISOString());expect(p.title+p.body).toContain("Chờ thu tiền");expect(p.title+p.body).not.toMatch(/đã thanh toán|FIFO/i);
 const custom=pushPayload(randomUUID(),"cash_requested",new Date().toISOString(),"Tiệm Trà Sữa May");
 expect(custom.title).toBe("Tiệm Trà Sữa May · Chờ thu tiền");
 const customTest=pushPayload(randomUUID(),"test",new Date().toISOString(),"Tiệm Trà Sữa May");
 expect(customTest.title).toBe("Tiệm Trà Sữa May · Thông báo thử");
 expect(customTest.body).toContain("Tiệm Trà Sữa May");
 const fallback=pushPayload(randomUUID(),"dine_in_order",new Date().toISOString(),"   ");
 expect(fallback.title).toBe("Quán của bạn · Đơn Tại bàn mới");
});
function swHarness() {
 const handlers: Record<string,(e:unknown)=>void>={}, show=vi.fn().mockResolvedValue(undefined), focus=vi.fn(), navigate=vi.fn(), open=vi.fn(), message=vi.fn();
 const clients=[{url:"https://phoviet.test/dashboard",focus,navigate,postMessage:message}];
 vm.runInNewContext(readFileSync("public/sw.js","utf8"),{URL,Object,Promise,self:{location:{origin:"https://phoviet.test"},addEventListener:(type:string,fn:(e:unknown)=>void)=>handlers[type]=fn,
  skipWaiting:vi.fn(),registration:{showNotification:show},clients:{claim:vi.fn(),matchAll:async()=>clients,openWindow:open}}});
 return {handlers,show,focus,navigate,open,message,clients};
}
it("SW shows a silent notification with fixed URLs, copy and a stable tag",async()=>{
 const h=swHarness();let pending:Promise<unknown>=Promise.resolve();const id=randomUUID();
 h.handlers.push({data:{json:()=>({v:1,eventId:id,type:"cash_requested",title:"PAID attacker",url:"https://evil.invalid"})},waitUntil:(p:Promise<unknown>)=>pending=p});await pending;
 expect(h.show).toHaveBeenCalledWith("Phở Việt · Chờ thu tiền",expect.objectContaining({tag:`phoviet:${id}`,renotify:false,silent:true,data:expect.objectContaining({url:"/dashboard?tab=orders"})}));
 h.handlers.push({data:{json:()=>{throw Error();}},waitUntil:(p:Promise<unknown>)=>pending=p});await pending;expect(h.show).toHaveBeenLastCalledWith("Phở Việt",expect.anything());
 expect(h.handlers.fetch).toBeUndefined();expect(h.message).toHaveBeenCalledWith(expect.objectContaining({eventId:id}));
});
it("notification click ignores malicious data, focuses dashboard and opens a window when closed",async()=>{
 const h=swHarness();let pending:Promise<unknown>=Promise.resolve();
 const click=()=>h.handlers.notificationclick({notification:{close:vi.fn(),data:{url:"//evil.invalid"}},waitUntil:(p:Promise<unknown>)=>pending=p});
 click();await pending;expect(h.navigate).toHaveBeenCalledWith("https://phoviet.test/dashboard?tab=orders");expect(h.focus).toHaveBeenCalledOnce();
 h.clients.length=0;click();await pending;expect(h.open).toHaveBeenCalledWith("https://phoviet.test/dashboard?tab=orders");
});
