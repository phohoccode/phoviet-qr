import type {
  StoreProfileConfig,
  StoreStatus,
  StoreType,
} from "@/types/contracts/store-profile";

export interface AdminKdsDeviceSummary {
  authUserId: string;
  email: string | null;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
  active: boolean;
}

export interface AdminStoreOwnerSummary {
  authUserId: string;
  email: string | null;
  assignedAt: string;
}

export interface AdminStorePayosConfigSummary {
  configured: boolean;
  source: "database" | "env" | "none";
  enabled: boolean;
  clientIdMasked: string | null;
  accountNumberMasked: string | null;
  returnOrigin: string | null;
  updatedAt: string | null;
  hasDbRecord: boolean;
}

export interface AdminStoreSummary {
  id: string;
  name: string;
  slug: string | null;
  storeType: StoreType;
  status: StoreStatus;
  timezone: string;
  acceptingOrders: boolean;
  payosConfigured: boolean;
  payosConfig?: AdminStorePayosConfigSummary;
  createdAt: string;
  updatedAt: string;
  profileConfig: StoreProfileConfig;
  owner: AdminStoreOwnerSummary | null;
  kdsDevices: AdminKdsDeviceSummary[];
  stats: {
    tablesCount: number;
    menuItemsCount: number;
    ordersCount: number;
    activeKdsCount: number;
  };
}

export interface AdminAuditLogItem {
  id: string;
  adminUserId: string;
  adminEmail: string | null;
  action: string;
  targetStoreId: string | null;
  targetStoreName: string | null;
  targetUserId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface AdminStoreTypeOption {
  type: StoreType;
  label: string;
  description: string;
  defaultProfile: StoreProfileConfig;
}

export interface AdminOverviewPayload {
  stores: AdminStoreSummary[];
  auditLogs: AdminAuditLogItem[];
  storeTypes: AdminStoreTypeOption[];
}
