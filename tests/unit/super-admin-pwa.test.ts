import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { securityHeaderRules } from "../../src/config/security-headers";
import { metadata as adminMetadata, viewport as adminViewport } from "../../src/app/admin/layout";

describe("Super Admin PWA configuration", () => {
  it("serves a valid super-admin.webmanifest scoped to /admin with matching PNG icons", () => {
    const manifestPath = path.join(
      process.cwd(),
      "public",
      "super-admin.webmanifest",
    );
    expect(existsSync(manifestPath)).toBe(true);

    const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as {
      id: string;
      start_url: string;
      scope: string;
      display: string;
      theme_color: string;
      background_color: string;
      icons: Array<{
        src: string;
        sizes: string;
        type: string;
        purpose?: string;
      }>;
    };

    expect(manifest.id).toBe("/admin");
    expect(manifest.start_url).toBe("/admin");
    expect(manifest.scope).toBe("/admin");
    expect(manifest.display).toBe("standalone");
    expect(manifest.theme_color).toBe("#1D725E");
    expect(manifest.icons.length).toBeGreaterThanOrEqual(2);

    const srcs = new Set(manifest.icons.map((icon) => icon.src));
    expect(srcs.has("/icons/super-admin-192.png")).toBe(true);
    expect(srcs.has("/icons/super-admin-512.png")).toBe(true);

    for (const src of srcs) {
      const iconPath = path.join(
        process.cwd(),
        "public",
        src.replace(/^\//, ""),
      );
      expect(existsSync(iconPath)).toBe(true);
    }

    expect(
      existsSync(
        path.join(process.cwd(), "public", "icons", "super-admin-apple.png"),
      ),
    ).toBe(true);
  });

  it("exports /admin layout PWA metadata and theme color", () => {
    expect(adminMetadata.manifest).toBe("/super-admin.webmanifest");
    expect(adminMetadata.appleWebApp).toMatchObject({
      capable: true,
      title: "Super Admin",
    });
    expect(adminViewport.themeColor).toBe("#1D725E");
  });

  it("disables HTTP caching for /super-admin.webmanifest in security headers", () => {
    const rules = securityHeaderRules({ NODE_ENV: "development" });
    const rule = rules.find((item) => item.source === "/super-admin.webmanifest");
    expect(rule).toBeDefined();
    expect(rule?.headers).toContainEqual({
      key: "Cache-Control",
      value: "no-cache, max-age=0",
    });
  });
});
