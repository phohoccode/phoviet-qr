import { useRef, useState, type Dispatch, type SetStateAction, type MouseEvent } from 'react';
import type { OwnerMenuItem } from '../../../../docs/contracts/types';
import type { CategoryItem } from './owner-menu-view-model';
import type { OwnerMenuViewProps } from './OwnerMenuView';
import { updateMenuItem, deleteCategory, deleteMenuItem, MenuApiError } from '@/features/owner/api-client';

type Input = Pick<OwnerMenuViewProps, 'onDeleteCategory' | 'onDeleteMenuItem'> & {
  items: OwnerMenuItem[];
  setItems: Dispatch<SetStateAction<OwnerMenuItem[]>>;
  setCategories: Dispatch<SetStateAction<CategoryItem[]>>;
  selectedCategoryId: string;
  setSelectedCategoryId: Dispatch<SetStateAction<string>>;
  setNotification: Dispatch<SetStateAction<{ type: 'success' | 'error'; message: string } | null>>;
  loadMenu: () => Promise<void>;
};

/** Confirmed menu mutations; preserve CAS versions and retry identities. */
export function useOwnerMenuCommands({
  items, setItems, setCategories, selectedCategoryId, setSelectedCategoryId,
  setNotification, loadMenu, onDeleteCategory, onDeleteMenuItem,
}: Input) {
  const [mutatingItemId, setMutatingItemId] = useState<string | null>(null);
  const toggleRequestIdsRef = useRef<Record<string, string>>({});
  const [categoryToDelete, setCategoryToDelete] = useState<{
    category: CategoryItem;
    itemCount: number;
  } | null>(null);
  const [isDeletingCategory, setIsDeletingCategory] = useState(false);
  const [deleteCategoryError, setDeleteCategoryError] = useState<string | null>(null);

  // HF01: Xóa món ăn state
  const [itemToDelete, setItemToDelete] = useState<OwnerMenuItem | null>(null);
  const [isDeletingItem, setIsDeletingItem] = useState(false);
  const [deleteItemError, setDeleteItemError] = useState<string | null>(null);

  const handleRequestDeleteCategory = (cat: CategoryItem) => {
    const count = items.filter((i) => i.categoryId === cat.id).length;
    setDeleteCategoryError(null);
    setCategoryToDelete({ category: cat, itemCount: count });
  };

  const handleConfirmDeleteCategory = async () => {
    if (!categoryToDelete) return;
    const cat = categoryToDelete.category;

    // Kiểm tra xem danh mục có món hay không
    const count = items.filter((i) => i.categoryId === cat.id).length;
    if (count > 0) {
      setDeleteCategoryError('Danh mục vẫn chứa món. Hãy chuyển hoặc xóa các món trước.');
      return;
    }

    setIsDeletingCategory(true);
    setDeleteCategoryError(null);

    try {
      if (onDeleteCategory) {
        await onDeleteCategory(cat.id);
      } else {
        await deleteCategory(cat.id);
      }

      setCategories((prev) => prev.filter((c) => c.id !== cat.id));
      if (selectedCategoryId === cat.id) {
        setSelectedCategoryId('all');
      }
      setNotification({
        type: 'success',
        message: `Đã xóa danh mục "${cat.name}" thành công.`,
      });
      setCategoryToDelete(null);
      void loadMenu();
    } catch (err: unknown) {
      if (err instanceof MenuApiError) {
        if (err.status === 409 || err.status === 400) {
          const msg = 'Danh mục vẫn chứa món. Hãy chuyển hoặc xóa các món trước.';
          setDeleteCategoryError(msg);
          setNotification({ type: 'error', message: msg });
          return;
        }
        const msg = err.error?.message || 'Không thể xóa danh mục trên máy chủ.';
        setDeleteCategoryError(msg);
        setNotification({ type: 'error', message: msg });
      } else {
        const msg = err instanceof Error ? err.message : 'Lỗi kết nối khi xóa danh mục.';
        setDeleteCategoryError(msg);
        setNotification({ type: 'error', message: msg });
      }
    } finally {
      setIsDeletingCategory(false);
    }
  };

  const handleConfirmDeleteItem = async () => {
    if (!itemToDelete) return;
    setIsDeletingItem(true);
    setDeleteItemError(null);

    try {
      if (onDeleteMenuItem) {
        await onDeleteMenuItem(itemToDelete.id);
      } else {
        await deleteMenuItem(itemToDelete.id);
      }

      setItems((prev) => prev.filter((it) => it.id !== itemToDelete.id));
      setNotification({
        type: 'success',
        message: `Đã xóa món "${itemToDelete.name}" thành công.`,
      });
      setItemToDelete(null);
    } catch (err: unknown) {
      const msg =
        err instanceof MenuApiError
          ? err.error?.message || 'Không thể xóa món ăn trên máy chủ.'
          : err instanceof Error
          ? err.message
          : 'Lỗi kết nối khi xóa món ăn.';
      setDeleteItemError(msg);
      setNotification({ type: 'error', message: msg });
    } finally {
      setIsDeletingItem(false);
    }
  };

  const handleToggleAvailable = async (item: OwnerMenuItem, e: MouseEvent) => {
    e.stopPropagation();
    if (mutatingItemId) return;

    const newAvailable = !item.available;
    setMutatingItemId(item.id);

    // Giữ nguyên command requestId qua retry / timeout (UI-02)
    if (!toggleRequestIdsRef.current[item.id]) {
      toggleRequestIdsRef.current[item.id] = crypto.randomUUID();
    }
    const requestId = toggleRequestIdsRef.current[item.id];

    try {
      // Gọi mutation PATCH R16 trực tiếp, giữ nguyên expectedUpdatedAt từ server
      const updated = await updateMenuItem(item.id, {
        requestId,
        expectedUpdatedAt: item.updatedAt,
        available: newAvailable,
      });

      // Thành công -> xóa requestId chờ
      delete toggleRequestIdsRef.current[item.id];

      // Chỉ cập nhật trạng thái switch khi server xác nhận thành công
      setItems((prev) => prev.map((it) => (it.id === item.id ? updated : it)));
      setNotification({
        type: 'success',
        message: `Đã đổi trạng thái "${item.name}" sang ${newAvailable ? 'Còn hàng' : 'Hết hàng'}.`,
      });
    } catch (err: unknown) {
      if (err instanceof MenuApiError && err.status === 409) {
        // CAS conflict: nạp lại menu mới nhất từ server
        delete toggleRequestIdsRef.current[item.id];
        loadMenu();
        setNotification({
          type: 'error',
          message: 'Dữ liệu món đã được cập nhật bởi phiên làm việc khác (CAS stale). Đang làm mới...',
        });
      } else if (err instanceof MenuApiError) {
        delete toggleRequestIdsRef.current[item.id];
        setNotification({
          type: 'error',
          message: err.error.message || `Không thể đổi trạng thái món "${item.name}".`,
        });
      } else {
        // Lỗi mạng: Giữ lại requestId để khi người dùng click lại sẽ replay cùng key (UI-02)
        setNotification({
          type: 'error',
          message: `Lỗi kết nối máy chủ khi cập nhật "${item.name}". Vui lòng thử lại.`,
        });
      }
    } finally {
      setMutatingItemId(null);
    }
  };

  return {
    mutatingItemId, categoryToDelete, setCategoryToDelete, isDeletingCategory,
    deleteCategoryError, itemToDelete, setItemToDelete, isDeletingItem,
    deleteItemError, setDeleteItemError, handleRequestDeleteCategory,
    handleConfirmDeleteCategory, handleConfirmDeleteItem, handleToggleAvailable,
  };
}
