import type {
  MenuPriceMode,
  MenuVariant,
  MenuVariantWrite,
  MenuItem,
} from '../../../docs/contracts/types';

export type { MenuPriceMode, MenuVariant, MenuVariantWrite };

/**
 * Định dạng nhãn dòng món kết hợp tên món và tên size / biến thể.
 * Tránh lặp lại nếu snapshot name đã chứa sẵn tên biến thể.
 */
export function formatOrderLineVariantLabel(name: string, variantName?: string | null): string {
  if (!variantName || !variantName.trim()) return name;
  const trimmedVariant = variantName.trim();
  if (name.toLowerCase().includes(trimmedVariant.toLowerCase())) {
    return name;
  }
  return `${name} — ${trimmedVariant}`;
}

/**
 * Kết quả phân tích hiển thị giá cho thẻ món ăn (Owner card & Customer card)
 */
export interface MenuItemPriceDisplayInfo {
  isVariants: boolean;
  hasActiveVariants: boolean;
  countActiveVariants: number;
  totalVariants: number;
  displayPrice: string;
  minPriceVnd: number | null;
  formattedMinPrice: string | null;
  rawPriceVnd: number;
}

/**
 * Tính toán thông tin hiển thị giá chuẩn cho MenuItem hoặc OwnerMenuItem.
 * - Mode 'single': hiển thị giá cố định trực tiếp (ví dụ: "35.000 đ").
 * - Mode 'variants':
 *   - Nếu có ít nhất 1 biến thể đang kích hoạt (isActive): hiển thị "Từ {minPrice} đ" và đếm số biến thể đang bán.
 *   - Nếu không có biến thể nào kích hoạt: hiển thị "Chưa có size đang bán".
 */
export function getMenuItemPriceDisplay(
  item: Pick<MenuItem, 'priceVnd'> & {
    priceMode?: MenuPriceMode;
    variants?: MenuVariant[];
  }
): MenuItemPriceDisplayInfo {
  const isVariants = item.priceMode === 'variants';
  const rawPriceVnd = typeof item.priceVnd === 'number' ? item.priceVnd : 0;

  if (!isVariants) {
    const formatted = new Intl.NumberFormat('vi-VN').format(rawPriceVnd) + ' đ';
    return {
      isVariants: false,
      hasActiveVariants: true,
      countActiveVariants: 0,
      totalVariants: 0,
      displayPrice: formatted,
      minPriceVnd: rawPriceVnd,
      formattedMinPrice: formatted,
      rawPriceVnd,
    };
  }

  const variants = item.variants || [];
  const activeVariants = variants.filter((v) => v.isActive !== false);
  const totalVariants = variants.length;
  const countActiveVariants = activeVariants.length;
  const hasActiveVariants = countActiveVariants > 0;

  if (!hasActiveVariants) {
    return {
      isVariants: true,
      hasActiveVariants: false,
      countActiveVariants: 0,
      totalVariants,
      displayPrice: 'Chưa có size đang bán',
      minPriceVnd: null,
      formattedMinPrice: null,
      rawPriceVnd,
    };
  }

  const minPriceVnd = Math.min(...activeVariants.map((v) => v.priceVnd));
  const formattedMin = new Intl.NumberFormat('vi-VN').format(minPriceVnd) + ' đ';

  return {
    isVariants: true,
    hasActiveVariants: true,
    countActiveVariants,
    totalVariants,
    displayPrice: `Từ ${formattedMin}`,
    minPriceVnd,
    formattedMinPrice: formattedMin,
    rawPriceVnd,
  };
}

/**
 * Gợi ý 3 size chuẩn cho nút "Tạo nhanh 3 size"
 * Lưu ý: Không điền giá giả; giá khởi tạo là 0 VND để người dùng tự nhập.
 */
export const QUICK_PRESET_SIZES: ReadonlyArray<Omit<MenuVariantWrite, 'id'>> = [
  { name: 'Thường', priceVnd: 0, isDefault: true, isActive: true, sortOrder: 1 },
  { name: 'Vừa', priceVnd: 0, isDefault: false, isActive: true, sortOrder: 2 },
  { name: 'Đặc biệt', priceVnd: 0, isDefault: false, isActive: true, sortOrder: 3 },
];
