import type { Viewport } from "next";

/**
 * Cấu hình viewport chuẩn tắt hoàn toàn pinch-to-zoom và auto-zoom trên toàn bộ màn hình.
 */
export const NO_ZOOM_VIEWPORT_FIELDS: Omit<Viewport, "themeColor"> = {
  width: "device-width",
  initialScale: 1,
  minimumScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};
