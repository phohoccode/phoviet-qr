import type { TableEntryMode, TableOrderingAccess } from "@contracts";

export type TableUnverifiedReason =
  | "session_unopened"
  | "grant_expired"
  | "admission_disabled"
  | "location_required"
  | "pin_required"
  | "verification_unavailable";

export function resolveTableUnverifiedReason({
  orderingAccess,
  effectiveTableEntryMode,
  requiresPinEntry,
}: {
  orderingAccess?: TableOrderingAccess;
  effectiveTableEntryMode?: TableEntryMode;
  requiresPinEntry?: boolean;
}): TableUnverifiedReason {
  if (orderingAccess === "session_closed") return "session_unopened";
  if (orderingAccess === "grant_expired") return "grant_expired";
  if (orderingAccess === "admission_disabled") return "admission_disabled";
  if (
    effectiveTableEntryMode === "QR_QUICK_WITH_LOCATION" &&
    !requiresPinEntry
  ) {
    return "location_required";
  }
  if (effectiveTableEntryMode === "QR_QUICK" && !requiresPinEntry) {
    return "verification_unavailable";
  }
  return "pin_required";
}
