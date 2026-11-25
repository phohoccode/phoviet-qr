export type KitchenStation = "food" | "drink";
export type KitchenStationFilter = "all" | KitchenStation;

export const STATION_LABELS: Record<KitchenStation, string> = {
  food: "Đồ ăn",
  drink: "Đồ uống (Dì 2)",
};

export const KDS_STATION_FILTER_LABELS: Record<KitchenStationFilter, string> = {
  all: "Tất cả",
  food: "Bếp Phở",
  drink: "Quầy Nước (Dì 2)",
};

function normalizeVi(input: string | null | undefined): string {
  if (!input) return "";
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .trim();
}

const FOOD_PROTECT_PATTERNS = [
  "pho",
  "bun",
  "mi ",
  "com",
  "chao",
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
  "nuoc tiet",
  "chen nuoc",
  "do an",
  "mon an",
  "mon chinh",
  "mon them",
  "an kem",
  "topping",
];

const DRINK_CATEGORY_PATTERNS = [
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
  "di 2",
  "quay nuoc",
  "drink",
  "beverage",
];

const DRINK_ITEM_PATTERNS = [
  "nuoc mia",
  "tra da",
  "tra dao",
  "tra tac",
  "tra chanh",
  "tra sua",
  "tra vai",
  "tra sen",
  "tra gung",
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
  "dua tuoi",
  "chanh day",
  "chanh muoi",
  "sua dau nanh",
  "sua bap",
  "rau ma",
  "sinh to",
  "coca",
  "pepsi",
  "7up",
  "sting",
  "redbull",
  "bo huc",
  "bia ",
  "soda",
];

/**
 * Phân loại dòng món thuộc Bếp Phở ("food") hay Quầy Nước Dì 2 ("drink").
 * Ưu tiên trường `station` từ server; nếu chưa có thì suy luận nhất quán từ tên danh mục & tên món.
 */
export function resolveOrderLineStation(input: {
  station?: KitchenStation | null;
  categoryName?: string | null;
  name: string;
}): KitchenStation {
  if (input.station === "food" || input.station === "drink") {
    return input.station;
  }

  const normCat = ` ${normalizeVi(input.categoryName)} `;
  const normItem = ` ${normalizeVi(input.name)} `;

  if (normCat.trim().length > 0) {
    const isCatFoodProtected = FOOD_PROTECT_PATTERNS.some((kw) =>
      normCat.includes(kw),
    );
    if (!isCatFoodProtected) {
      const isCatDrink = DRINK_CATEGORY_PATTERNS.some((kw) =>
        normCat.includes(kw),
      );
      if (isCatDrink) {
        // Nếu danh mục gộp như "Trà và bánh", kiểm tra xem tên món có phải bánh/phở không
        if (FOOD_PROTECT_PATTERNS.some((kw) => normItem.includes(kw))) {
          return "food";
        }
        return "drink";
      }
    }
    if (isCatFoodProtected) {
      return "food";
    }
  }

  if (FOOD_PROTECT_PATTERNS.some((kw) => normItem.includes(kw))) {
    return "food";
  }

  if (DRINK_ITEM_PATTERNS.some((kw) => normItem.includes(kw))) {
    return "drink";
  }

  return "food";
}

export function parseKitchenStationParam(
  raw: string | null | undefined,
): KitchenStationFilter {
  if (!raw) return "all";
  const clean = raw.trim().toLowerCase();
  if (clean === "food" || clean === "bep" || clean === "pho") return "food";
  if (clean === "drink" || clean === "drinks" || clean === "nuoc" || clean === "bar") {
    return "drink";
  }
  return "all";
}
