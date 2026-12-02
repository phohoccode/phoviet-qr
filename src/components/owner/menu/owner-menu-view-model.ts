import type { MenuCategory, OwnerMenuItem } from '@contracts';

export type CategoryItem = MenuCategory & {
  active: boolean;
  station?: string | null;
  updatedAt?: string;
};
export type StatusFilter = 'all' | 'available' | 'out_of_stock' | 'hidden';

function removeVietnameseDiacritics(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}


export function filterOwnerMenuItems(
  items: readonly OwnerMenuItem[],
  selectedCategoryId: string,
  statusFilter: StatusFilter,
  searchQuery: string,
): OwnerMenuItem[] {
    const normalizedQuery = removeVietnameseDiacritics(searchQuery.trim());

    return items.filter((item) => {
      // Lọc danh mục
      if (selectedCategoryId !== 'all' && item.categoryId !== selectedCategoryId) {
        return false;
      }

      // Lọc trạng thái
      if (statusFilter === 'available' && (!item.active || !item.available)) {
        return false;
      }
      if (statusFilter === 'out_of_stock' && (!item.active || item.available)) {
        return false;
      }
      if (statusFilter === 'hidden' && item.active) {
        return false;
      }

      // Lọc từ khóa tìm kiếm
      if (normalizedQuery) {
        const normName = removeVietnameseDiacritics(item.name);
        const normDesc = item.description ? removeVietnameseDiacritics(item.description) : '';
        if (!normName.includes(normalizedQuery) && !normDesc.includes(normalizedQuery)) {
          return false;
        }
      }

      return true;
    });
}
