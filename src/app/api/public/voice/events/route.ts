import type { NextRequest } from 'next/server';
import { apiSuccess, ApiFault } from '@/server/security/api';
import { orderFailure } from '@/server/orders/database';
import { guestRequestContext } from '@/server/security/request-context';
import { getGuestVoiceEvents } from '@/server/voice/event-feed';
import { withApiTrace } from '@/server/security/trace';
export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  return withApiTrace(request, async () => {
    try {
      const entries = [...request.nextUrl.searchParams];
      if (entries.length !== new Set(entries.map(([key]) => key)).size ||
          request.headers.get('sec-fetch-site') === 'cross-site') throw new ApiFault('VALIDATION_ERROR');
      const context = guestRequestContext(request, false);
      const response = apiSuccess(await getGuestVoiceEvents(Object.fromEntries(entries), context,
        request.headers.get('x-voice-cursor') ?? undefined));
      response.headers.set('Vary', 'Cookie, Origin, X-Voice-Cursor');
      return response;
    } catch (error) {
      const response = orderFailure(error);
      response.headers.set('Vary', 'Cookie, Origin, X-Voice-Cursor');
      return response;
    }
  });
}
