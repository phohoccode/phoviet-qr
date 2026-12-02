import { useState, useEffect, useRef, useCallback, type FormEvent } from 'react';
import { createCategory, MenuApiError } from '@/features/owner/api-client';
import { useAnimatedDialogClose } from '../use-animated-dialog-close';
import type { OwnerCategoryDialogProps } from './OwnerCategoryDialog';

/** Category draft, validation and confirmed save through the owner adapter. */
export function useOwnerCategoryForm({
  isOpen,
  onClose,
  onCategoryCreated,
  existingCategoriesCount = 0,
  stations,
  defaultStationKey,
}: OwnerCategoryDialogProps) {
  const initialStation = defaultStationKey || stations?.[0]?.key || '';
  const pendingRequestIdRef = useRef<string | null>(null);
  const [name, setName] = useState<string>('');
  const [sortOrder, setSortOrder] = useState<number>(existingCategoriesCount + 1);
  const [station, setStation] = useState<string>(initialStation);
  const [isActive, setIsActive] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [prevIsOpen, setPrevIsOpen] = useState<boolean>(isOpen);
  if (isOpen !== prevIsOpen) {
    setPrevIsOpen(isOpen);
    if (isOpen) {
      setName('');
      setSortOrder(existingCategoriesCount + 1);
      setStation(initialStation);
      setIsActive(true);
      setFieldError(null);
      setServerError(null);
      setSuccessMessage(null);
    }
  }

  // Reset requestId khi dialog mở
  useEffect(() => {
    if (isOpen) {
      pendingRequestIdRef.current = null;
    }
  }, [isOpen]);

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
      const newCategory = await createCategory({
        name: trimmedName,
        sortOrder: Number(sortOrder) || 1,
        active: isActive,
        requestId,
        ...(station ? { station } : {}),
      } as Parameters<typeof createCategory>[0]);

      pendingRequestIdRef.current = null;
      setSuccessMessage('Đã thêm danh mục thành công!');
      onCategoryCreated?.(newCategory);
      successTimer.current = setTimeout(() => {
        setIsSubmitting(false);
        onClose();
      }, 700);
    } catch (err: unknown) {
      setIsSubmitting(false);

      if (err instanceof MenuApiError) {
        if (err.status === 422) {
          setServerError(
            err.error.message || 'Tên danh mục đã tồn tại trong quán hoặc không hợp lệ.'
          );
        } else if (err.status === 429) {
          setServerError('Thao tác quá thường xuyên. Vui lòng thử lại sau giây lát.');
        } else if (err.status === 400) {
          setServerError(err.error.message || 'Dữ liệu danh mục không hợp lệ.');
          pendingRequestIdRef.current = null;
        } else {
          setServerError(err.error.message || 'Không thể tạo danh mục. Vui lòng thử lại.');
        }
        return;
      }

      setServerError('Không thể kết nối với hệ thống. Vui lòng kiểm tra mạng.');
    }
  };

  return {
    name, setName, sortOrder, setSortOrder, station, setStation, isActive, setIsActive, isSubmitting,
    fieldError, setFieldError, serverError, successMessage, isClosing,
    handleAnimatedClose, handleSubmit,
  };
}
