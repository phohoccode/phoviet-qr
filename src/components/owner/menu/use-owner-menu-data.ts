import { useCallback, useEffect, useRef, useState } from 'react';
import type { OwnerMenuItem } from '../../../../docs/contracts/types';
import { fetchOwnerMenu, fetchCategories } from '@/features/owner/api-client';
import type { CategoryItem } from './owner-menu-view-model';

/** One read path for mount, manual refresh and conflict recovery. */
export function useOwnerMenuData() {
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [items, setItems] = useState<OwnerMenuItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const requestVersion = useRef(0);

  const loadMenu = useCallback(async () => {
    const version = ++requestVersion.current;
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const [menu, categories] = await Promise.allSettled([fetchOwnerMenu(true), fetchCategories()]);
      if (version !== requestVersion.current) return;
      if (menu.status !== 'fulfilled' || !menu.value) throw new Error('Không thể tải thực đơn');
      setItems(menu.value.items);
      setCategories(categories.status === 'fulfilled' && categories.value?.length > 0
        ? categories.value : menu.value.categories);
    } catch {
      if (version !== requestVersion.current) return;
      setCategories([]);
      setItems([]);
      setErrorMessage('Không thể tải thực đơn chủ quán từ máy chủ.');
    } finally {
      if (version === requestVersion.current) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    queueMicrotask(() => { if (mounted) void loadMenu(); });
    return () => { mounted = false; requestVersion.current += 1; };
  }, [loadMenu]);

  return { categories, setCategories, items, setItems, isLoading, errorMessage, loadMenu };
}
