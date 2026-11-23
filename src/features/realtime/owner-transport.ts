'use client';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getClientEnv } from '@/lib/env/client';
import { parseRealtimeHint, type SnapshotRealtimeAuthorization, type RealtimeHint } from './types';
import type { HintTransport, TransportState } from './controller';

type Listener = { hint: (h: RealtimeHint) => void; state: (s: TransportState) => void };

/** One private channel per audience per browser tab.
 * Native Auth access token stays in this closure; never storage/URL/logs.
 */
class PrivateHintTransport implements HintTransport {
  constructor(private authorizationPath: string) {}
  private scope: { principalId: string; storeId: string; expiresAt: number; voiceEnabled: boolean } | null = null;
  getScope() { return this.scope; }
  private listeners = new Set<Listener>();
  private generation = 0;
  private status: TransportState = 'connecting';
  private client?: SupabaseClient;
  private closeChannel?: () => Promise<unknown>;
  private timer?: ReturnType<typeof setTimeout>;
  private refreshTimer?: ReturnType<typeof setTimeout>;
  private authorization?: AbortController;
  private attempt = 0;
  private principal?: string;
  subscribe(hint: Listener['hint'], state: Listener['state']) {
    const listener = { hint, state }; this.listeners.add(listener);
    state(this.status);
    if (this.listeners.size === 1) void this.connect();
    return () => {
      this.listeners.delete(listener);
      if (!this.listeners.size) { this.reset(); this.status = 'connecting'; this.principal = undefined; }
    };
  }
  private emit(status: TransportState) {
    this.status = status;
    for (const l of this.listeners) l.state(status);
  }
  private reset() {
    this.scope = null;
    this.generation++; this.authorization?.abort();
    clearTimeout(this.timer); clearTimeout(this.refreshTimer);
    const close = this.closeChannel; this.closeChannel = undefined;
    if (close) void close();
    this.client = undefined;
  }
  private async authorize(signal: AbortSignal): Promise<SnapshotRealtimeAuthorization> {
    const response = await fetch(this.authorizationPath, {
      method: 'POST', credentials: 'include', cache: 'no-store', signal,
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) throw Object.assign(new Error('REALTIME_AUTH_FAILED'), {
      status: response.status, retryAfterSeconds: Number(response.headers.get('retry-after')) || 0,
    });
    return (await response.json()).data;
  }
  private failed(error?: unknown) {
    if (!this.listeners.size) return;
    const status = (error as { status?: number } | undefined)?.status;
    this.reset();
    if (status === 401 || status === 403) { this.emit('unauthorized'); return; }
    this.emit('reconnecting');
    const delay = Math.max(((error as { retryAfterSeconds?: number } | undefined)?.retryAfterSeconds ?? 0) * 1000,
      Math.min(60000, 1000 * 2 ** Math.min(this.attempt++, 6)) * (0.8 + Math.random() * 0.4));
    this.timer = setTimeout(() => void this.connect(), delay);
  }
  private async connect() {
    this.reset(); const gen = this.generation;
    if (!this.listeners.size) return;
    this.emit(this.attempt ? 'reconnecting' : 'connecting');
    const controller = new AbortController(); this.authorization = controller;
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const auth = await this.authorize(controller.signal);
      if (gen !== this.generation || !this.listeners.size) return;
      if (!auth.enabled) { this.emit('fallback'); return; }
      if (this.principal && this.principal !== `${auth.principalId}:${auth.storeId}`) {
        this.emit('unauthorized'); return; // Scope change requires a fresh page baseline.
      }
      this.principal = `${auth.principalId}:${auth.storeId}`;
      this.scope = { principalId: auth.principalId, storeId: auth.storeId, expiresAt: auth.expiresAt,
        voiceEnabled: auth.voiceEnabled === true };
      const env = getClientEnv();
      const client = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        accessToken: async () => auth.accessToken,
      });
      this.client = client;
      await client.realtime.setAuth(auth.accessToken);
      if (gen !== this.generation) { client.realtime.disconnect(); return; }
      const channel = client.channel(auth.topic, { config: { private: true, broadcast: { self: false } } })
        .on('broadcast', { event: 'invalidation' }, message => {
          if (gen !== this.generation) return;
          const hint = parseRealtimeHint(message.payload);
          if (hint) for (const l of this.listeners) l.hint(hint);
        });
      this.closeChannel = async () => { await client.removeChannel(channel); client.realtime.disconnect(); };
      channel.subscribe(status => {
        if (gen !== this.generation) return;
        if (status === 'SUBSCRIBED') { this.attempt = 0; this.emit('live'); }
        else if (['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(status)) this.failed();
      });
      // Remote membership/Auth revalidation, including already-open sockets.
      // Rejoin establishes a new baseline; original JWT expiry caps the wait.
      this.refreshTimer = setTimeout(() => void this.connect(), Math.max(1000, Math.min(60000, auth.expiresAt * 1000 - Date.now() - 10000)));
    } catch (error) {
      if (gen === this.generation) this.failed(error);
    } finally { clearTimeout(timeout); }
  }
}
export const ownerHintTransport = new PrivateHintTransport('/api/owner/realtime/authorization');
export const kitchenHintTransport = new PrivateHintTransport('/api/kitchen/realtime/authorization');
