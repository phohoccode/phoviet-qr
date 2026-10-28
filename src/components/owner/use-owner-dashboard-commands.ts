import { useCallback, type Dispatch, type SetStateAction } from 'react';
import type { OwnerTable, OwnerQrCode } from '@/types/contracts/table-qr';
import { recoverOwnerTableSession, closeEmptyOwnerSession } from '@/features/owner/api-client';
import type { TableManagementViewProps } from './tables/TableManagementView';

type Input = {
  tablesList: OwnerTable[];
  setTablesList: Dispatch<SetStateAction<OwnerTable[]>>;
  setQrCodesList: Dispatch<SetStateAction<OwnerQrCode[]>>;
  fetchTablesAndQRs: () => Promise<void>;
};

/** Reconciles confirmed owner commands with dashboard snapshots, then refetches. */
export function useOwnerDashboardCommands({
  tablesList, setTablesList, setQrCodesList, fetchTablesAndQRs,
}: Input) {
  const handleTableCreated = (newTable: OwnerTable) => {
    setTablesList(prev => {
      const existingIdx = prev.findIndex(table => table.id === newTable.id);
      if (existingIdx >= 0) {
        const copy = [...prev];
        copy[existingIdx] = newTable;
        return copy;
      }
      return [...prev, newTable];
    });
    const qr = newTable.qr;
    if (qr) setQrCodesList(prev => [...prev.filter(item => item.id !== qr.id), qr]);
    void fetchTablesAndQRs();
  };

  const handleTableUpdated = (updatedTable: OwnerTable) => {
    setTablesList(prev => prev.map(table => table.id === updatedTable.id ? updatedTable : table));
    const newQr = updatedTable.qr;
    if (newQr) {
      setQrCodesList(prev => {
        const retiredPrev = prev.map(qr =>
          qr.type === 'table' && qr.table?.id === updatedTable.id && qr.id !== newQr.id
            ? { ...qr, active: false, retiredAt: qr.retiredAt || new Date().toISOString() }
            : qr,
        );
        return [...retiredPrev.filter(qr => qr.id !== newQr.id), newQr];
      });
    }
    void fetchTablesAndQRs();
  };

  const handleTransferDevice: NonNullable<TableManagementViewProps['onTransferDevice']> = async (_tableId, sessionId, input) => {
    await recoverOwnerTableSession(sessionId, {
      challenge: input.challenge, requestId: crypto.randomUUID(),
      expectedVersion: input.expectedVersion, reason: input.reason, confirm: true,
    });
    await fetchTablesAndQRs();
  };

  const handleEndEmptySession: NonNullable<TableManagementViewProps['onEndEmptySession']> = async (tableId, sessionId, version) => {
    const target = tablesList.find(table => table.id === tableId);
    await closeEmptyOwnerSession(sessionId, {
      requestId: crypto.randomUUID(), expectedVersion: version,
      reason: target?.session?.pinState === 'expired' ? 'expired' : 'empty', confirm: true,
    });
    if (target) setTablesList(prev => prev.map(table => table.id === tableId ? { ...table, session: null } : table));
    await fetchTablesAndQRs();
  };

  const handleQrUpdated = useCallback((updatedQr: OwnerQrCode) => {
    setQrCodesList(prev => [...prev.filter(qr => qr.type !== 'takeaway'), updatedQr]);
    void fetchTablesAndQRs();
  }, [setQrCodesList, fetchTablesAndQRs]);

  return { handleTableCreated, handleTableUpdated, handleTransferDevice, handleEndEmptySession, handleQrUpdated };
}
