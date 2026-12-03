export type ImagePresetKey =
  | "avatar"
  | "thumbnail"
  | "product"
  | "banner"
  | "detail"
  | "default";

export interface ImageOptimizationPreset {
  readonly key: ImagePresetKey;
  /** Longest edge limit in pixels (preserves aspect ratio, never upscales). */
  readonly maxDimension: number;
  /** Initial WebP encoding quality in (0, 1]. */
  readonly initialQuality: number;
  /** Target output size in KiB (soft optimization goal, never sacrifices legibility). */
  readonly targetSizeKb: number;
  /** Target output size in bytes derived from targetSizeKb. */
  readonly targetSizeBytes: number;
  /** Maximum accepted original file size before frontend optimization. */
  readonly maxInputBytes: number;
  /** Maximum accepted optimized WebP size enforced by backend boundary. */
  readonly maxOutputBytes: number;
}

export const DEFAULT_MAX_INPUT_BYTES = 5 * 1024 * 1024;
export const DEFAULT_MAX_OUTPUT_BYTES = 5 * 1024 * 1024;
export const MAX_IMAGE_PIXELS = 40_000_000;
export const MAX_IMAGE_DIMENSION_HARD_CAP = 12_000;

function definePreset(
  key: ImagePresetKey,
  maxDimension: number,
  initialQuality: number,
  targetSizeKb: number,
  maxInputBytes = DEFAULT_MAX_INPUT_BYTES,
  maxOutputBytes = DEFAULT_MAX_OUTPUT_BYTES,
): ImageOptimizationPreset {
  return Object.freeze({
    key,
    maxDimension,
    initialQuality,
    targetSizeKb,
    targetSizeBytes: targetSizeKb * 1024,
    maxInputBytes,
    maxOutputBytes,
  });
}

/**
 * Centralized image optimization presets aligned by product purpose.
 * Values can be tuned here or overridden per call site without duplicating logic.
 */
export const IMAGE_OPTIMIZATION_PRESETS: Readonly<
  Record<ImagePresetKey, ImageOptimizationPreset>
> = Object.freeze({
  avatar: definePreset("avatar", 256, 0.8, 30),
  thumbnail: definePreset("thumbnail", 480, 0.8, 50),
  product: definePreset("product", 1200, 0.85, 150),
  banner: definePreset("banner", 1920, 0.85, 300),
  detail: definePreset("detail", 1920, 0.9, 500),
  default: definePreset("default", 1600, 0.85, 250),
});

export type ImagePresetOverrides = Partial<
  Pick<
    ImageOptimizationPreset,
    "maxDimension" | "initialQuality" | "targetSizeKb" | "maxInputBytes" | "maxOutputBytes"
  >
>;

export function resolveImagePreset(
  preset: ImagePresetKey = "default",
  overrides?: ImagePresetOverrides,
): ImageOptimizationPreset {
  const base = IMAGE_OPTIMIZATION_PRESETS[preset] ?? IMAGE_OPTIMIZATION_PRESETS.default;
  if (!overrides) return base;
  const maxDimension =
    overrides.maxDimension !== undefined && overrides.maxDimension > 0
      ? Math.round(overrides.maxDimension)
      : base.maxDimension;
  const initialQuality =
    overrides.initialQuality !== undefined &&
    overrides.initialQuality > 0.1 &&
    overrides.initialQuality <= 1
      ? overrides.initialQuality
      : base.initialQuality;
  const targetSizeKb =
    overrides.targetSizeKb !== undefined && overrides.targetSizeKb > 0
      ? overrides.targetSizeKb
      : base.targetSizeKb;
  const maxInputBytes =
    overrides.maxInputBytes !== undefined && overrides.maxInputBytes > 0
      ? overrides.maxInputBytes
      : base.maxInputBytes;
  const maxOutputBytes =
    overrides.maxOutputBytes !== undefined && overrides.maxOutputBytes > 0
      ? overrides.maxOutputBytes
      : base.maxOutputBytes;

  return Object.freeze({
    key: base.key,
    maxDimension,
    initialQuality,
    targetSizeKb,
    targetSizeBytes: Math.round(targetSizeKb * 1024),
    maxInputBytes,
    maxOutputBytes,
  });
}
