'use client';

import { useCallback, useSyncExternalStore } from 'react';
import type {
  ReceiptPaperSize,
  ReceiptPrintSettings,
} from './receipt-view-model';

const STORAGE_KEY = 'phoviet.owner.receiptPrintSettings.v1';

const DEFAULT_SETTINGS: ReceiptPrintSettings = {
  autoPrintAfterSettle: false,
  paperSize: 'k80',
};

let cachedRaw: string | null = null;
let cachedSnapshot: ReceiptPrintSettings = DEFAULT_SETTINGS;
const listeners = new Set<() => void>();

function normalizeSettings(parsed: unknown): ReceiptPrintSettings {
  if (!parsed || typeof parsed !== 'object') return DEFAULT_SETTINGS;
  const record = parsed as Record<string, unknown>;
  return {
    autoPrintAfterSettle: record.autoPrintAfterSettle === true,
    paperSize: record.paperSize === 'k58' ? 'k58' : 'k80',
  };
}

function getSnapshot(): ReceiptPrintSettings {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRaw) return cachedSnapshot;
    cachedRaw = raw;
    cachedSnapshot = raw ? normalizeSettings(JSON.parse(raw)) : DEFAULT_SETTINGS;
    return cachedSnapshot;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function getServerSnapshot(): ReceiptPrintSettings {
  return DEFAULT_SETTINGS;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (typeof window === 'undefined') {
    return () => listeners.delete(listener);
  }
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

function persistSettings(next: ReceiptPrintSettings): void {
  const serialized = JSON.stringify(next);
  cachedRaw = serialized;
  cachedSnapshot = next;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, serialized);
    } catch {
      // ignore storage quota errors
    }
  }
  listeners.forEach((listener) => listener());
}

/**
 * Lưu và đồng bộ tùy chọn in hóa đơn nhiệt (tự động in sau khi thu tiền & khổ giấy K80/K58).
 */
export function useReceiptPrintSettings() {
  const settings = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const setAutoPrintAfterSettle = useCallback((enabled: boolean) => {
    const current = getSnapshot();
    persistSettings({ ...current, autoPrintAfterSettle: enabled });
  }, []);

  const setPaperSize = useCallback((paperSize: ReceiptPaperSize) => {
    const current = getSnapshot();
    persistSettings({ ...current, paperSize });
  }, []);

  return {
    settings,
    setAutoPrintAfterSettle,
    setPaperSize,
  };
}
