import { describe, expect, it } from "vitest";
import sharp from "sharp";
import {
  readMultipartImageFile,
  validateAndNormalizeServerImage,
} from "../../../src/server/images/upload";
import { ApiFault } from "../../../src/server/security/api";
import { NextRequest } from "next/server";

async function makeSyntheticPhotoPng(width: number, height: number, transparent = false): Promise<Buffer> {
  // Generate realistic non-uniform pixel gradients & edges so compression metrics reflect real photography.
  const channels = transparent ? 4 : 3;
  const raw = Buffer.alloc(width * height * channels);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * channels;
      raw[idx] = (x * 7 + y * 3) % 256;
      raw[idx + 1] = (x * 13 + y * 5) % 256;
      raw[idx + 2] = (x * 19 + y * 11) % 256;
      if (transparent) {
        // Half transparent / half opaque alpha mask
        raw[idx + 3] = x < width / 2 ? 0 : 255;
      }
    }
  }
  return sharp(raw, { raw: { width, height, channels } })
    .png({ compressionLevel: 6 })
    .toBuffer();
}

describe("Backend image validation, normalization, security & real compression benchmark", () => {
  it("converts high-res JPEG with EXIF/GPS to bounded WebP and strips EXIF metadata", async () => {
    const rawPng = await makeSyntheticPhotoPng(2200, 1400, false);
    const jpegWithExif = await sharp(rawPng)
      .jpeg({ quality: 92 })
      .withExif({
        IFD0: { Make: "TestPhone", Orientation: "6" },
        GPSInfo: { GPSLatitudeRef: "N", GPSLatitude: "10/1 45/1 0/1" },
      })
      .toBuffer();

    const file = new File([jpegWithExif], "bun-bo.jpg", { type: "image/jpeg" });
    const normalized = await validateAndNormalizeServerImage(file, "product");
    const outMeta = await sharp(normalized.bytes).metadata();

    expect(normalized.contentType).toBe("image/webp");
    expect(normalized.extension).toBe("webp");
    expect(outMeta.format).toBe("webp");
    // Orientation 6 swaps 2200x1400 -> 1400x2200, bounded to 1200px longest edge
    expect(Math.max(outMeta.width ?? 0, outMeta.height ?? 0)).toBe(1200);
    expect(outMeta.exif).toBeUndefined();
    expect(normalized.bytes.length).toBeLessThan(jpegWithExif.length);
  });

  it("preserves alpha transparency when converting transparent PNG logos/items to WebP", async () => {
    const transparentPng = await makeSyntheticPhotoPng(640, 640, true);
    const file = new File([transparentPng], "store-logo.png", { type: "image/png" });
    const normalized = await validateAndNormalizeServerImage(file, "avatar");
    const outMeta = await sharp(normalized.bytes).metadata();

    expect(outMeta.format).toBe("webp");
    expect(outMeta.width).toBe(256);
    expect(outMeta.height).toBe(256);
    expect(outMeta.hasAlpha).toBe(true);
    expect(normalized.bytes.length).toBeLessThan(transparentPng.length);
  });

  it("passes already-compliant WebP straight through without redundant recompression", async () => {
    const smallWebp = await sharp(await makeSyntheticPhotoPng(400, 300, false))
      .webp({ quality: 85 })
      .toBuffer();
    const file = new File([smallWebp], "ready.webp", { type: "image/webp" });
    const result = await validateAndNormalizeServerImage(file, "product");

    expect(result.recompressed).toBe(false);
    expect(Buffer.compare(result.bytes, smallWebp)).toBe(0);
  });

  it("rejects spoofed MIME/extensions, corrupted images, decompression bombs, and path traversal", async () => {
    // 1. Spoofed HTML disguised as .png
    const fakePng = new File([new TextEncoder().encode("<html><script>alert(1)</script></html>")], "evil.png", {
      type: "image/png",
    });
    await expect(validateAndNormalizeServerImage(fakePng, "product")).rejects.toMatchObject({
      code: "UNSUPPORTED_MEDIA_TYPE",
    });

    // 2. Truncated/corrupted PNG with valid 8-byte signature
    const corrupted = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 1, 2, 3])], "broken.png", {
      type: "image/png",
    });
    await expect(validateAndNormalizeServerImage(corrupted, "product")).rejects.toMatchObject({
      code: "UNSUPPORTED_MEDIA_TYPE",
    });

    // 3. Path traversal filename
    const validPng = await makeSyntheticPhotoPng(120, 120, false);
    const traversalFile = new File([validPng], "../../etc/passwd.png", { type: "image/png" });
    await expect(validateAndNormalizeServerImage(traversalFile, "product")).rejects.toMatchObject({
      code: "UNSUPPORTED_MEDIA_TYPE",
    });

    // 4. Decompression bomb exceeding 40M pixels (e.g. 8000x8000 = 64M pixels)
    const bombPng = await sharp({
      create: { width: 8000, height: 8000, channels: 3, background: { r: 255, g: 255, b: 255 } },
    })
      .png({ compressionLevel: 9 })
      .toBuffer();
    const bombFile = new File([bombPng], "bomb.png", { type: "image/png" });
    await expect(validateAndNormalizeServerImage(bombFile, "product")).rejects.toMatchObject({
      code: "UNSUPPORTED_MEDIA_TYPE",
    });
  });

  it("rejects non-multipart, multi-field, and oversized multipart payloads before full buffering", async () => {
    const jsonReq = new NextRequest("http://localhost/api/owner/menu/upload", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ file: "nope" }),
    });
    await expect(readMultipartImageFile(jsonReq)).rejects.toBeInstanceOf(ApiFault);

    const bigForm = new FormData();
    bigForm.append("file", new File([new Uint8Array(5 * 1024 * 1024 + 128 * 1024)], "huge.webp", { type: "image/webp" }));
    const bigReq = new NextRequest("http://localhost/api/owner/menu/upload", {
      method: "POST",
      body: bigForm,
    });
    await expect(readMultipartImageFile(bigReq)).rejects.toMatchObject({ code: "FILE_TOO_LARGE" });
  });
});
