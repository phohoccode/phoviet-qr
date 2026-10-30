import "server-only";
import { ECDH } from "node:crypto";
import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";
import { pushSubscription, type PushSubscriptionInput } from "@/lib/validations/push";
import { PushFault } from "./errors";

export function endpointUrl(endpoint: string) {
  try {
    const url = new URL(endpoint);
    const h = url.hostname;
    const allowed = h === "fcm.googleapis.com" || h === "updates.push.services.mozilla.com" ||
      h === "push.apple.com" || /^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.push\.apple\.com$/.test(h) ||
      /^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.notify\.windows\.com$/.test(h);
    if (url.protocol !== "https:" || url.port || url.username || url.password || url.hash || !allowed || url.pathname === "/" || /[\s\\]/.test(endpoint) || endpoint.length > 2048) throw Error();
    return url;
  } catch { throw new PushFault("SUBSCRIPTION_INVALID"); }
}
const blockedV4 = new BlockList(), globalV6 = new BlockList(), blockedV6 = new BlockList();
for (const [ip, prefix] of [["0.0.0.0",8],["10.0.0.0",8],["100.64.0.0",10],["127.0.0.0",8],["169.254.0.0",16],
  ["172.16.0.0",12],["192.0.0.0",24],["192.0.2.0",24],["192.168.0.0",16],["198.18.0.0",15],
  ["198.51.100.0",24],["203.0.113.0",24],["224.0.0.0",4],["240.0.0.0",4]] as const) blockedV4.addSubnet(ip,prefix,"ipv4");
globalV6.addSubnet("2000::",3,"ipv6");
for (const [ip,prefix] of [["2001::",23],["2001:db8::",32],["2002::",16],["3fff::",20]] as const) blockedV6.addSubnet(ip,prefix,"ipv6");
export function publicAddress(address: string) {
  const kind = isIP(address);
  return kind === 4 ? !blockedV4.check(address,"ipv4") : kind === 6 && globalV6.check(address,"ipv6") && !blockedV6.check(address,"ipv6");
}
export async function resolvePushHost(host: string) {
  const records = await Promise.race([lookup(host, { all: true }), new Promise<never>((_, reject) => {
    const timer = setTimeout(() => reject(new PushFault("SUBSCRIPTION_INVALID")), 3000); timer.unref();
  })]);
  if (!records.length || records.some(r => !publicAddress(r.address))) throw new PushFault("SUBSCRIPTION_INVALID");
  return records;
}
export function validateSubscription(input: unknown): PushSubscriptionInput {
  try {
    const value = pushSubscription.parse(input);
    endpointUrl(value.endpoint);
    const p = Buffer.from(value.keys.p256dh, "base64url"), a = Buffer.from(value.keys.auth, "base64url");
    if (p.length !== 65 || p[0] !== 4 || a.length !== 16 || p.toString("base64url") !== value.keys.p256dh || a.toString("base64url") !== value.keys.auth ||
      (value.expirationTime !== null && value.expirationTime <= Date.now())) throw Error();
    ECDH.convertKey(p, "prime256v1");
    return value;
  } catch { throw new PushFault("SUBSCRIPTION_INVALID"); }
}
