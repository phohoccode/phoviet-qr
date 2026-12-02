export const STORE_TYPES = [
  "pho_noodle",
  "cafe_tea",
  "rice_bistro",
  "hotpot_grill",
  "custom",
] as const;

export type StoreType = (typeof STORE_TYPES)[number];

export const STORE_STATUSES = ["active", "suspended"] as const;
export type StoreStatus = (typeof STORE_STATUSES)[number];

export type KitchenLayoutMode = "batch_summary" | "ticket_detail";

export type DefaultTableEntryMode =
  | "PIN_REQUIRED"
  | "QR_QUICK"
  | "QR_QUICK_WITH_LOCATION";

export interface KitchenStationConfig {
  key: string;
  label: string;
  shortLabel?: string;
  categoryKeywords: string[];
  itemKeywords: string[];
  protectedFoodKeywords?: string[];
}

export interface StoreKitchenProfile {
  stations: KitchenStationConfig[];
  defaultStationKey: string;
  showSummaryBar: boolean;
  layoutMode: KitchenLayoutMode;
  allowStationServe: boolean;
}

export interface StoreBrandingProfile {
  logoUrl: string | null;
  tagline: string | null;
  receiptFooter: string | null;
}

export interface StoreFeaturesProfile {
  enableDineIn: boolean;
  enableTakeaway: boolean;
  enableStationSplit: boolean;
  defaultTableEntryMode: DefaultTableEntryMode;
  enableCashTakeaway: boolean;
}

export interface StoreProfileConfig {
  branding: StoreBrandingProfile;
  kitchen: StoreKitchenProfile;
  features: StoreFeaturesProfile;
}

export interface StoreProfileOverride {
  branding?: Partial<StoreBrandingProfile>;
  kitchen?: Partial<StoreKitchenProfile>;
  features?: Partial<StoreFeaturesProfile>;
}

export interface StoreSeedOptionPreset {
  name: string;
  priceDeltaVnd: number;
  active?: boolean;
}

export interface StoreSeedVariantPreset {
  name: string;
  priceVnd: number;
  isDefault: boolean;
  isActive?: boolean;
}

export interface StoreSeedItemPreset {
  name: string;
  description?: string | null;
  priceMode: "single" | "variants";
  priceVnd: number;
  available?: boolean;
  variants?: StoreSeedVariantPreset[];
  options?: StoreSeedOptionPreset[];
}

export interface StoreSeedCategoryPreset {
  name: string;
  station: string;
  items: StoreSeedItemPreset[];
}

export interface StoreSeedPreset {
  tableLabels: string[];
  createTakeawayQr: boolean;
  categories: StoreSeedCategoryPreset[];
}

export interface StoreTypePreset {
  type: StoreType;
  label: string;
  description: string;
  defaultProfile: StoreProfileConfig;
  seedPreset: StoreSeedPreset;
}

export interface StoreRuntimeRecord {
  id: string;
  name: string;
  slug: string | null;
  storeType: StoreType;
  status: StoreStatus;
  timezone: string;
  acceptingOrders: boolean;
  profileConfig: StoreProfileConfig;
}
