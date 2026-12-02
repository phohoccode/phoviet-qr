import {
  storeLogoUrlSchema,
  storeProfileOverrideSchema,
  storeTypeSchema,
} from "@/lib/validations/store-profile";
import {
  STORE_TYPES,
  type KitchenStationConfig,
  type StoreProfileConfig,
  type StoreType,
  type StoreTypePreset,
} from "@/types/contracts/store-profile";

const PHO_NOODLE_PRESET: StoreTypePreset = {
  type: "pho_noodle",
  label: "Quán Phở / Bún / Mì",
  description:
    "Phù hợp quán phở, bún, hủ tiếu với bếp chính cộng dồn số tô và quầy nước riêng.",
  defaultProfile: {
    branding: {
      logoUrl: "/brand/logo.png",
      tagline: "Gọi món nhanh tại bàn & mang đi",
      receiptFooter: "Cảm ơn quý khách đã dùng bữa!",
    },
    kitchen: {
      stations: [
        {
          key: "food",
          label: "Bếp chính",
          shortLabel: "Bếp",
          categoryKeywords: [
            "pho",
            "bun",
            "mi",
            "hu tieu",
            "chao",
            "mon chinh",
            "mon an",
            "mon them",
            "an kem",
            "quay",
            "topping",
          ],
          itemKeywords: [
            "pho",
            "bun",
            "mi ",
            "hu tieu",
            "banh pho",
            "quay",
            "trung",
            "thit",
            "bo vien",
            "tai ",
            "nam ",
            "gau ",
            "gan ",
            "nuoc beo",
            "nuoc dung",
            "nuoc leo",
          ],
          protectedFoodKeywords: [
            "pho",
            "bun",
            "mi ",
            "com",
            "chao",
            "hu tieu",
            "banh pho",
            "banh mi",
            "quay",
            "trung",
            "thit",
            "bo vien",
            "do an",
            "mon an",
            "mon chinh",
            "mon them",
            "an kem",
          ],
        },
        {
          key: "drink",
          label: "Quầy nước",
          shortLabel: "Nước",
          categoryKeywords: [
            "do uong",
            "thuc uong",
            "nuoc",
            "giai khat",
            "tra",
            "ca phe",
            "cafe",
            "coffee",
            "sinh to",
            "pha che",
            "quay nuoc",
            "drink",
            "beverage",
          ],
          itemKeywords: [
            "nuoc mia",
            "tra da",
            "tra dao",
            "tra tac",
            "tra chanh",
            "tra sua",
            "tra ",
            "ca phe",
            "cafe",
            "bac xiu",
            "nuoc ngot",
            "nuoc suoi",
            "nuoc loc",
            "nuoc sam",
            "nuoc cam",
            "nuoc ep",
            "nuoc dua",
            "chanh day",
            "chanh muoi",
            "sua dau nanh",
            "rau ma",
            "sinh to",
            "coca",
            "pepsi",
            "7up",
            "sting",
            "bia ",
            "soda",
          ],
        },
      ],
      defaultStationKey: "food",
      showSummaryBar: true,
      layoutMode: "batch_summary",
      allowStationServe: true,
    },
    features: {
      enableDineIn: true,
      enableTakeaway: true,
      enableStationSplit: true,
      defaultTableEntryMode: "PIN_REQUIRED",
      enableCashTakeaway: true,
    },
  },
  seedPreset: {
    tableLabels: ["Bàn 01", "Bàn 02", "Bàn 03", "Bàn 04", "Bàn 05", "Bàn 06"],
    createTakeawayQr: true,
    categories: [
      {
        name: "Phở & Món chính",
        station: "food",
        items: [
          {
            name: "Phở Bò Truyền Thống",
            description: "Nước dùng ninh xương, chọn thịt theo khẩu vị.",
            priceMode: "variants",
            priceVnd: 45000,
            variants: [
              { name: "Tô nhỏ", priceVnd: 45000, isDefault: true },
              { name: "Tô lớn", priceVnd: 55000, isDefault: false },
              { name: "Đặc biệt", priceVnd: 68000, isDefault: false },
            ],
            options: [
              { name: "Thêm trứng trần", priceDeltaVnd: 8000 },
              { name: "Thêm thịt bò", priceDeltaVnd: 20000 },
              { name: "Không hành", priceDeltaVnd: 0 },
            ],
          },
          {
            name: "Phở Gà Ta",
            description: "Thịt gà ta xé phay, thơm lá chanh.",
            priceMode: "variants",
            priceVnd: 45000,
            variants: [
              { name: "Tô thường", priceVnd: 45000, isDefault: true },
              { name: "Tô đùi đặc biệt", priceVnd: 60000, isDefault: false },
            ],
            options: [
              { name: "Thêm trứng non", priceDeltaVnd: 15000 },
              { name: "Không hành", priceDeltaVnd: 0 },
            ],
          },
        ],
      },
      {
        name: "Món ăn kèm",
        station: "food",
        items: [
          {
            name: "Quẩy giòn (đĩa)",
            description: "Quẩy nóng giòn ăn kèm phở.",
            priceMode: "single",
            priceVnd: 10000,
            options: [],
          },
          {
            name: "Chén nước béo / tiết",
            description: "Gọi thêm ăn kèm.",
            priceMode: "single",
            priceVnd: 12000,
            options: [],
          },
        ],
      },
      {
        name: "Đồ uống",
        station: "drink",
        items: [
          {
            name: "Trà đá",
            description: "Trà đá mát lạnh.",
            priceMode: "single",
            priceVnd: 5000,
            options: [],
          },
          {
            name: "Nước sâm / Nước mía",
            description: "Thức uống giải nhiệt nhà nấu.",
            priceMode: "single",
            priceVnd: 15000,
            options: [{ name: "Ít đá", priceDeltaVnd: 0 }],
          },
        ],
      },
    ],
  },
};

