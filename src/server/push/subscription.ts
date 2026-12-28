import "server-only";
import { ECDH } from "node:crypto";
import { lookup } from "node:dns/promises";
import { pushSubscription, type PushSubscriptionInput } from "@/lib/validations/push";
import { isCloudflareWorkersRuntime } from "@/server/runtime/cloudflare";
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

function parseIpv4(address: string): number | null {
  const parts = address.split(".");
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^(?:0|[1-9]\d{0,2})$/.test(part)) return null;
    const octet = Number(part);
    if (octet > 255) return null;
    value = ((value << 8) | octet) >>> 0;
  }
  return value;
}

function parseIpv6(address: string): bigint | null {
  const lower = address.toLowerCase();
  if (!lower || lower.includes(":::")) return null;
  const halves = lower.split("::");
  if (halves.length > 2) return null;

  const parseSide = (side: string, allowEmbeddedV4: boolean): number[] | null => {
    if (!side) return [];
    const tokens = side.split(":");
    const groups: number[] = [];
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i]!;
      if (allowEmbeddedV4 && i === tokens.length - 1 && token.includes(".")) {
        const v4 = parseIpv4(token);
        if (v4 === null) return null;
        groups.push((v4 >>> 16) & 0xffff, v4 & 0xffff);
      } else {
        if (!/^[0-9a-f]{1,4}$/.test(token)) return null;
        groups.push(Number.parseInt(token, 16));
      }
    }
    return groups;
  };

  const left = parseSide(halves[0]!, halves.length === 1);
  if (!left) return null;
  const right = halves.length === 2 ? parseSide(halves[1]!, true) : [];
  if (!right) return null;

  const missing = 8 - (left.length + right.length);
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null;

  const full = [...left, ...Array<number>(missing).fill(0), ...right];
  let value = BigInt(0);
  for (const group of full) {
    value = (value << BigInt(16)) | BigInt(group);
  }
  return value;
}

function inIpv4Cidr(ip: number, base: number, prefix: number): boolean {
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  return (ip & mask) === (base & mask);
}

function inIpv6Cidr(ip: bigint, base: bigint, prefix: number): boolean {
  const shift = BigInt(128 - prefix);
  return (ip >> shift) === (base >> shift);
}

const BLOCKED_V4: ReadonlyArray<readonly [number, number]> = (
  [
    ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
    ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
    ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24],
    ["224.0.0.0", 4], ["240.0.0.0", 4],
  ] as const
).map(([ip, prefix]) => [parseIpv4(ip)!, prefix] as const);

const GLOBAL_V6_BASE = parseIpv6("2000::")!;
const BLOCKED_V6: ReadonlyArray<readonly [bigint, number]> = (
  [["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20]] as const
).map(([ip, prefix]) => [parseIpv6(ip)!, prefix] as const);

export function publicAddress(address: string) {
  const v4 = parseIpv4(address);
  if (v4 !== null) {
    return !BLOCKED_V4.some(([base, prefix]) => inIpv4Cidr(v4, base, prefix));
  }
  const v6 = parseIpv6(address);
  if (v6 !== null) {
    return (
      inIpv6Cidr(v6, GLOBAL_V6_BASE, 3) &&
      !BLOCKED_V6.some(([base, prefix]) => inIpv6Cidr(v6, base, prefix))
    );
  }
  return false;
}

export async function resolvePushHost(host: string) {
  if (isCloudflareWorkersRuntime()) {
    // Cloudflare Workers enforces egress routing through Cloudflare's edge and blocks
    // private/loopback origins natively; OS-level node:dns/promises lookup is unavailable.
    endpointUrl(`https://${host}/push`);
    return [];
  }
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
