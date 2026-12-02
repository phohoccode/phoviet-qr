import { useState, useEffect, useRef, useCallback, type FormEvent } from 'react';
import {
  createCategory,
  fetchCategories,
  updateCategory,
  MenuApiError,
} from '@/features/owner/api-client';
import { useAnimatedDialogClose } from '../use-animated-dialog-close';
import type { OwnerCategoryDialogProps } from './OwnerCategoryDialog';

/** Category draft, validation and confirmed create/update through the owner adapter. */
export function useOwnerCategoryForm({
  isOpen,
  onClose,
  categoryToEdit = null,
  onCategoryCreated,
  onCategoryUpdated,
  existingCategoriesCount = 0,
  stations,
  defaultStationKey,
}: OwnerCategoryDialogProps) {
  const isEditMode = Boolean(categoryToEdit);
  const initialStation = defaultStationKey || stations?.[0]?.key || '';
  const pendingRequestIdRef = useRef<string | null>(null);
  const [name, setName] = useState<string>(categoryToEdit?.name ?? '');
  const [sortOrder, setSortOrder] = useState<number>(
    categoryToEdit?.sortOrder ?? existingCategoriesCount + 1,
  );
  const [station, setStation] = useState<string>(
    categoryToEdit ? (categoryToEdit.station ?? '') : initialStation,
  );
  const [isActive, setIsActive] = useState<boolean>(
    categoryToEdit ? categoryToEdit.active : true,
  );
  const [resolvedUpdatedAt, setResolvedUpdatedAt] = useState<string | null>(
    categoryToEdit?.updatedAt ?? null,
  );
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [prevOpenKey, setPrevOpenKey] = useState<string>('');
  const currentOpenKey = isOpen ? `${categoryToEdit?.id ?? 'create'}` : 'closed';
  if (currentOpenKey !== prevOpenKey) {
    setPrevOpenKey(currentOpenKey);
    if (isOpen) {
      setName(categoryToEdit?.name ?? '');
      setSortOrder(categoryToEdit?.sortOrder ?? existingCategoriesCount + 1);
      setStation(categoryToEdit ? (categoryToEdit.station ?? '') : initialStation);
      setIsActive(categoryToEdit ? categoryToEdit.active : true);
      setResolvedUpdatedAt(categoryToEdit?.updatedAt ?? null);
      setFieldError(null);
      setServerError(null);
      setSuccessMessage(null);
    }
  }

  // Reset requestId khi dialog mở; nếu đang sửa mà thiếu updatedAt thì tải trước metadata danh mục
  useEffect(() => {
    if (!isOpen) return;
    pendingRequestIdRef.current = null;
    if (!categoryToEdit || categoryToEdit.updatedAt) return;

    let cancelled = false;
    void fetchCategories()
      .then((list) => {
        if (cancelled) return;
        const fresh = list.find((c) => c.id === categoryToEdit.id);
        if (!fresh) return;
        setResolvedUpdatedAt(fresh.updatedAt);
        setStation((prev) => (prev === '' && fresh.station ? fresh.station : prev));
      })
      .catch(() => {
        // Sẽ fallback lấy lại khi bấm lưu nếu cần
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, categoryToEdit]);

  const { isClosing, handleAnimatedClose: closeDialog } = useAnimatedDialogClose(onClose);
  const handleAnimatedClose = useCallback(() => {
    if (!isSubmitting) closeDialog();
  }, [isSubmitting, closeDialog]);
  const successTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (successTimer.current) clearTimeout(successTimer.current); }, []);

  // Đóng khi nhấn Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen && !isSubmitting) {
        handleAnimatedClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSubmitting, handleAnimatedClose]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFieldError(null);
    setServerError(null);
    setSuccessMessage(null);

    const trimmedName = name.trim();
    if (!trimmedName || trimmedName.length > 120) {
      setFieldError('Tên danh mục bắt buộc từ 1 đến 120 ký tự.');
      return;
    }

    setIsSubmitting(true);

    if (!pendingRequestIdRef.current) {
      pendingRequestIdRef.current = crypto.randomUUID();
    }
    const requestId = pendingRequestIdRef.current;

    try {
      if (categoryToEdit) {
        let expectedUpdatedAt = categoryToEdit.updatedAt ?? resolvedUpdatedAt;
        if (!expectedUpdatedAt) {
          const freshList = await fetchCategories();
          const fresh = freshList.find((c) => c.id === categoryToEdit.id);
          if (!fresh?.updatedAt) {
            setIsSubmitting(false);
            setServerError('Không tìm thấy phiên bản mới nhất của danh mục để cập nhật.');
            return;
          }
          expectedUpdatedAt = fresh.updatedAt;
          setResolvedUpdatedAt(expectedUpdatedAt);
        }

        const updatedCategory = await updateCategory(categoryToEdit.id, {
          requestId,
          expectedUpdatedAt,
          name: trimmedName,
          sortOrder: Number(sortOrder) || 1,
          active: isActive,
          station: station ? station : null,
        });

        pendingRequestIdRef.current = null;
        setSuccessMessage('Đã cập nhật danh mục thành công!');
        onCategoryUpdated?.(updatedCategory);
        successTimer.current = setTimeout(() => {
          setIsSubmitting(false);
          onClose();
        }, 450);
        return;
      }

      const newCategory = await createCategory({
        name: trimmedName,
        sortOrder: Number(sortOrder) || 1,
        active: isActive,
        requestId,
        ...(station ? { station } : {}),
      });

      pendingRequestIdRef.current = null;
      setSuccessMessage('Đã thêm danh mục thành công!');
      onCategoryCreated?.(newCategory);
      successTimer.current = setTimeout(() => {
        setIsSubmitting(false);
        onClose();
      }, 450);
    } catch (err: unknown) {
      setIsSubmitting(false);

      if (err instanceof MenuApiError) {
        if (err.status === 409 || err.error.code === 'INVALID_STATE_TRANSITION') {
          pendingRequestIdRef.current = null;
          setServerError('Danh mục vừa thay đổi ở nơi khác. Vui lòng đóng và mở lại để đồng bộ.');
        } else if (err.status === 422) {
          setServerError(
            err.error.message || 'Tên danh mục đã tồn tại trong quán hoặc không hợp lệ.'
          );
        } else if (err.status === 429) {
          setServerError('Thao tác quá thường xuyên. Vui lòng thử lại sau giây lát.');
        } else if (err.status === 400) {
          setServerError(err.error.message || 'Dữ liệu danh mục không hợp lệ.');
          pendingRequestIdRef.current = null;
        } else {
          setServerError(err.error.message || 'Không thể lưu danh mục. Vui lòng thử lại.');
        }
        return;
      }

      setServerError('Không thể kết nối với hệ thống. Vui lòng kiểm tra mạng.');
    }
  };

  return {
    isEditMode, name, setName, sortOrder, setSortOrder, station, setStation, isActive, setIsActive, isSubmitting,
    fieldError, setFieldError, serverError, successMessage, isClosing,
    handleAnimatedClose, handleSubmit,
  };
}
