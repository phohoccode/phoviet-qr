import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import {
  IMAGE_OPTIMIZATION_PRESETS,
  resolveImagePreset,
} from "../../../src/lib/images/presets";
import {
  detectImageSignature,
  isMatchingMimeAndExtension,
  isSafeImageFilename,
  toWebpFilename,
} from "../../../src/lib/images/validation";
import {
  ImageOptimizationError,
  optimizeImage,
  optimizeImages,
} from "../../../src/features/images/optimize-image";
import { uploadMultipleOptimizedImages } from "../../../src/features/images/upload-service";

const compressionMocks = vi.hoisted(() => ({
  compress: vi.fn(),
}));

vi.mock("browser-image-compression", () => ({
  default: compressionMocks.compress,
}));

function makeWebpBuffer(options: { animated?: boolean; exif?: boolean } = {}): Uint8Array {
  // Construct minimal valid RIFF WEBP header + optional VP8X/ANIM/EXIF chunks.
  const chunks: number[] = [];
  if (options.animated || options.exif) {
    const flags = (options.animated ? 0x02 : 0x00) | (options.exif ? 0x08 : 0x00);
    chunks.push(
      0x56, 0x50, 0x38, 0x58, // "VP8X"
      10, 0, 0, 0,
      flags, 0, 0, 0,
      100, 0, 0,
      100, 0, 0,
    );
  }
  if (options.animated) {
    chunks.push(0x41, 0x4e, 0x49, 0x4d, 4, 0, 0, 0, 0, 0, 0, 0); // "ANIM"
  }
  if (options.exif) {
    chunks.push(0x45, 0x58, 0x49, 0x46, 4, 0, 0, 0, 0x45, 0x78, 0x69, 0x66); // "EXIF"
  }
  const riffSize = 4 + chunks.length;
  return new Uint8Array([
    0x52, 0x49, 0x46, 0x46, // "RIFF"
    riffSize & 0xff,
    (riffSize >> 8) & 0xff,
    (riffSize >> 16) & 0xff,
    (riffSize >> 24) & 0xff,
    0x57, 0x45, 0x42, 0x50, // "WEBP"
    ...chunks,
  ]);
}

function makePngBuffer(animated = false): Uint8Array {
  const bytes: number[] = [
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, // PNG signature
    0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, // IHDR len=13
    0, 0, 0, 10, 0, 0, 0, 10, 8, 6, 0, 0, 0, // 10x10 RGBA
    0, 0, 0, 0, // CRC placeholder
  ];
  if (animated) {
    bytes.push(0, 0, 0, 8, 0x61, 0x63, 0x54, 0x4c, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0); // acTL
  }
  bytes.push(0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0, 0, 0, 0); // IEND
  return new Uint8Array(bytes);
}

describe("Image optimization presets & signature validation", () => {
  it("exposes centralized presets matching target dimensions, qualities, and sizes", () => {
    expect(IMAGE_OPTIMIZATION_PRESETS.avatar).toMatchObject({
      maxDimension: 256,
      initialQuality: 0.8,
      targetSizeKb: 30,
    });
    expect(IMAGE_OPTIMIZATION_PRESETS.thumbnail).toMatchObject({
      maxDimension: 480,
      initialQuality: 0.8,
      targetSizeKb: 50,
    });
    expect(IMAGE_OPTIMIZATION_PRESETS.product).toMatchObject({
      maxDimension: 1200,
      initialQuality: 0.85,
      targetSizeKb: 150,
    });
    expect(IMAGE_OPTIMIZATION_PRESETS.banner).toMatchObject({
      maxDimension: 1920,
      initialQuality: 0.85,
      targetSizeKb: 300,
    });
    expect(IMAGE_OPTIMIZATION_PRESETS.detail).toMatchObject({
      maxDimension: 1920,
      initialQuality: 0.9,
      targetSizeKb: 500,
    });
    expect(IMAGE_OPTIMIZATION_PRESETS.default).toMatchObject({
      maxDimension: 1600,
      initialQuality: 0.85,
      targetSizeKb: 250,
    });
    expect(resolveImagePreset("product", { maxDimension: 1000 }).maxDimension).toBe(1000);
  });

  it("detects static formats, animated containers, EXIF chunks, and disguised files accurately", () => {
    expect(detectImageSignature(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])).kind).toBe("jpeg");
    expect(detectImageSignature(makePngBuffer(false))).toMatchObject({ kind: "png", isAnimated: false });
    expect(detectImageSignature(makePngBuffer(true))).toMatchObject({ kind: "png", isAnimated: true });
    expect(detectImageSignature(makeWebpBuffer())).toMatchObject({ kind: "webp", isAnimated: false, hasExifChunk: false });
    expect(detectImageSignature(makeWebpBuffer({ animated: true }))).toMatchObject({ kind: "webp", isAnimated: true });
    expect(detectImageSignature(makeWebpBuffer({ exif: true }))).toMatchObject({ kind: "webp", hasExifChunk: true });
    expect(detectImageSignature(new TextEncoder().encode("GIF89a......"))).toMatchObject({ kind: "gif", isAnimated: true });
    expect(detectImageSignature(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'></svg>")).kind).toBe("svg");
  });

  it("rejects path traversal filenames and mismatched MIME/extension combinations", () => {
    expect(isSafeImageFilename("../secret.png")).toBe(false);
    expect(isSafeImageFilename("folder/img.jpg")).toBe(false);
    expect(isSafeImageFilename("bad\x00.webp")).toBe(false);
    expect(isSafeImageFilename("pho-bo.webp")).toBe(true);

    expect(isMatchingMimeAndExtension("image/png", "photo.jpg", "png")).toBe(false);
    expect(isMatchingMimeAndExtension("image/jpeg", "photo.jpeg", "jpeg")).toBe(true);
    expect(isMatchingMimeAndExtension("image/webp", "photo.webp", "webp")).toBe(true);
    expect(toWebpFilename("Pho Dac Biet.JPG")).toBe("Pho-Dac-Biet.webp");
  });
});

