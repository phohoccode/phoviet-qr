import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type {
  MenuCategory,
  OwnerMenuItem,
} from "../../../../docs/contracts/types";
import {
  createMenuItem,
  updateMenuItem,
  MenuApiError,
} from "../../../features/owner/api-client";
import { useOwnerMenuItemDraft } from "./use-owner-menu-item-draft";
import { useOwnerMenuItemImage } from "./use-owner-menu-item-image";
import {
  createMenuItemWriteInput,
  formatMenuNumberInput,
  parseMenuNumberInput,
  patchMenuItemWriteInput,
  validateOwnerMenuItemDraft,
} from "./owner-menu-item-form-model";

interface UseOwnerMenuItemFormInput {
  item: OwnerMenuItem | null;
  categories: (MenuCategory & { active: boolean; updatedAt?: string })[];
  isOpen: boolean;
  onClose?: () => void;
  onSaved?: (savedItem: OwnerMenuItem) => void;
  onUploadImage?: (file: File) => Promise<{ url: string }>;
  isSidePanel: boolean;
}

export function useOwnerMenuItemForm({
  item,
  categories,
  isOpen,
  onClose,
  onSaved,
  onUploadImage,
  isSidePanel,
}: UseOwnerMenuItemFormInput) {
  const isEditing = Boolean(item);
  const {
    imageUrl, fileInputRef, selectedFile, previewUrl, uploadStatus,
    uploadError, isDragging, cleanupPreview, formatFileSize,
    handleFileChange, handleRemoveImage, handleRetryUpload,
    handleDragOver, handleDragLeave, handleDrop,
  } = useOwnerMenuItemImage(item, onUploadImage);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const {
    name, setName, categoryId, setCategoryId, priceMode, setPriceMode,
    priceDisplay, setPriceDisplay, variants, showModeSwitchConfirm,
    setShowModeSwitchConfirm, description, setDescription, isAvailable,
    setIsAvailable, isActive, setIsActive, options,
    handleSelectPriceMode, handleConfirmSwitchToSingle, handleAddVariant,
    handleRemoveVariant, handleVariantChange, handleSetDefaultVariant,
    handleQuick3Sizes, handleAddOption, handleRemoveOption, handleOptionChange,
  } = useOwnerMenuItemDraft(item, categories[0]?.id ?? "", errors, setErrors);
  const [prevItem, setPrevItem] = useState<OwnerMenuItem | null>(item);
  const [isClosing, setIsClosing] = useState(false);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingRequestRef = useRef<{ intent: string; requestId: string } | null>(null);
  const submittingRef = useRef(false);

  if (item !== prevItem) {
    setPrevItem(item);
    setErrors({});
    setServerError(null);
    setSuccessMessage(null);
  }

  useEffect(() => () => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
  }, []);

  const handleAnimatedClose = useCallback(() => {
    if (isSubmitting) return;
    cleanupPreview();
    setIsClosing(true);
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => {
      closeTimerRef.current = null;
      onClose?.();
      setIsClosing(false);
    }, 180);
  }, [cleanupPreview, isSubmitting, onClose]);

  useEffect(() => {
    pendingRequestRef.current = null;
  }, [item, isOpen]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && isOpen && !isSubmitting && onClose) {
        if (showModeSwitchConfirm) {
          setShowModeSwitchConfirm(false);
          return;
        }
        handleAnimatedClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleAnimatedClose, isOpen, isSubmitting, onClose, setShowModeSwitchConfirm, showModeSwitchConfirm]);

  const validate = (): boolean => {
    const nextErrors = validateOwnerMenuItemDraft(
      { name, categoryId, priceMode, priceDisplay, variants, description, imageUrl, options },
      uploadStatus,
    );
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submittingRef.current || isSubmitting) return;
    setServerError(null);
    setSuccessMessage(null);
    if (!validate()) return;
    const form = { name, categoryId, priceMode, priceDisplay, variants, description, imageUrl, isAvailable, isActive, options };
    const intent = JSON.stringify({ itemId: item?.id, expectedUpdatedAt: item?.updatedAt, form });
    if (pendingRequestRef.current?.intent !== intent) {
      pendingRequestRef.current = { intent, requestId: crypto.randomUUID() };
    }
    const { requestId } = pendingRequestRef.current;
    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      const savedItem = isEditing && item
        ? await updateMenuItem(item.id, patchMenuItemWriteInput(form, requestId, item.updatedAt))
        : await createMenuItem(createMenuItemWriteInput(form, requestId));
      pendingRequestRef.current = null;
      setSuccessMessage(isEditing ? "Cập nhật món ăn thành công!" : "Thêm món mới thành công!");
      onSaved?.(savedItem);
      if (!isSidePanel && onClose) {
        if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
        closeTimerRef.current = setTimeout(() => {
          closeTimerRef.current = null;
          setIsSubmitting(false);
          handleAnimatedClose();
        }, 500);
      } else {
        setIsSubmitting(false);
      }
    } catch (error: unknown) {
      setIsSubmitting(false);
      if (error instanceof MenuApiError) {
        if (error.status === 409) {
          setServerError("Dữ liệu món đã bị thay đổi bởi phiên làm việc khác (CAS conflict). Vui lòng tải lại trang để lấy phiên bản mới nhất.");
        } else if (error.status === 422) {
          setServerError(error.error.message || "Dữ liệu không hợp lệ (danh mục không hoạt động hoặc tùy chọn trùng lặp).");
        } else if (error.status === 429) {
          setServerError("Thao tác quá thường xuyên. Vui lòng thử lại sau giây lát.");
        } else if (error.status === 400) {
          setServerError(error.error.message || "Dữ liệu nhập không hợp lệ.");
          pendingRequestRef.current = null;
        } else {
          setServerError(error.error.message || "Không thể lưu món. Vui lòng thử lại.");
        }
      } else {
        setServerError("Không thể kết nối với hệ thống. Vui lòng kiểm tra mạng và thử lại.");
      }
    } finally {
      submittingRef.current = false;
    }
  };

  return {
    isEditing,
    name,
    setName,
    categoryId,
    setCategoryId,
    priceMode,
    setPriceMode,
    priceDisplay,
    setPriceDisplay,
    variants,
    showModeSwitchConfirm,
    setShowModeSwitchConfirm,
    description,
    setDescription,
    imageUrl,
    isAvailable,
    setIsAvailable,
    isActive,
    setIsActive,
    options,
    errors,
    setErrors,
    fileInputRef,
    selectedFile,
    previewUrl,
    uploadStatus,
    uploadError,
    isDragging,
    isSubmitting,
    serverError,
    successMessage,
    isClosing,
    handleAnimatedClose,
    handleSelectPriceMode,
    handleConfirmSwitchToSingle,
    handleAddVariant,
    handleRemoveVariant,
    handleVariantChange,
    handleSetDefaultVariant,
    handleQuick3Sizes,
    handleAddOption,
    handleRemoveOption,
    handleOptionChange,
    formatFileSize,
    handleFileChange,
    handleRemoveImage,
    handleRetryUpload,
    handleDragOver,
    handleDragLeave,
    handleDrop,
    handleSubmit,
    formatNumberInput: formatMenuNumberInput,
    parseNumberInput: parseMenuNumberInput,
  };
}
