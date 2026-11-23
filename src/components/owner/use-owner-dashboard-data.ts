import { useState, useCallback, useEffect, useRef } from 'react';
import { useAuthorizedSnapshot } from '@/features/realtime/use-authorized-snapshot';
import { fetchOwnerTables, fetchOwnerQrCodes, fetchOrderingSettings, MenuApiError } from '@/features/owner/api-client';
import type { TableSummary, OrderingSettingsView } from '@contracts';
import type { OwnerTable, OwnerQrCode } from '@/types/contracts/table-qr';
import type { OwnerShellProps, OwnerTabState } from './OwnerShell';
import type { OwnerTabType } from './OwnerHeaderPills';
import { activeTakeawayQr } from './qr/qr-view-model';

function toOwnerTables(items: (TableSummary | OwnerTable)[]): OwnerTable[] {
  return items.map((t) => ({
    ...t,
    updatedAt:
      (t as OwnerTable).updatedAt || "1970-01-01T00:00:00.000000+00:00",
    qr: (t as OwnerTable).qr ?? null,
  }));
}

/** Owns dashboard reads, refresh and tab-loading lifecycle. */
export function useOwnerDashboardData({
  initialTab = 'orders', tables = [], tablesState = 'ready', onRetryTables,
}: Pick<OwnerShellProps, 'initialTab' | 'tables' | 'tablesState' | 'onRetryTables'>) {
  const [activeTab, setActiveTab] = useState<OwnerTabType>(initialTab);
  const [isSettingsLoading, setIsSettingsLoading] = useState<boolean>(false);
  const [isTablesLoading, setIsTablesLoading] = useState<boolean>(false);
  const [orderingSettings, setOrderingSettings] = useState<OrderingSettingsView | null>(null);
  const orderingSettingsRequest = useRef<Promise<OrderingSettingsView | null> | null>(null);

  // =========================================================================
  // KẾT NỐI API THỰC TẾ CHO TAB BÀN (R11 GET /api/owner/tables & R17 GET /api/owner/qr-codes)
  // =========================================================================
  const [tablesList, setTablesList] = useState<OwnerTable[]>(
    toOwnerTables(tables),
  );
  const [qrCodesList, setQrCodesList] = useState<OwnerQrCode[]>([]);
  const [qrLoadState, setQrLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const qrWriteVersion = useRef(0);
  const [currentTablesState, setCurrentTablesState] = useState<OwnerTabState>(
    tables.length > 0 ? tablesState : "loading",
  );
  const [tablesErrorMessage, setTablesErrorMessage] = useState<string | null>(
    null,
  );
  const [isFetchingTables, setIsFetchingTables] = useState<boolean>(false);

  const tablesLoadStarted = useRef(0);
  const tablesLoadGeneration = useRef(0);
  const finishTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    tablesLoadStarted.current = Date.now();
    return () => { if (finishTimer.current) clearTimeout(finishTimer.current); };
  }, []);

  const finishTablesLoading = useCallback(() => {
    if (finishTimer.current) clearTimeout(finishTimer.current);
    const generation = tablesLoadGeneration.current;
    finishTimer.current = setTimeout(() => {
      finishTimer.current = null;
      if (generation !== tablesLoadGeneration.current) return;
      setIsFetchingTables(false);
      setIsTablesLoading(false);
    }, Math.max(0, 300 - (Date.now() - tablesLoadStarted.current)));
  }, []);

  const handleTabChange = useCallback((newTab: OwnerTabType) => {
    if (newTab === activeTab) return;
    tablesLoadGeneration.current += 1;
    if (newTab === 'settings') setIsSettingsLoading(true);
    if (newTab === 'tables') {
      tablesLoadStarted.current = Date.now();
      setIsTablesLoading(true);
    }
    setActiveTab(newTab);
  }, [activeTab]);

  // The authorized snapshot below owns table/QR reads in both tabs. Only
  // ordering settings need a separate query; do not start a second table loop.
  useEffect(() => {
    if (activeTab !== 'settings') return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const startTime = Date.now();
    // Reuse an in-flight read during Strict Mode effect replay or rapid tab switches.
    const request = orderingSettingsRequest.current ??= fetchOrderingSettings()
      .catch(() => null)
      .finally(() => { orderingSettingsRequest.current = null; });
    void request.then(settings => {
      if (cancelled) return;
      timer = setTimeout(() => {
        if (cancelled) return;
        if (settings) setOrderingSettings(settings);
        setIsSettingsLoading(false);
      }, Math.max(0, 300 - (Date.now() - startTime)));
    });
    return () => { cancelled = true; if (timer) clearTimeout(timer); };
  }, [activeTab]);

  const tablesSync = useAuthorizedSnapshot({
    scope: 'owner-tables:' + activeTab, audience: 'owner',
    enabled: activeTab === 'tables' || activeTab === 'settings',
    fetchSnapshot: signal => {
      const qrVersion = qrWriteVersion.current;
      return Promise.all([
        activeTab === 'tables' ? fetchOwnerTables(undefined, signal) : null,
        fetchOwnerQrCodes(signal),
        qrVersion,
      ]);
    },
    onSnapshot: ([tableData, qrData, qrVersion]) => {
      if (qrVersion === qrWriteVersion.current) {
        setQrCodesList(qrData);
        setQrLoadState('ready');
      }
      if (tableData) {
        setTablesList(tableData.tables);
        setCurrentTablesState('ready'); setTablesErrorMessage(null); finishTablesLoading();
      }
    },
    onError: err => {
      setQrLoadState('error');
      if (activeTab !== 'tables') return;
      setTablesErrorMessage(err instanceof MenuApiError ? err.error.message : 'Mất kết nối dịch vụ quản lý bàn.');
      setCurrentTablesState('error'); setIsFetchingTables(false); setIsTablesLoading(false);
    },
    onConnectionModeChange: mode => {
      if (mode === 'offline' || mode === 'unauthorized') setQrLoadState('error');
      if (mode === 'unauthorized') { setTablesList([]); setQrCodesList([]); }
    },
  });
  const { retry: retryTables } = tablesSync;
  const reloadTakeawayQr = useCallback(async () => {
    if (navigator.onLine === false) return;
    setQrLoadState('loading');
    await retryTables();
  }, [retryTables]);
  const handleQrUpdated = useCallback((updatedQr: OwnerQrCode) => {
    // A read already in flight can contain the QR this write just rotated.
    qrWriteVersion.current += 1;
    setQrCodesList(prev => [...prev.filter(qr => qr.type !== 'takeaway'), updatedQr]);
    setQrLoadState('ready');
    void retryTables();
  }, [retryTables]);
  const fetchTablesAndQRs = useCallback(async () => {
    tablesLoadGeneration.current += 1;
    tablesLoadStarted.current = Date.now();
    setIsFetchingTables(true);
    setIsTablesLoading(true);
    onRetryTables?.();
    try {
      await retryTables();
    } finally {
      finishTablesLoading();
    }
  }, [retryTables, onRetryTables, finishTablesLoading]);

  return {
    activeTab, handleTabChange, isSettingsLoading, isTablesLoading, orderingSettings,
    setOrderingSettings, tablesList, setTablesList, qrCodesList, setQrCodesList,
    takeawayQr: activeTakeawayQr(qrCodesList), qrLoadState, reloadTakeawayQr, handleQrUpdated,
    currentTablesState, tablesErrorMessage, isFetchingTables, fetchTablesAndQRs,
  };
}
