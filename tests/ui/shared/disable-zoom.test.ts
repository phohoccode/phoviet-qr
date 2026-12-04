import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { NO_ZOOM_VIEWPORT_FIELDS } from "@/lib/config/viewport";
import { viewport as adminViewport } from "@/app/admin/layout";
import { viewport as kitchenViewport } from "@/app/kitchen/layout";
import {
  shouldPreventKeyZoom,
  shouldPreventTouchMoveZoom,
  shouldPreventWheelZoom,
} from "@/components/shared/DisableZoomGuard";

describe("Global No-Zoom Viewport & Gesture Guards", () => {
  it("enforces userScalable=false, minimumScale=1, and maximumScale=1 across all viewport exports", () => {
    expect(NO_ZOOM_VIEWPORT_FIELDS).toMatchObject({
      width: "device-width",
      initialScale: 1,
      minimumScale: 1,
      maximumScale: 1,
      userScalable: false,
      viewportFit: "cover",
    });

    expect(adminViewport).toMatchObject(NO_ZOOM_VIEWPORT_FIELDS);
    expect(kitchenViewport).toMatchObject(NO_ZOOM_VIEWPORT_FIELDS);

    const rootLayoutSource = readFileSync(
      path.join(process.cwd(), "src/app/layout.tsx"),
      "utf8",
    );
    expect(rootLayoutSource).toContain("NO_ZOOM_VIEWPORT_FIELDS");
    expect(rootLayoutSource).toContain("<DisableZoomGuard />");
  });

  it("configures global touch-action pan-x pan-y and text-size-adjust in globals.css", () => {
    const cssSource = readFileSync(
      path.join(process.cwd(), "src/app/globals.css"),
      "utf8",
    );

    expect(cssSource).toContain("touch-action: pan-x pan-y;");
    expect(cssSource).toContain("-webkit-text-size-adjust: 100%;");
    expect(cssSource).toContain("text-size-adjust: 100%;");
  });

  it("identifies multi-touch pinch, Safari gesture scale, Ctrl/Cmd wheel, and zoom shortcut keys", () => {
    expect(shouldPreventTouchMoveZoom(1, 1)).toBe(false);
    expect(shouldPreventTouchMoveZoom(1, undefined)).toBe(false);
    expect(shouldPreventTouchMoveZoom(2, 1)).toBe(true);
    expect(shouldPreventTouchMoveZoom(1, 1.25)).toBe(true);

    expect(shouldPreventWheelZoom(false, false)).toBe(false);
    expect(shouldPreventWheelZoom(true, false)).toBe(true);
    expect(shouldPreventWheelZoom(false, true)).toBe(true);

    expect(shouldPreventKeyZoom("+", true, false)).toBe(true);
    expect(shouldPreventKeyZoom("=", false, true)).toBe(true);
    expect(shouldPreventKeyZoom("-", true, false)).toBe(true);
    expect(shouldPreventKeyZoom("0", true, false)).toBe(true);
    expect(shouldPreventKeyZoom("c", true, false)).toBe(false);
    expect(shouldPreventKeyZoom("+", false, false)).toBe(false);
  });
});