const CAFE_TEA_PRESET: StoreTypePreset = {
  type: "cafe_tea",
  label: "Cà phê / Trà sữa",
  description:
    "Tối ưu cho quầy pha chế với size M/L, tùy chọn đường/đá/topping và thẻ KDS chi tiết từng ly.",
  defaultProfile: {
    branding: {
      logoUrl: null,
      tagline: "Pha chế tươi mới mỗi ngày",
      receiptFooter: "Hẹn gặp lại quý khách!",
    },
    kitchen: {
      stations: [
        {
          key: "bar",
          label: "Quầy pha chế",
          shortLabel: "Pha chế",
          categoryKeywords: [
            "ca phe",
            "cafe",
            "coffee",
            "tra sua",
            "tra",
            "da xay",
            "matcha",
            "sinh to",
            "nuoc ep",
            "do uong",
            "pha che",
          ],
          itemKeywords: [
            "ca phe",
            "bac xiu",
            "espresso",
            "latte",
            "tra sua",
            "tra dao",
            "tra vai",
            "matcha",
            "sinh to",
            "soda",
          ],
        },
        {
          key: "pastry",
          label: "Quầy bánh",
          shortLabel: "Bánh",
          categoryKeywords: [
            "banh",
            "bakery",
            "an vat",
            "snack",
            "mon nhe",
            "trang mieng",
          ],
          itemKeywords: [
            "banh",
            "croissant",
            "tiramisu",
            "mousse",
            "cookie",
            "flan",
          ],
        },
      ],
      defaultStationKey: "bar",
      showSummaryBar: false,
      layoutMode: "ticket_detail",
      allowStationServe: true,
    },
    features: {
      enableDineIn: true,
      enableTakeaway: true,
      enableStationSplit: true,
      defaultTableEntryMode: "QR_QUICK",
      enableCashTakeaway: true,
    },
  },
  seedPreset: {
    tableLabels: ["Bàn 01", "Bàn 02", "Bàn 03", "Bàn 04"],
    createTakeawayQr: true,
    categories: [
      {
        name: "Cà phê",
        station: "bar",
        items: [
          {
            name: "Cà phê sữa đá",
            description: "Cà phê phin đậm đà kết hợp sữa đặc.",
            priceMode: "variants",
            priceVnd: 29000,
            variants: [
              { name: "Size M", priceVnd: 29000, isDefault: true },
              { name: "Size L", priceVnd: 35000, isDefault: false },
            ],
            options: [
              { name: "Ít sữa", priceDeltaVnd: 0 },
              { name: "Ít đá", priceDeltaVnd: 0 },
              { name: "Thêm shot espresso", priceDeltaVnd: 10000 },
            ],
          },
          {
            name: "Cà phê muối",
            description: "Lớp kem muối béo mặn cân bằng vị cà phê.",
            priceMode: "variants",
            priceVnd: 35000,
            variants: [
              { name: "Size M", priceVnd: 35000, isDefault: true },
              { name: "Size L", priceVnd: 42000, isDefault: false },
            ],
            options: [{ name: "Thêm kem muối", priceDeltaVnd: 8000 }],
          },
        ],
      },
      {
        name: "Trà sữa & Trà trái cây",
        station: "bar",
        items: [
          {
            name: "Trà sữa Ô Long",
            description: "Trà ô long rang thơm, vị béo thanh.",
            priceMode: "variants",
            priceVnd: 36000,
            variants: [
              { name: "Size M", priceVnd: 36000, isDefault: true },
              { name: "Size L", priceVnd: 44000, isDefault: false },
            ],
            options: [
              { name: "50% đường", priceDeltaVnd: 0 },
              { name: "50% đá", priceDeltaVnd: 0 },
              { name: "Trân châu trắng", priceDeltaVnd: 8000 },
              { name: "Kem cheese", priceDeltaVnd: 10000 },
            ],
          },
          {
            name: "Trà đào cam sả",
            description: "Trà đen ủ lạnh cùng đào miếng giòn.",
            priceMode: "variants",
            priceVnd: 35000,
            variants: [
              { name: "Size M", priceVnd: 35000, isDefault: true },
              { name: "Size L", priceVnd: 42000, isDefault: false },
            ],
            options: [
              { name: "Ít ngọt", priceDeltaVnd: 0 },
              { name: "Thêm đào miếng", priceDeltaVnd: 10000 },
            ],
          },
        ],
      },
      {
        name: "Bánh ngọt",
        station: "pastry",
        items: [
          {
            name: "Croissant bơ Pháp",
            description: "Nướng giòn thơm bơ mỗi sáng.",
            priceMode: "single",
            priceVnd: 32000,
            options: [{ name: "Hâm nóng", priceDeltaVnd: 0 }],
          },
        ],
      },
    ],
  },
};

