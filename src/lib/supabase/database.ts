/** P1-C02 persistence types, not API DTO copies. Regenerate when schema grows. */
type Timestamps = { created_at: string; updated_at: string };
type StoreRow = Timestamps & {
  id: string;
  name: string;
  timezone: string;
  accepting_orders: boolean;
  version: number;
  store_type: string;
  status: "active" | "suspended";
  slug: string | null;
  profile_config: Record<string, unknown>;
};
type MembershipRow = { store_id: string; auth_user_id: string; role: "owner"; created_at: string };
type PlatformAdminRow = Timestamps & {
  auth_user_id: string;
  label: string | null;
  active: boolean;
};
type AdminAuditLogRow = {
  id: string;
  admin_user_id: string;
  action: string;
  target_store_id: string | null;
  target_user_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
};
type TableRow = Timestamps & { id: string; store_id: string; label: string; active: boolean };
type QrRow = Timestamps & {
  id: string; store_id: string; type: "table" | "takeaway";
  table_id: string | null; public_code: string; active: boolean;
};
type TableDefinition<Row, Insert, Update> = {
  Row: Row; Insert: Insert; Update: Update; Relationships: [];
};
export type Database = {
  public: {
    Tables: {
      stores: TableDefinition<
        StoreRow,
        {
          id?: string;
          name: string;
          store_type?: string;
          status?: "active" | "suspended";
          slug?: string | null;
          profile_config?: Record<string, unknown>;
        },
        {
          name?: string;
          accepting_orders?: boolean;
          store_type?: string;
          status?: "active" | "suspended";
          slug?: string | null;
          profile_config?: Record<string, unknown>;
        }
      >;
      owner_members: TableDefinition<MembershipRow, never, never>;
      platform_admins: TableDefinition<PlatformAdminRow, never, never>;
      admin_audit_logs: TableDefinition<
        AdminAuditLogRow,
        {
          admin_user_id: string;
          action: string;
          target_store_id?: string | null;
          target_user_id?: string | null;
          metadata?: Record<string, unknown>;
        },
        never
      >;
      dining_tables: TableDefinition<TableRow,
        { store_id: string; label: string; active?: boolean }, { label?: string; active?: boolean }>;
      qr_codes: TableDefinition<QrRow,
        { store_id: string; type: "table" | "takeaway"; table_id: string | null; active?: boolean },
        { active?: boolean }>;
    };
    Views: { [_ in never]: never };
    Functions: { kds_b01_execute: { Args: { action: "snapshot" | "authorize" }; Returns: unknown } };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
