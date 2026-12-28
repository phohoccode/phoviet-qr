'use client';

import { useCallback, useState } from 'react';
import { useAuthorizedSnapshot } from '@/features/realtime/use-authorized-snapshot';
import { kitchenHintTransport } from '@/features/realtime/owner-transport';
import { kitchenSnapshot, type KitchenSnapshot } from './schemas';

type KitchenOrderRow = KitchenSnapshot['orders'][number];

function isSameKitchenOrder(a: KitchenOrderRow, b: KitchenOrderRow): boolean {
  if (
    a.id !== b.id ||
    a.ticketNo !== b.ticketNo ||
    a.serviceDate !== b.serviceDate ||
    a.type !== b.type ||
    a.tableLabel !== b.tableLabel ||
    a.claimedAt !== b.claimedAt ||
    a.status !== b.status ||
    a.note !== b.note ||
    a.lines.length !== b.lines.length
  ) {
    return false;
  }
  for (let i = 0; i < a.lines.length; i++) {
    const la = a.lines[i];
    const lb = b.lines[i];
    if (
      la.id !== lb.id ||
      la.name !== lb.name ||
      la.quantity !== lb.quantity ||
      la.variantName !== lb.variantName ||
      la.note !== lb.note ||
      la.station !== lb.station ||
      la.toppings.length !== lb.toppings.length
    ) {
      return false;
    }
    for (let j = 0; j < la.toppings.length; j++) {
      if (la.toppings[j] !== lb.toppings[j]) return false;
    }
  }
  return true;
}

function stabilizeKitchenSnapshot(
  prev: KitchenSnapshot | null,
  next: KitchenSnapshot,
): KitchenSnapshot {
  if (!prev || prev.storeId !== next.storeId) return next;
  const prevById = new Map(prev.orders.map((o) => [o.id, o]));
  let allUnchanged = prev.orders.length === next.orders.length;
  const stabilizedOrders = next.orders.map((nextOrder, idx) => {
    const existing = prevById.get(nextOrder.id);
    if (existing && isSameKitchenOrder(existing, nextOrder)) {
      if (prev.orders[idx] !== existing) allUnchanged = false;
      return existing;
    }
    allUnchanged = false;
    return nextOrder;
  });
  return allUnchanged ? prev : { ...next, orders: stabilizedOrders };
}

async function fetchKitchenSnapshot(signal: AbortSignal): Promise<KitchenSnapshot> {
  const response = await fetch('/api/kitchen/snapshot', {
    credentials: 'same-origin', cache: 'no-store', signal, headers: { Accept: 'application/json' },
  });
  if (!response.ok) throw Object.assign(new Error('KITCHEN_SNAPSHOT_FAILED'), {
    status: response.status, retryAfterSeconds: Number(response.headers.get('Retry-After')) || 0,
  });
  const payload = (await response.json()) as { data?: unknown };
  return kitchenSnapshot.parse(payload.data);
}

export function useKitchenSnapshot() {
  const [snapshot, setSnapshot] = useState<KitchenSnapshot | null>(null);
  const handleSnapshot = useCallback((next: KitchenSnapshot) => {
    setSnapshot((prev) => stabilizeKitchenSnapshot(prev, next));
  }, []);
  const connection = useAuthorizedSnapshot({
    audience: 'kitchen', transport: kitchenHintTransport, scope: 'kitchen:preparing', fetchSnapshot: fetchKitchenSnapshot,
    pollMs: 3000,
    onSnapshot: handleSnapshot,
    onConnectionModeChange: mode => {
      if (mode === 'unauthorized') setSnapshot(null);
    },
  });
  return { ...connection, snapshot };
}