const RICE_BISTRO_PRESET: StoreTypePreset = {
  type: "rice_bistro",
  label: "Quán Cơm / Đồ ăn nhanh",
  description:
    "Phù hợp quán cơm văn phòng, cơm tấm, đồ ăn trưa với bếp nấu và quầy nước.",
  defaultProfile: {
    branding: {
      logoUrl: null,
      tagline: "Cơm ngon nóng hổi mỗi ngày",
      receiptFooter: "Cảm ơn quý khách, chúc ngon miệng!",
    },
    kitchen: {
      stations: [
        {
          key: "kitchen",
          label: "Bếp nấu",
          shortLabel: "Bếp",
          categoryKeywords: [
            "com",
            "mon man",
            "canh",
            "xao",
            "kho",
            "chien",
            "mon chinh",
            "mon them",
          ],
          itemKeywords: ["com", "suon", "ga", "ca", "thit", "trung", "canh"],
          protectedFoodKeywords: [
            "com",
            "suon",
            "ga",
            "thit",
            "trung",
            "canh",
            "mon man",
          ],
        },
        {
          key: "drink",
          label: "Quầy nước",
          shortLabel: "Nước",
          categoryKeywords: [
            "do uong",
            "nuoc",
            "giai khat",
            "tra",
            "ca phe",
            "drink",
          ],
          itemKeywords: [
            "tra tac",
            "tra da",
            "nuoc mia",
            "nuoc ngot",
            "coca",
            "pepsi",
            "nuoc suoi",
          ],
        },
      ],
      defaultStationKey: "kitchen",
      showSummaryBar: true,
      layoutMode: "batch_summary",
      allowStationServe: true,
    },
    features: {
      enableDineIn: true,
      enableTakeaway: true,
      enableStationSplit: true,
      defaultTableEntryMode: "PIN_REQUIRED",
      enableCashTakeaway: true,
    },
  },
  seedPreset: {
    tableLabels: ["Bàn 01", "Bàn 02", "Bàn 03", "Bàn 04", "Bàn 05", "Bàn 06"],
    createTakeawayQr: true,
    categories: [
      {
        name: "Cơm phần",
        station: "kitchen",
        items: [
          {
            name: "Cơm tấm Sườn Bì Chả",
            description: "Sườn nướng mật ong, bì, chả trứng và đồ chua.",
            priceMode: "single",
            priceVnd: 52000,
            options: [
              { name: "Thêm cơm", priceDeltaVnd: 5000 },
              { name: "Thêm trứng ốp la", priceDeltaVnd: 8000 },
              { name: "Không mỡ hành", priceDeltaVnd: 0 },
            ],
          },
          {
            name: "Cơm Gà Xối Mỡ",
            description: "Đùi gà chiên giòn, cơm chiên tỏi thơm.",
            priceMode: "single",
            priceVnd: 48000,
            options: [{ name: "Thêm cơm", priceDeltaVnd: 5000 }],
          },
        ],
      },
      {
        name: "Canh & Món thêm",
        station: "kitchen",
        items: [
          {
            name: "Canh chua cá / thịt bằm",
            description: "Chén canh nóng ăn kèm cơm.",
            priceMode: "single",
            priceVnd: 12000,
            options: [],
          },
        ],
      },
      {
        name: "Nước giải khát",
        station: "drink",
        items: [
          {
            name: "Trà tắc mật ong",
            description: "Ly lớn mát lạnh.",
            priceMode: "single",
            priceVnd: 15000,
            options: [{ name: "Ít đá", priceDeltaVnd: 0 }],
          },
        ],
      },
    ],
  },
};

