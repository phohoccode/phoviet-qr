'use client';

import { useState } from 'react';
import { useAuthorizedSnapshot } from '@/features/realtime/use-authorized-snapshot';
import { kitchenSnapshot, type KitchenSnapshot } from './schemas';

async function fetchKitchenSnapshot(signal: AbortSignal): Promise<KitchenSnapshot> {
  const response = await fetch('/api/kitchen/snapshot', {
    credentials: 'same-origin', cache: 'no-store', signal, headers: { Accept: 'application/json' },
  });
  if (!response.ok) throw Object.assign(new Error('KITCHEN_SNAPSHOT_FAILED'), {
    status: response.status, retryAfterSeconds: Number(response.headers.get('Retry-After')) || 0,
  });
  return kitchenSnapshot.parse((await response.json()).data);
}

export function useKitchenSnapshot() {
  const [snapshot, setSnapshot] = useState<KitchenSnapshot | null>(null);
  const connection = useAuthorizedSnapshot({
    audience: 'kitchen', scope: 'kitchen:preparing', fetchSnapshot: fetchKitchenSnapshot,
    onSnapshot: setSnapshot,
    onConnectionModeChange: mode => {
      if (mode === 'unauthorized') setSnapshot(null);
    },
  });
  return { ...connection, snapshot };
}
