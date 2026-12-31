/**
 * Kiểm tra URL ảnh có nằm trong danh sách cho phép của Image Optimizer hay không:
 * - Đường dẫn tĩnh nội bộ bắt đầu bằng "/" (không phải "//")
 * - Ảnh HTTPS từ Unsplash
 *
 * Lưu ý (Cloudflare Workers / vinext):
 * - Ảnh món ăn & logo lưu trên Supabase Storage (`/storage/v1/object/public/menu-images/stores/...`)
 *   đã được nén & resize sẵn sang WebP lúc upload (`src/server/images/upload.ts`) và phục vụ với
 *   `Cache-Control: immutable`.
 * - Khi chạy trên `vinext`, `<Image unoptimized={false}>` cho URL remote dùng `@unpic/react`,
 *   thư viện này tự động rewrite Supabase Storage URL sang `/storage/v1/render/image/public/...`
 *   (tính năng Supabase Image Transformations chỉ khả dụng ở gói Pro -> HTTP 403 trên gói Free).
 * - Do đó trả về `false` cho URL Supabase Storage, local HTTP (`127.0.0.1` / `localhost`),
 *   `blob:`, `data:` để `<Image>` render trực tiếp qua `unoptimized={true}`.
 */
export function isOptimizableImageUrl(src?: string | null): boolean {
  if (!src) return false;
  if (src.startsWith("/") && !src.startsWith("//")) return true;
  if (!src.startsWith("https://")) return false;
  try {
    const url = new URL(src);
    if (url.hostname === "images.unsplash.com") return true;
    return false;
  } catch {
    return false;
  }
}