const HOTPOT_GRILL_PRESET: StoreTypePreset = {
  type: "hotpot_grill",
  label: "Quán Lẩu / Nướng / Quán ăn",
  description:
    "Chia 3 khu bếp nóng, bếp nướng và quầy bia/nước cho mô hình gọi món tại bàn.",
  defaultProfile: {
    branding: {
      logoUrl: null,
      tagline: "Lẩu nướng tại bàn — Tươi ngon mỗi tối",
      receiptFooter: "Cảm ơn quý khách đã ủng hộ!",
    },
    kitchen: {
      stations: [
        {
          key: "kitchen",
          label: "Bếp nóng & Lẩu",
          shortLabel: "Bếp nóng",
          categoryKeywords: ["lau", "bep nong", "xao", "chien", "khai vi"],
          itemKeywords: ["lau", "mi xao", "com chien", "khoai tay"],
          protectedFoodKeywords: ["lau", "nuong", "thit", "hai san", "rau"],
        },
        {
          key: "grill",
          label: "Bếp nướng",
          shortLabel: "Nướng",
          categoryKeywords: ["nuong", "bbq", "xien"],
          itemKeywords: ["nuong", "ba chi", "bach tuoc", "xien"],
        },
        {
          key: "bar",
          label: "Quầy bia & nước",
          shortLabel: "Bia/Nước",
          categoryKeywords: ["bia", "do uong", "nuoc", "ruou", "giai khat"],
          itemKeywords: ["bia", "tiger", "heineken", "coca", "nuoc ngot", "tra da"],
        },
      ],
      defaultStationKey: "kitchen",
      showSummaryBar: true,
      layoutMode: "batch_summary",
      allowStationServe: true,
    },
    features: {
      enableDineIn: true,
      enableTakeaway: false,
      enableStationSplit: true,
      defaultTableEntryMode: "PIN_REQUIRED",
      enableCashTakeaway: false,
    },
  },
  seedPreset: {
    tableLabels: [
      "Bàn 01",
      "Bàn 02",
      "Bàn 03",
      "Bàn 04",
      "Bàn 05",
      "Bàn 06",
      "Bàn 07",
      "Bàn 08",
    ],
    createTakeawayQr: false,
    categories: [
      {
        name: "Lẩu & Món nóng",
        station: "kitchen",
        items: [
          {
            name: "Lẩu Thái Hải Sản",
            description: "Nước lẩu chua cay, tôm mực nghêu và rau bún.",
            priceMode: "variants",
            priceVnd: 199000,
            variants: [
              { name: "Nồi nhỏ (2 người)", priceVnd: 199000, isDefault: true },
              { name: "Nồi lớn (4 người)", priceVnd: 299000, isDefault: false },
            ],
            options: [
              { name: "Thêm rau & bún", priceDeltaVnd: 25000 },
              { name: "Ít cay", priceDeltaVnd: 0 },
            ],
          },
        ],
      },
      {
        name: "Món nướng",
        station: "grill",
        items: [
          {
            name: "Ba chỉ bò Mỹ nướng",
            description: "Ướp sốt BBQ hoặc tiêu đen.",
            priceMode: "single",
            priceVnd: 115000,
            options: [
              { name: "Sốt BBQ", priceDeltaVnd: 0 },
              { name: "Sốt cay", priceDeltaVnd: 0 },
            ],
          },
        ],
      },
      {
        name: "Bia & Đồ uống",
        station: "bar",
        items: [
          {
            name: "Nước ngọt các loại",
            description: "Phục vụ kèm đá.",
            priceMode: "single",
            priceVnd: 18000,
            options: [{ name: "Không đá", priceDeltaVnd: 0 }],
          },
        ],
      },
    ],
  },
};

