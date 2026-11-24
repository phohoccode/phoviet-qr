import type { NextRequest } from 'next/server';

export const runtime = 'nodejs';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/manifest+json; charset=utf-8',
      'Cache-Control': 'no-store, max-age=0',
    },
  });
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ code: string }> },
) {
  const { code: rawCode } = await params;
  const code = rawCode.trim();

  if (!/^[A-Za-z0-9_-]{1,128}$/.test(code)) {
    return jsonResponse({ error: 'Mã QR không hợp lệ.' }, 400);
  }

  const startUrl = `/q/${encodeURIComponent(code)}`;

  return jsonResponse({
    name: 'Phở Việt - Đặt món',
    short_name: 'Phở Việt',
    id: startUrl,
    start_url: startUrl,
    scope: '/',
    display: 'standalone',
    theme_color: '#35977d',
    background_color: '#ffffff',
    icons: [
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
      },
    ],
  });
}
