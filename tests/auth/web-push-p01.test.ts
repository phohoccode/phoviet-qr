import { NextRequest } from "next/server";
import { createECDH, randomUUID } from "node:crypto";
import { beforeEach, expect, it, vi } from "vitest";
import { ApiFault } from "@/server/security/api";
const state=vi.hoisted(()=>({owner:vi.fn(),get:vi.fn(),subscribe:vi.fn(),remove:vi.fn(),preferences:vi.fn(),test:vi.fn()}));
vi.mock("@/server/push/identity",()=>({requirePushOwner:state.owner}));
vi.mock("@/server/push/service",()=>({PUSH_DEVICE_COOKIE:"pv_owner_push_device",deviceToken:(v?:string)=>v??null,currentPushDevice:state.get,registerPushDevice:state.subscribe,removePushDevice:state.remove,updatePushPreferences:state.preferences,queuePushTest:state.test}));
import { POST,DELETE } from "@/app/api/owner/push/subscriptions/route";
import { GET as status } from "@/app/api/owner/push/subscriptions/me/route";
import { GET as config } from "@/app/api/owner/push/config/route";
import { PATCH } from "@/app/api/owner/push/preferences/route";
import { POST as test } from "@/app/api/owner/push/test/route";
const http=(method:string,body?:unknown,extra:Record<string,string>={})=>new NextRequest("http://localhost/api/owner/push",{method,headers:{origin:"http://localhost","content-type":"application/json",...extra},...(body===undefined?{}:{body:JSON.stringify(body)})});
beforeEach(()=>{vi.clearAllMocks();vi.stubEnv("APP_ORIGIN","http://localhost");state.owner.mockResolvedValue({storeId:randomUUID(),authUserId:randomUUID(),sessionId:randomUUID()});state.get.mockResolvedValue({status:"unregistered"});state.remove.mockResolvedValue({removed:true});});
it("guest and forbidden identities cannot read or mutate push state",async()=>{
 for(const code of ["UNAUTHORIZED","FORBIDDEN"] as const) {state.owner.mockRejectedValue(new ApiFault(code));for(const fn of [status,config]) expect((await fn(http("GET"))).status).toBe(code==="UNAUTHORIZED"?401:403);expect((await DELETE(http("DELETE",{}))).status).toBe(code==="UNAUTHORIZED"?401:403);}
 expect(state.remove).not.toHaveBeenCalled();expect(state.get).not.toHaveBeenCalled();
});
it("mutations reject missing/cross-site Origin, overposting, query overrides and non-JSON",async()=>{
 expect((await DELETE(http("DELETE",{}, {origin:"https://evil.invalid"}))).status).toBe(403);
 expect((await PATCH(http("PATCH",{orders:true,ownerId:randomUUID()}))).status).toBe(400);
 expect((await test(http("POST",{requestId:randomUUID(),endpoint:"https://evil.invalid"}))).status).toBe(400);
 expect((await DELETE(http("DELETE",{}, {"content-type":"text/plain"}))).status).toBe(400);
 expect((await POST(http("POST",{subscription:{endpoint:"x"}}))).status).toBe(400);
 expect(state.subscribe).not.toHaveBeenCalled();expect(state.test).not.toHaveBeenCalled();
});
it("current device and delete use server identity/cookie only and return private no-store",async()=>{
 const response=await status(http("GET",undefined,{cookie:"pv_owner_push_device=DEVICE_ONLY"}));expect(response.headers.get("cache-control")).toBe("private, no-store");
 expect(state.get).toHaveBeenCalledWith(await state.owner.mock.results[0].value,"DEVICE_ONLY");
 const deleted=await DELETE(http("DELETE",{}));expect(deleted.status).toBe(200);expect(deleted.headers.get("set-cookie")).toContain("Max-Age=0");
});
it("config never exposes private VAPID/encryption keys and is disabled with incomplete config",async()=>{
 vi.stubEnv("WEB_PUSH_ENABLED","false");vi.stubEnv("VAPID_PRIVATE_KEY","DO_NOT_EXPOSE");const r=await config(http("GET"));const text=await r.text();expect(text).toContain('"enabled":false');expect(text).not.toContain("DO_NOT_EXPOSE");
});
it("config identifies invalid contact URI, then enables after correction without returning private keys",async()=>{
 const pair=createECDH("prime256v1");pair.generateKeys();
 const privateKey=pair.getPrivateKey().toString("base64url"),publicKey=pair.getPublicKey().toString("base64url");
 vi.stubEnv("WEB_PUSH_ENABLED","true");vi.stubEnv("VAPID_PRIVATE_KEY",privateKey);vi.stubEnv("VAPID_PUBLIC_KEY",publicKey);vi.stubEnv("VAPID_KEY_ID","v1");
 vi.stubEnv("VAPID_SUBJECT","owner@example.invalid");
 const disabled=await config(http("GET"));expect(disabled.status).toBe(200);
 const disabledBody=await disabled.json();expect(disabledBody.data).toMatchObject({enabled:false,publicKey:null,configurationIssue:"VAPID_SUBJECT_INVALID"});
 expect(disabledBody.data.configurationMessage).toContain("mailto:");expect(JSON.stringify(disabledBody)).not.toContain(privateKey);
 vi.stubEnv("VAPID_SUBJECT","mailto:owner@example.invalid");
 const enabled=await config(http("GET")),body=await enabled.json();expect(enabled.status).toBe(200);
 expect(body.data).toMatchObject({enabled:true,publicKey,configurationIssue:null,configurationMessage:null});
 expect(JSON.stringify(body)).not.toContain(privateKey);expect(enabled.headers.get("cache-control")).toBe("private, no-store");
});