const CUSTOM_PRESET: StoreTypePreset = {
  type: "custom",
  label: "Tùy chỉnh / Quán trống",
  description:
    "Một khu bếp/quầy duy nhất và cấu trúc trống để tự thiết lập toàn bộ thực đơn.",
  defaultProfile: {
    branding: {
      logoUrl: null,
      tagline: "Đặt món nhanh qua mã QR",
      receiptFooter: "Cảm ơn quý khách!",
    },
    kitchen: {
      stations: [
        {
          key: "main",
          label: "Bếp / Quầy chính",
          shortLabel: "Chính",
          categoryKeywords: [],
          itemKeywords: [],
        },
      ],
      defaultStationKey: "main",
      showSummaryBar: true,
      layoutMode: "batch_summary",
      allowStationServe: false,
    },
    features: {
      enableDineIn: true,
      enableTakeaway: true,
      enableStationSplit: false,
      defaultTableEntryMode: "PIN_REQUIRED",
      enableCashTakeaway: true,
    },
  },
  seedPreset: {
    tableLabels: ["Bàn 01", "Bàn 02"],
    createTakeawayQr: true,
    categories: [],
  },
};

export const STORE_TYPE_PRESETS: Record<StoreType, StoreTypePreset> = {
  pho_noodle: PHO_NOODLE_PRESET,
  cafe_tea: CAFE_TEA_PRESET,
  rice_bistro: RICE_BISTRO_PRESET,
  hotpot_grill: HOTPOT_GRILL_PRESET,
  custom: CUSTOM_PRESET,
};

export function normalizeStoreType(raw: unknown): StoreType {
  const parsed = storeTypeSchema.safeParse(raw);
  return parsed.success ? parsed.data : "pho_noodle";
}

export function getStoreTypePreset(storeType: unknown): StoreTypePreset {
  return STORE_TYPE_PRESETS[normalizeStoreType(storeType)];
}

export function listStoreTypePresets(): StoreTypePreset[] {
  return STORE_TYPES.map((type) => STORE_TYPE_PRESETS[type]);
}

function cloneStations(stations: KitchenStationConfig[]): KitchenStationConfig[] {
  return stations.map((station) => ({
    ...station,
    categoryKeywords: [...station.categoryKeywords],
    itemKeywords: [...station.itemKeywords],
    ...(station.protectedFoodKeywords
      ? { protectedFoodKeywords: [...station.protectedFoodKeywords] }
      : {}),
  }));
}

/**
 * Resolve a store's complete runtime profile by layering validated DB overrides
 * on top of the store_type's default preset. Invalid/empty overrides fail safe
 * to the preset defaults so legacy rows (`{}`) always resolve deterministically.
 */
