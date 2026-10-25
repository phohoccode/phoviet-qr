import { describe, expect, it } from "vitest";
import { securityHeaderRules } from "../../src/config/security-headers";

const base = {
  NODE_ENV: "production", NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
  APP_BASE_URL: "https://orders.example.test", VERCEL_ENV: "production",
  SECURITY_HSTS_ENABLED: "false", SECURITY_DEPLOYMENT_ENV: "production", SECURITY_CSP_ENFORCE: "false",
} as const;
const values = (env = base) => Object.fromEntries(securityHeaderRules(env).flatMap(rule => rule.headers).map(header => [header.key, header.value]));
describe("security header policy", () => {
  it("ships report-only CSP with bounded origins and safe baseline headers", () => {
    const headers = values();
    expect(headers["Content-Security-Policy-Report-Only"]).toContain("connect-src 'self' https://example.supabase.co wss://example.supabase.co");
    expect(headers["Content-Security-Policy-Report-Only"]).not.toContain("connect-src *");
    expect(headers["X-Content-Type-Options"]).toBe("nosniff");
    expect(headers["Permissions-Policy"]).toContain("geolocation=(self)");
    expect(headers["Strict-Transport-Security"]).toBeUndefined();
  });
  it("requires explicit verified production HTTPS before HSTS", () => {
    expect(values({ ...base, SECURITY_HSTS_ENABLED: "true" })["Strict-Transport-Security"]).toBe("max-age=86400");
    expect(values({ ...base, NODE_ENV: "development", APP_BASE_URL: "http://localhost:3000", VERCEL_ENV: undefined })["Strict-Transport-Security"]).toBeUndefined();
  });
  it("can be explicitly promoted to enforce mode for a reviewed deployment", () => {
    const headers = values({ ...base, SECURITY_CSP_ENFORCE: "true" });
    expect(headers["Content-Security-Policy"]).toContain("frame-ancestors 'self'");
    expect(headers["Content-Security-Policy-Report-Only"]).toBeUndefined();
  });
});
