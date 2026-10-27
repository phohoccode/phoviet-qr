import type { OwnerQrCode, OwnerTable } from "@/types/contracts/table-qr";

export type TableFilterMode = "all" | "empty" | "occupied" | "inactive";

/**
 * Selects the QR that the owner should see for a table.
 *
 * Rotation can update the table projection before the QR collection catches
 * up, so the lookup deliberately keeps the table projection fallback and the
 * legacy active fallback used by the original view.
 */
export function getActiveTableQr(
  tableId: string | null | undefined,
  qrCodes: readonly OwnerQrCode[],
  tables: readonly OwnerTable[],
): OwnerQrCode | null {
  if (!tableId) return null;

  const matchingQrs = qrCodes.filter(
    (qr) =>
      qr.type === "table" &&
      qr.table?.id === tableId &&
      qr.active !== false &&
      !qr.retiredAt,
  );
  if (matchingQrs.length > 0) return matchingQrs[matchingQrs.length - 1];

  const matchedTable = tables.find((table) => table.id === tableId);
  if (
    matchedTable?.qr &&
    matchedTable.qr.active !== false &&
    !matchedTable.qr.retiredAt
  ) {
    return matchedTable.qr;
  }

  const anyActive = qrCodes.find(
    (qr) =>
      qr.type === "table" && qr.table?.id === tableId && qr.active !== false,
  );
  return anyActive ?? matchedTable?.qr ?? null;
}

export function filterOwnerTables(
  tables: readonly OwnerTable[],
  searchQuery: string,
  filterMode: TableFilterMode,
): OwnerTable[] {
  const normalizedQuery = searchQuery.toLowerCase().trim();
  return tables.filter((table) => {
    if (!table.label.toLowerCase().includes(normalizedQuery)) return false;
    if (filterMode === "empty") return table.active && table.session === null;
    if (filterMode === "occupied") return table.active && table.session !== null;
    if (filterMode === "inactive") return !table.active;
    return true;
  });
}

export function getOwnerTableCounts(tables: readonly OwnerTable[]) {
  return {
    occupied: tables.filter((table) => table.session !== null).length,
    empty: tables.filter((table) => table.active && table.session === null).length,
    inactive: tables.filter((table) => !table.active).length,
  };
}

export function canDeleteOwnerTable(table: OwnerTable): boolean {
  if (table.session !== null) return false;
  return !("canDelete" in table) || table.canDelete !== false;
}

