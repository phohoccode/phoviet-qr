import { useCallback, useEffect, useRef, useState } from 'react';
import type { OwnerMenuItem } from '../../../../docs/contracts/types';
import { fetchOwnerMenu } from '@/features/owner/api-client';
import type { CategoryItem } from './owner-menu-view-model';

/** One read path for mount, manual refresh and conflict recovery. */
export function useOwnerMenuData() {
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [items, setItems] = useState<OwnerMenuItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const requestVersion = useRef(0);
  const hasLoadedRef = useRef(false);

  const loadMenu = useCallback(async () => {
    const version = ++requestVersion.current;
    if (hasLoadedRef.current) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    setErrorMessage(null);
    try {
      const menu = await fetchOwnerMenu(true);
      if (version !== requestVersion.current) return;
      setItems(menu.items);
      setCategories(menu.categories);
      hasLoadedRef.current = true;
    } catch {
      if (version !== requestVersion.current) return;
      if (!hasLoadedRef.current) {
        setCategories([]);
        setItems([]);
        setErrorMessage('Không thể tải thực đơn của quán.');
      }
    } finally {
      if (version === requestVersion.current) {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    queueMicrotask(() => { if (mounted) void loadMenu(); });
    return () => { mounted = false; requestVersion.current += 1; };
  }, [loadMenu]);

  return {
    categories,
    setCategories,
    items,
    setItems,
    isLoading,
    isRefreshing,
    errorMessage,
    loadMenu,
  };
}
