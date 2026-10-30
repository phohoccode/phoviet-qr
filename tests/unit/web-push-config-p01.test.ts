import { createECDH } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { pushConfig } from "@/server/push/config";
import { defaultOwnerWebPushAdapter } from "@/features/owner/web-push-client";

function configure() {
  const pair = createECDH("prime256v1"); pair.generateKeys();
  vi.stubEnv("WEB_PUSH_ENABLED", "true");
  vi.stubEnv("VAPID_PUBLIC_KEY", pair.getPublicKey().toString("base64url"));
  vi.stubEnv("VAPID_PRIVATE_KEY", pair.getPrivateKey().toString("base64url"));
  vi.stubEnv("VAPID_KEY_ID", "v1");
  vi.stubEnv("VAPID_SUBJECT", "mailto:owner@example.invalid");
}
beforeEach(configure);
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

it.each(["owner@example.invalid", "", "mailto:", "mailto:owner", "http://example.invalid", "https://user:pass@example.invalid"])(
  "identifies invalid VAPID contact URI without leaking its value (%s)", subject => {
    vi.stubEnv("VAPID_SUBJECT", subject);
    try { pushConfig(); throw Error("Expected invalid configuration"); }
    catch (error) {
      expect(error).toMatchObject({ code: "PUSH_DISABLED", configurationIssue: "VAPID_SUBJECT_INVALID" });
      expect((error as { configurationMessage: string }).configurationMessage).toContain("mailto:");
      expect((error as { configurationMessage: string }).configurationMessage).not.toContain("example.invalid");
    }
  },
);
it.each(["mailto:owner@example.invalid", "https://example.invalid/contact"])("accepts a valid VAPID contact URI (%s)", subject => {
  vi.stubEnv("VAPID_SUBJECT", subject);
  expect(pushConfig().subject).toBe(subject);
});
it.each([
  ["WEB_PUSH_ENABLED", "false", "DISABLED"],
  ["VAPID_KEY_ID", "bad key", "VAPID_KEY_ID_INVALID"],
  ["VAPID_PRIVATE_KEY", "private-value-must-not-leak", "VAPID_KEY_INVALID"],
])("reports the failing configuration setting without its value (%s)", (name, value, issue) => {
  vi.stubEnv(name, value);
  expect(() => pushConfig()).toThrow(expect.objectContaining({ code: "PUSH_DISABLED", configurationIssue: issue }));
});
it("distinguishes a mismatched pair from missing credentials", () => {
  const other = createECDH("prime256v1"); other.generateKeys();
  vi.stubEnv("VAPID_PUBLIC_KEY", other.getPublicKey().toString("base64url"));
  expect(() => pushConfig()).toThrow(expect.objectContaining({ configurationIssue: "VAPID_KEY_MISMATCH" }));
});
it("passes safe configuration diagnostics to the existing UI feedback path", async () => {
  const message = "VAPID_SUBJECT phải là URI mailto:email hoặc https://domain.";
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: {
    enabled: false, publicKey: null, keyId: null,
    configurationIssue: "VAPID_SUBJECT_INVALID", configurationMessage: message,
  }, error: null }), { status: 200 })));
  expect(await defaultOwnerWebPushAdapter.getConfig()).toMatchObject({ configured: false, enabled: false, isBlockedNotice: message });
});
