import "server-only";
import { paymentDatabase } from "@/server/payments/database";
import { qrPublicUrl } from "./public-url";

export interface PublicTakeawayQr {
  publicCode: string;
  url: string;
  path: string;
}

/**
 * Lấy mã QR mua mang đi (Takeaway) đang hoạt động duy nhất của quán từ cơ sở dữ liệu.
 * Phục vụ trực tiếp cho trang chủ công khai (public homepage):
 * - Render mã QR chuẩn ISO/IEC 18004 để khách quét bằng camera điện thoại.
 * - Cung cấp đường dẫn thật (/q/[code]) cho nút CTA "Mở thực đơn Mang đi".
 * - Tuyệt đối không sinh mã giả, không hardcode, không dùng mã thanh toán ngân hàng.
 * - Trả về null an toàn khi cơ sở dữ liệu chưa sẵn sàng hoặc quán chưa kích hoạt mã mang đi.
 */
export async function getPublicTakeawayQr(): Promise<PublicTakeawayQr | null> {
  try {
    const storeId =
      process.env.PAYOS_STORE_ID ||
      process.env.OWNER_BOOTSTRAP_STORE_ID ||
      "c0200000-0000-4000-8000-000000000001";

    let query = paymentDatabase()
      .from("qr_codes")
      .select("public_code, active, retired_at")
      .eq("type", "takeaway")
      .eq("active", true)
      .is("retired_at", null);

    if (storeId) {
      query = query.eq("store_id", storeId);
    }

    const { data, error } = await query
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error || !data || !data.public_code) {
      return null;
    }

    const publicCode = data.public_code;
    let url: string;
    try {
      url = qrPublicUrl(publicCode);
    } catch {
      // Fallback nếu APP_BASE_URL chưa được cấu hình đầy đủ trong môi trường thử nghiệm
      const origin = process.env.APP_BASE_URL || "https://phoviet.work";
      url = `${origin.replace(/\/+$/, "")}/q/${encodeURIComponent(publicCode)}`;
    }

    return {
      publicCode,
      url,
      path: `/q/${encodeURIComponent(publicCode)}`,
    };
  } catch {
    return null;
  }
}
