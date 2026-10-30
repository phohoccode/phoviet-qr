import { createECDH, randomBytes, randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";
import { beforeEach, expect, it, vi } from "vitest";
const state=vi.hoisted(()=>({dns:vi.fn(),request:vi.fn()}));
vi.mock("node:dns/promises",()=>({lookup:state.dns}));
vi.mock("node:https",()=>({request:state.request}));
import { sendWebPush } from "@/server/push/transport";
import { pushPayload } from "@/server/push/payload";
beforeEach(()=>{vi.clearAllMocks();const ec=createECDH("prime256v1");ec.generateKeys();for(const [k,v] of Object.entries({WEB_PUSH_ENABLED:"true",VAPID_PUBLIC_KEY:ec.getPublicKey().toString("base64url"),VAPID_PRIVATE_KEY:ec.getPrivateKey().toString("base64url"),VAPID_SUBJECT:"mailto:test@example.invalid"}))vi.stubEnv(k,v);});
function sub(){const ec=createECDH("prime256v1");ec.generateKeys();return {endpoint:"https://fcm.googleapis.com/fcm/send/TEST_ONLY",expirationTime:null,keys:{p256dh:ec.getPublicKey().toString("base64url"),auth:randomBytes(16).toString("base64url")}};}
it("pins public DNS, sends actual standard encrypted VAPID request and refuses redirects",async()=>{
 state.dns.mockResolvedValue([{address:"142.250.1.1",family:4}]);let encrypted:Buffer|undefined;
 state.request.mockImplementation((_url,opts,callback)=>{const req=new EventEmitter() as EventEmitter&{end:(body:Buffer)=>void};req.end=body=>{encrypted=body;callback({statusCode:302,headers:{location:"http://127.0.0.1/private"},destroy:vi.fn()});};expect(opts.agent).toBe(false);expect(opts.servername).toBe("fcm.googleapis.com");let address="";opts.lookup("fcm.googleapis.com",{},(_e:unknown,a:string)=>address=a);expect(address).toBe("142.250.1.1");expect(opts.headers.Authorization||opts.headers.authorization).toContain("vapid");expect(opts.headers["Content-Encoding"]).toBe("aes128gcm");return req;});
 const payload=pushPayload(randomUUID(),"test",new Date().toISOString());expect(await sendWebPush(sub(),payload)).toEqual({status:302,retryAfter:null});
 expect(state.request).toHaveBeenCalledOnce();expect(encrypted?.toString()).not.toContain(payload.body);expect(encrypted!.length).toBeGreaterThan(100);
});
it("blocks DNS rebinding/private mixed records before any HTTPS request",async()=>{
 for(const records of [[{address:"127.0.0.1",family:4}],[{address:"142.250.1.1",family:4},{address:"::1",family:6}],[]]){state.dns.mockResolvedValue(records);await expect(sendWebPush(sub(),pushPayload(randomUUID(),"test",new Date().toISOString()))).rejects.toThrow();}
 expect(state.request).not.toHaveBeenCalled();
});
it("network errors return a fixed error without provider URL or crypto keys",async()=>{
 state.dns.mockResolvedValue([{address:"142.250.1.1",family:4}]);state.request.mockImplementation(()=>{const req=new EventEmitter() as EventEmitter&{end:()=>void};req.end=()=>queueMicrotask(()=>req.emit("error",Error("SECRET_ENDPOINT")));return req;});
 await expect(sendWebPush(sub(),pushPayload(randomUUID(),"test",new Date().toISOString()))).rejects.toThrow("PUSH_NETWORK_FAILURE");
});
