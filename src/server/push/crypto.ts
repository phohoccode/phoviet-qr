import "server-only";
import { createCipheriv, createDecipheriv, randomBytes, createHash } from "node:crypto";
import { ApiFault } from "@/server/security/api";

export const pushHash = (value: string) => createHash("sha256").update(value).digest("hex");
function key(id: string) {
  try {
    const value = JSON.parse(process.env.WEB_PUSH_ENCRYPTION_KEYS ?? "{}")[id];
    const bytes = Buffer.from(value, "base64");
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(id) || bytes.length !== 32 || bytes.toString("base64") !== value) throw Error();
    return bytes;
  } catch { throw new ApiFault("INTERNAL_ERROR"); }
}
export function sealSubscription(value: unknown, aad: string) {
  const keyId = process.env.WEB_PUSH_ACTIVE_ENCRYPTION_KEY_ID ?? "v1";
  const iv = randomBytes(12), cipher = createCipheriv("aes-256-gcm", key(keyId), iv);
  cipher.setAAD(Buffer.from(aad));
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return { keyId, artifact: { iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64"), ciphertext: ciphertext.toString("base64") } };
}
export function openSubscription(value: unknown, keyId: string, aad: string): unknown {
  try {
    const a = value as { iv: string; tag: string; ciphertext: string };
    const decipher = createDecipheriv("aes-256-gcm", key(keyId), Buffer.from(a.iv, "base64"));
    decipher.setAAD(Buffer.from(aad)); decipher.setAuthTag(Buffer.from(a.tag, "base64"));
    return JSON.parse(Buffer.concat([decipher.update(Buffer.from(a.ciphertext, "base64")), decipher.final()]).toString("utf8"));
  } catch { throw new ApiFault("INTERNAL_ERROR"); }
}
export const subscriptionAad = (store: string, owner: string, deviceHash: string, endpointHash: string) => JSON.stringify(["owner-web-push", 1, store, owner, deviceHash, endpointHash]);
