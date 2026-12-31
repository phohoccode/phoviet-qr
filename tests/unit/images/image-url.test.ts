import { describe, expect, it } from "vitest";
import { isOptimizableImageUrl } from "../../../src/lib/format/image-url";

describe("isOptimizableImageUrl", () => {
  it("allows local static paths and Unsplash HTTPS URLs", () => {
    expect(isOptimizableImageUrl("/brand/logo.png")).toBe(true);
    expect(isOptimizableImageUrl("/images/customer-menu-ui.webp")).toBe(true);
    expect(isOptimizableImageUrl("https://images.unsplash.com/photo-123?auto=format")).toBe(true);
  });

  it("returns false for Supabase Storage URLs so vinext/@unpic/react does not rewrite to Pro-only /render/image/", () => {
    expect(
      isOptimizableImageUrl(
        "https://ttolcfdaqgezbjadgtnk.supabase.co/storage/v1/object/public/menu-images/stores/c0200000-0000-4000-8000-000000000001/uploads/11111111-2222-4333-8444-555555555555.webp",
      ),
    ).toBe(false);
    expect(
      isOptimizableImageUrl(
        "https://ttolcfdaqgezbjadgtnk.supabase.co/storage/v1/object/public/menu-images/stores/c0200000-0000-4000-8000-000000000001/branding/11111111-2222-4333-8444-555555555555.webp",
      ),
    ).toBe(false);
  });

  it("returns false for empty, protocol-relative, non-HTTPS, blob, data, and invalid URLs", () => {
    expect(isOptimizableImageUrl(null)).toBe(false);
    expect(isOptimizableImageUrl(undefined)).toBe(false);
    expect(isOptimizableImageUrl("")).toBe(false);
    expect(isOptimizableImageUrl("//images.unsplash.com/photo-123")).toBe(false);
    expect(isOptimizableImageUrl("http://127.0.0.1:15421/storage/v1/object/public/menu-images/stores/x.webp")).toBe(false);
    expect(isOptimizableImageUrl("blob:https://phoviet.work/abc")).toBe(false);
    expect(isOptimizableImageUrl("data:image/webp;base64,UklGR")).toBe(false);
    expect(isOptimizableImageUrl("not-a-url")).toBe(false);
  });
});
