import type { NextRequest } from "next/server";
import { getServiceRoleSupabaseClient } from "@/server/supabase/service-role";

export const runtime = "nodejs";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/manifest+json; charset=utf-8",
      "Cache-Control":
        status === 200
          ? "public, max-age=60, stale-while-revalidate=300"
          : "no-store, max-age=0",
    },
  });
}

async function resolveStoreNameByQrCode(code: string): Promise<string | null> {
  try {
    const client = getServiceRoleSupabaseClient(8000);
    const { data, error } = await client
      .from("qr_codes")
      .select("stores(name, status)")
      .eq("public_code", code)
      .eq("active", true)
      .is("retired_at", null)
      .maybeSingle<{
        stores:
          | { name: string; status?: string | null }
          | { name: string; status?: string | null }[]
          | null;
      }>();

    if (error || !data?.stores) return null;
    const storeRow = Array.isArray(data.stores) ? data.stores[0] : data.stores;
    if (storeRow?.status && storeRow.status !== "active") return null;
    const trimmed = storeRow?.name?.trim();
    return trimmed || null;
  } catch {
    return null;
  }
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ code: string }> },
) {
  const { code: rawCode } = await params;
  const code = rawCode.trim();

  if (!/^[A-Za-z0-9_-]{1,128}$/.test(code)) {
    return jsonResponse({ error: "Mã QR không hợp lệ." }, 400);
  }

  const startUrl = `/q/${encodeURIComponent(code)}`;
  const storeName = await resolveStoreNameByQrCode(code);
  const manifestName = storeName
    ? `${storeName} - Đặt món`
    : "Đặt món bằng mã QR";
  const manifestShortName = storeName
    ? storeName.slice(0, 12)
    : "Đặt món QR";

  return jsonResponse({
    name: manifestName,
    short_name: manifestShortName,
    id: startUrl,
    start_url: startUrl,
    scope: "/",
    display: "standalone",
    theme_color: "#1B6B56",
    background_color: "#ffffff",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  });
}