export function resolveStoreProfileConfig(
  storeType: unknown,
  rawProfileConfig: unknown = {},
): StoreProfileConfig {
  const preset = getStoreTypePreset(storeType);
  const defaults = preset.defaultProfile;
  const parsedOverride = storeProfileOverrideSchema.safeParse(rawProfileConfig);
  const override = parsedOverride.success ? parsedOverride.data : {};

  const rawLogo =
    override.branding?.logoUrl !== undefined
      ? override.branding.logoUrl
      : defaults.branding.logoUrl;
  const logoUrl =
    rawLogo && storeLogoUrlSchema.safeParse(rawLogo).success
      ? rawLogo
      : rawLogo === null
        ? null
        : defaults.branding.logoUrl;

  const stations =
    override.kitchen?.stations && override.kitchen.stations.length > 0
      ? cloneStations(override.kitchen.stations)
      : cloneStations(defaults.kitchen.stations);

  const requestedDefaultStation =
    override.kitchen?.defaultStationKey ?? defaults.kitchen.defaultStationKey;
  const defaultStationKey = stations.some(
    (s) => s.key === requestedDefaultStation,
  )
    ? requestedDefaultStation
    : stations[0].key;

  return {
    branding: {
      logoUrl,
      tagline:
        override.branding?.tagline !== undefined
          ? override.branding.tagline
          : defaults.branding.tagline,
      receiptFooter:
        override.branding?.receiptFooter !== undefined
          ? override.branding.receiptFooter
          : defaults.branding.receiptFooter,
    },
    kitchen: {
      stations,
      defaultStationKey,
      showSummaryBar:
        override.kitchen?.showSummaryBar ?? defaults.kitchen.showSummaryBar,
      layoutMode: override.kitchen?.layoutMode ?? defaults.kitchen.layoutMode,
      allowStationServe:
        override.kitchen?.allowStationServe ??
        defaults.kitchen.allowStationServe,
    },
    features: {
      enableDineIn:
        override.features?.enableDineIn ?? defaults.features.enableDineIn,
      enableTakeaway:
        override.features?.enableTakeaway ?? defaults.features.enableTakeaway,
      enableStationSplit:
        override.features?.enableStationSplit ??
        defaults.features.enableStationSplit,
      defaultTableEntryMode:
        override.features?.defaultTableEntryMode ??
        defaults.features.defaultTableEntryMode,
      enableCashTakeaway:
        override.features?.enableCashTakeaway ??
        defaults.features.enableCashTakeaway,
    },
  };
}

function normalizeViText(input: string | null | undefined): string {
  if (!input) return "";
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .trim();
}

/**
 * Resolve an order line's kitchen station dynamically using the store's profile.
 * Explicit category `station` wins when it matches one of the store's configured
 * stations; otherwise falls back to keyword classification and defaultStationKey.
 */
export function resolveStationForStoreLine(
  profile: StoreProfileConfig,
  input: {
    station?: string | null;
    categoryName?: string | null;
    name: string;
  },
): string {
  const { stations, defaultStationKey } = profile.kitchen;
  if (input.station && stations.some((s) => s.key === input.station)) {
    return input.station;
  }

  const normCat = ` ${normalizeViText(input.categoryName)} `;
  const normItem = ` ${normalizeViText(input.name)} `;

  const defaultStation =
    stations.find((s) => s.key === defaultStationKey) ?? stations[0];
  const protectedKeywords = defaultStation?.protectedFoodKeywords ?? [];
  const isItemProtected =
    protectedKeywords.length > 0 &&
    protectedKeywords.some((kw) => normItem.includes(kw));
  const isCatProtected =
    protectedKeywords.length > 0 &&
    normCat.trim().length > 0 &&
    protectedKeywords.some((kw) => normCat.includes(kw));

  const secondaryStations = stations.filter(
    (s) => s.key !== defaultStationKey,
  );

  if (normCat.trim().length > 0 && !isCatProtected) {
    for (const station of secondaryStations) {
      if (station.categoryKeywords.some((kw) => normCat.includes(kw))) {
        if (isItemProtected) return defaultStationKey;
        return station.key;
      }
    }
  }

  if (isCatProtected || isItemProtected) {
    return defaultStationKey;
  }

  for (const station of secondaryStations) {
    if (station.itemKeywords.some((kw) => normItem.includes(kw))) {
      return station.key;
    }
  }

  return defaultStationKey;
}
