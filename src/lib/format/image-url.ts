/**
 * Kiểm tra URL ảnh có nằm trong danh sách cho phép của Next.js Image Optimizer hay không:
 * - Đường dẫn tĩnh nội bộ bắt đầu bằng "/" (không phải "//")
 * - Ảnh HTTPS từ Unsplash hoặc bucket công khai menu-images trên Supabase Storage
 * Trả về false cho môi trường local HTTP (127.0.0.1 / localhost), blob:, data: để tránh lỗi private IP.
 */
export function isOptimizableImageUrl(src?: string | null): boolean {
  if (!src) return false;
  if (src.startsWith("/") && !src.startsWith("//")) return true;
  if (!src.startsWith("https://")) return false;
  try {
    const url = new URL(src);
    if (url.hostname === "images.unsplash.com") return true;
    if (url.pathname.startsWith("/storage/v1/object/public/menu-images/stores/")) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}
