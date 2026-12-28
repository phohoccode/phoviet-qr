import { createECDH, randomBytes, randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mockCfEnv = vi.hoisted(() => ({
  IMAGES: undefined as unknown,
}));

vi.mock("cloudflare:workers", () => ({
  env: mockCfEnv,
}));

const mockDnsLookup = vi.hoisted(() => vi.fn());
vi.mock("node:dns/promises", () => ({
  lookup: mockDnsLookup,
}));

import { resolveImagePreset } from "@/lib/images/presets";
import {
  processServerImage,
  processServerImageWithBinding,
  type CloudflareImagesBinding,
} from "@/server/images/processor.cloudflare";
import { pushPayload } from "@/server/push/payload";
import { resolvePushHost } from "@/server/push/subscription";
import { sendWebPush } from "@/server/push/transport";
import { guestRequestContext } from "@/server/security/request-context";

const originalNavigatorDescriptor = Object.getOwnPropertyDescriptor(
  globalThis,
  "navigator",
);

function setNavigatorUserAgent(userAgent: string) {
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { userAgent },
  });
}

function restoreNavigator() {
  if (originalNavigatorDescriptor) {
    Object.defineProperty(globalThis, "navigator", originalNavigatorDescriptor);
  }
}

describe("Cloudflare Workers runtime adapters", () => {
  afterEach(() => {
    restoreNavigator();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    mockCfEnv.IMAGES = undefined;
    mockDnsLookup.mockReset();
  });

  describe("Cloudflare Images binding processor", () => {
    it("passes already-compliant static WebP through without calling images.input()", async () => {
      const inputMock = vi.fn();
      const binding = {
        info: vi.fn().mockResolvedValue({
          format: "image/webp",
          fileSize: 1024,
          width: 800,
          height: 600,
        }),
        input: inputMock,
      } as unknown as CloudflareImagesBinding;

      const bytes = Buffer.from([1, 2, 3, 4]);
      const result = await processServerImageWithBinding(
        binding,
        bytes,
        { kind: "webp", isAnimated: false, hasExifChunk: false },
        resolveImagePreset("product"),
      );

      expect(result).toEqual({
        bytes,
        contentType: "image/webp",
        extension: "webp",
        width: 800,
        height: 600,
        recompressed: false,
      });
      expect(inputMock).not.toHaveBeenCalled();
    });

    it("transforms JPEG/PNG uploads to bounded WebP via IMAGES binding", async () => {
      const outBytes = Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0x10, 0, 0, 0]);
      const outputMock = vi.fn().mockResolvedValue({
        response: () => new Response(outBytes),
      });
      const transformMock = vi.fn().mockReturnValue({ output: outputMock });
      const inputMock = vi.fn().mockReturnValue({ transform: transformMock });
      const infoMock = vi
        .fn()
        .mockResolvedValueOnce({
          format: "image/jpeg",
          fileSize: 2048,
          width: 2400,
          height: 1600,
        })
        .mockResolvedValueOnce({
          format: "image/webp",
          fileSize: outBytes.length,
          width: 1200,
          height: 800,
        });

      mockCfEnv.IMAGES = {
        info: infoMock,
        input: inputMock,
      };

      const result = await processServerImage(
        Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
        { kind: "jpeg", isAnimated: false, hasExifChunk: true },
        resolveImagePreset("product"),
      );

      expect(transformMock).toHaveBeenCalledWith({
        width: 1200,
        height: 1200,
        fit: "scale-down",
      });
      expect(outputMock).toHaveBeenCalledWith({
        format: "image/webp",
        quality: 85,
        anim: false,
      });
      expect(result.recompressed).toBe(true);
      expect(result.width).toBe(1200);
      expect(result.height).toBe(800);
      expect(Buffer.compare(result.bytes, Buffer.from(outBytes))).toBe(0);
    });

    it("rejects mismatched format, SVG, and decompression bombs (>40M pixels)", async () => {
      const bombBinding = {
        info: vi.fn().mockResolvedValue({
          format: "image/png",
          fileSize: 4096,
          width: 8000,
          height: 8000,
        }),
        input: vi.fn(),
      } as unknown as CloudflareImagesBinding;

      await expect(
        processServerImageWithBinding(
          bombBinding,
          Buffer.from([1, 2, 3]),
          { kind: "png", isAnimated: false, hasExifChunk: false },
          resolveImagePreset("product"),
        ),
      ).rejects.toMatchObject({ code: "UNSUPPORTED_MEDIA_TYPE" });

      const svgBinding = {
        info: vi.fn().mockResolvedValue({ format: "image/svg+xml" }),
        input: vi.fn(),
      } as unknown as CloudflareImagesBinding;

      await expect(
        processServerImageWithBinding(
          svgBinding,
          Buffer.from([1, 2, 3]),
          { kind: "png", isAnimated: false, hasExifChunk: false },
          resolveImagePreset("product"),
        ),
      ).rejects.toMatchObject({ code: "UNSUPPORTED_MEDIA_TYPE" });
    });
  });

  describe("Web Push transport on Cloudflare Workers", () => {
    beforeEach(() => {
      setNavigatorUserAgent("Cloudflare-Workers");
      const ec = createECDH("prime256v1");
      ec.generateKeys();
      vi.stubEnv("WEB_PUSH_ENABLED", "true");
      vi.stubEnv("VAPID_PUBLIC_KEY", ec.getPublicKey().toString("base64url"));
      vi.stubEnv("VAPID_PRIVATE_KEY", ec.getPrivateKey().toString("base64url"));
      vi.stubEnv("VAPID_SUBJECT", "mailto:owner@example.invalid");
    });

    function makeSubscription() {
      const ec = createECDH("prime256v1");
      ec.generateKeys();
      return {
        endpoint: "https://fcm.googleapis.com/fcm/send/TEST_CF_WORKER",
        expirationTime: null,
        keys: {
          p256dh: ec.getPublicKey().toString("base64url"),
          auth: randomBytes(16).toString("base64url"),
        },
      };
    }

    it("validates allowlisted push hosts without calling node:dns/promises", async () => {
      await expect(resolvePushHost("fcm.googleapis.com")).resolves.toEqual([]);
      await expect(resolvePushHost("evil.invalid")).rejects.toThrow();
      expect(mockDnsLookup).not.toHaveBeenCalled();
    });

    it("sends encrypted aes128gcm VAPID push via fetch with redirect: manual", async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(null, {
          status: 302,
          headers: { location: "http://127.0.0.1/private", "retry-after": "60" },
        }),
      );
      vi.stubGlobal("fetch", fetchMock);

      const payload = pushPayload(randomUUID(), "test", new Date().toISOString());
      const result = await sendWebPush(makeSubscription(), payload);

      expect(result).toEqual({ status: 302, retryAfter: 60 });
      expect(fetchMock).toHaveBeenCalledOnce();
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe("https://fcm.googleapis.com/fcm/send/TEST_CF_WORKER");
      expect(init.method).toBe("POST");
      expect(init.redirect).toBe("manual");
      const headers = new Headers(init.headers);
      expect(headers.get("authorization")).toContain("vapid");
      expect(headers.get("content-encoding")).toBe("aes128gcm");
      expect(mockDnsLookup).not.toHaveBeenCalled();
    });

    it("maps fetch failures to PUSH_NETWORK_FAILURE without leaking details", async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockRejectedValue(new Error("SECRET_ENDPOINT_LEAK")),
      );
      const payload = pushPayload(randomUUID(), "test", new Date().toISOString());
      await expect(sendWebPush(makeSubscription(), payload)).rejects.toThrow(
        "PUSH_NETWORK_FAILURE",
      );
    });
  });

  describe("Proxy IP resolution on Cloudflare Workers", () => {
    it("reads cf-connecting-ip authoritatively on Cloudflare Workers", () => {
      setNavigatorUserAgent("Cloudflare-Workers");
      vi.stubEnv("VERCEL", "");
      vi.stubEnv("TRUST_PROXY_IP", "false");

      const req = new NextRequest("https://orders.example.test/api/public/menu", {
        headers: {
          "cf-connecting-ip": "203.0.113.42",
          "x-forwarded-for": "198.51.100.1",
        },
      });
      const ctx = guestRequestContext(req);
      expect(ctx.ipHash).toBeDefined();
      expect(ctx.ipHash).toMatch(/^[a-f0-9]{64}$/);
    });
  });
});