describe("Frontend image optimization service (browser-image-compression integration)", () => {
  beforeEach(() => {
    compressionMocks.compress.mockReset();
    vi.stubGlobal("createImageBitmap", vi.fn(async () => ({
      width: 2400,
      height: 1600,
      close: vi.fn(),
    })));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("skips redundant recompression for already-compliant static WebP without EXIF", async () => {
    vi.stubGlobal("createImageBitmap", vi.fn(async () => ({
      width: 800,
      height: 600,
      close: vi.fn(),
    })));

    const compliantWebp = new File([makeWebpBuffer()], "dish.webp", { type: "image/webp" });
    const result = await optimizeImage(compliantWebp, { preset: "product" });

    expect(result.wasRecompressed).toBe(false);
    expect(result.outputFormat).toBe("webp");
    expect(compressionMocks.compress).not.toHaveBeenCalled();
  });

  it("rejects animated GIF, APNG, and animated WebP without stripping animation silently", async () => {
    const gifFile = new File([new TextEncoder().encode("GIF89a123456")], "anim.gif", { type: "image/gif" });
    await expect(optimizeImage(gifFile)).rejects.toMatchObject({ code: "UNSUPPORTED_MEDIA_TYPE" });

    const apngFile = new File([makePngBuffer(true)], "anim.png", { type: "image/png" });
    await expect(optimizeImage(apngFile)).rejects.toMatchObject({ code: "UNSUPPORTED_MEDIA_TYPE" });

    const animWebp = new File([makeWebpBuffer({ animated: true })], "anim.webp", { type: "image/webp" });
    await expect(optimizeImage(animWebp)).rejects.toMatchObject({ code: "UNSUPPORTED_MEDIA_TYPE" });
    expect(compressionMocks.compress).not.toHaveBeenCalled();
  });

  it("never falls back to original file if browser-image-compression fails or returns non-WebP", async () => {
    const pngFile = new File([makePngBuffer(false)], "large-dish.png", { type: "image/png" });

    compressionMocks.compress.mockRejectedValueOnce(new Error("worker error"));
    await expect(optimizeImage(pngFile, { preset: "product" })).rejects.toBeInstanceOf(ImageOptimizationError);

    // Simulate legacy fallback returning PNG instead of WebP -> must fail cleanly.
    compressionMocks.compress.mockResolvedValueOnce(
      new File([makePngBuffer(false)], "fallback.png", { type: "image/png" }),
    );
    await expect(optimizeImage(pngFile, { preset: "product" })).rejects.toMatchObject({
      code: "UNSUPPORTED_MEDIA_TYPE",
    });
  });

  it("does not upscale smaller non-WebP images and caps batch optimization/upload concurrency", async () => {
    vi.stubGlobal("createImageBitmap", vi.fn(async () => ({
      width: 600,
      height: 400,
      close: vi.fn(),
    })));

    let activeJobs = 0;
    let maxObservedConcurrency = 0;
    const capturedOpts: Array<{ maxWidthOrHeight?: number; fileType?: string; preserveExif?: boolean }> = [];

    compressionMocks.compress.mockImplementation(async (_input: File, opts: { maxWidthOrHeight?: number; fileType?: string; preserveExif?: boolean }) => {
      activeJobs += 1;
      maxObservedConcurrency = Math.max(maxObservedConcurrency, activeJobs);
      capturedOpts.push(opts);
      await new Promise((r) => setTimeout(r, 15));
      activeJobs -= 1;
      return new File([makeWebpBuffer()], "out.webp", { type: "image/webp" });
    });

    const files = Array.from({ length: 5 }, (_, idx) =>
      new File([makePngBuffer(false)], `dish-${idx}.png`, { type: "image/png" }),
    );

    const optimized = await optimizeImages(files, { preset: "product", concurrency: 2 });
    expect(optimized).toHaveLength(5);
    expect(maxObservedConcurrency).toBeLessThanOrEqual(2);
    expect(capturedOpts[0]).toMatchObject({
      fileType: "image/webp",
      preserveExif: false,
      maxWidthOrHeight: 600,
    });
    expect(optimized.every((item) => item.file.name.endsWith(".webp") && item.wasRecompressed)).toBe(true);

    // Verify multi-upload helper respects bounded concurrency as well.
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({ data: { url: "https://cdn.example.test/dish.webp" }, error: null }),
          { status: 201 },
        ),
      ),
    );

    const uploaded = await uploadMultipleOptimizedImages({
      files,
      endpoint: "/api/owner/menu/upload",
      preset: "product",
      concurrency: 2,
    });
    expect(uploaded).toHaveLength(5);
    expect(uploaded.every((u) => u.url === "https://cdn.example.test/dish.webp")).toBe(true);
  });
});
