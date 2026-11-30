import { useState, useEffect, type FormEvent } from 'react';
import type { OwnerTable } from '@/types/contracts/table-qr';
import { createOwnerTable, updateOwnerTable, MenuApiError } from '@/features/owner/api-client';
import { useAnimatedDialogClose } from '../use-animated-dialog-close';
import type { AddEditTableDialogProps } from './AddEditTableDialog';

/** Maps table create/rename errors into field-level vs form-level messages. */
export function resolveTableEditorError(err: unknown): {
  fieldError: string | null;
  formError: string | null;
} {
  if (err instanceof MenuApiError) {
    const field = err.error.details?.field;
    const code = err.error.code;

    if (field === 'label' || (code === 'VALIDATION_ERROR' && !field)) {
      return {
        fieldError: 'Tên bàn này đã tồn tại trong quán hoặc không hợp lệ. Vui lòng chọn tên khác.',
        formError: null,
      };
    }
    if (code === 'INVALID_STATE_TRANSITION' && field === 'expectedUpdatedAt') {
      return {
        fieldError: null,
        formError: 'Thông tin bàn đã bị cập nhật bởi người khác. Vui lòng đóng và làm mới danh sách bàn.',
      };
    }
    if (code === 'INVALID_STATE_TRANSITION' && field === 'activeSession') {
      return {
        fieldError: null,
        formError: 'Bàn đang có phiên phục vụ hoặc chờ thanh toán nên chưa thể cập nhật trạng thái.',
      };
    }
    if (code === 'DUPLICATE_REQUEST_CONFLICT') {
      return {
        fieldError: null,
        formError: 'Yêu cầu bị trùng lặp với nội dung trước đó. Vui lòng thử lại.',
      };
    }
    if (code === 'RESOURCE_NOT_FOUND') {
      return {
        fieldError: null,
        formError: 'Bàn này không còn tồn tại hoặc đã bị xóa. Vui lòng làm mới danh sách bàn.',
      };
    }
    if (code === 'RATE_LIMITED') {
      return {
        fieldError: null,
        formError: 'Thao tác quá nhanh. Vui lòng chờ vài giây rồi thử lại.',
      };
    }
    return {
      fieldError: null,
      formError: err.error.message || 'Không thể lưu thông tin bàn.',
    };
  }

  return {
    fieldError: null,
    formError: 'Lỗi kết nối. Nội dung nhập đã được giữ nguyên, vui lòng thử lại.',
  };
}

/** Owns the table label intent, validation and CAS save while the dialog renders. */
export function useTableEditor({ isOpen, mode, tableToEdit, onClose, onSuccess }: AddEditTableDialogProps) {
  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);
  const [prevKey, setPrevKey] = useState<string>(`${mode}-${tableToEdit?.id ?? 'new'}`);
  const [label, setLabel] = useState(mode === 'edit' && tableToEdit ? tableToEdit.label : '');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successResult, setSuccessResult] = useState<{
    table: OwnerTable;
    qrPath?: string | null;
  } | null>(null);

  // requestId gắn với intent hiện tại; giữ nguyên khi retry mạng, sinh mới khi thay đổi nội dung
  const [requestId, setRequestId] = useState<string>(() => crypto.randomUUID());

  // Reset sạch state khi đổi mode/bàn hoặc khi mở lại modal (isOpen chuyển từ false sang true)
  const currentKey = `${mode}-${tableToEdit?.id ?? 'new'}`;
  if (currentKey !== prevKey || (isOpen && !prevIsOpen)) {
    setPrevKey(currentKey);
    setPrevIsOpen(isOpen);
    setLabel(mode === 'edit' && tableToEdit ? tableToEdit.label : '');
    setFieldError(null);
    setFormError(null);
    setIsSubmitting(false);
    setSuccessResult(null);
    setRequestId(crypto.randomUUID());
  } else if (isOpen !== prevIsOpen) {
    setPrevIsOpen(isOpen);
  }

  const { isClosing, handleAnimatedClose } = useAnimatedDialogClose(() => {
    setSuccessResult(null);
    setFieldError(null);
    setFormError(null);
    setLabel('');
    setIsSubmitting(false);
    onClose();
  });

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        handleAnimatedClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSubmitting, handleAnimatedClose]);

  const validateInput = (): boolean => {
    const trimmed = label.trim();
    if (!trimmed) {
      setFieldError('Tên bàn không được để trống.');
      return false;
    }
    if (trimmed.length > 80) {
      setFieldError('Tên bàn không được vượt quá 80 ký tự.');
      return false;
    }
    setFieldError(null);
    return true;
  };

  const handleLabelChange = (newVal: string) => {
    setLabel(newVal);
    if (fieldError) setFieldError(null);
    // Sinh requestId mới khi thay đổi nội dung
    setRequestId(crypto.randomUUID());
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!validateInput() || isSubmitting) return;

    setIsSubmitting(true);
    setFieldError(null);
    setFormError(null);

    const trimmedLabel = label.trim();

    try {
      if (mode === 'create') {
        const createdTable = await createOwnerTable({
          label: trimmedLabel,
          requestId,
        });

        const qrPath = createdTable.qr?.path || null;
        onSuccess(createdTable, qrPath);
        setSuccessResult({ table: createdTable, qrPath });
        setIsSubmitting(false);
        return;
      } else {
        // Mode Edit: PATCH /api/owner/tables/:id
        if (!tableToEdit) return;

        const updatedTable = await updateOwnerTable(tableToEdit.id, {
          label: trimmedLabel,
          expectedUpdatedAt: tableToEdit.updatedAt,
          requestId,
        });

        onSuccess(updatedTable);
        onClose();
        return;
      }
    } catch (err: unknown) {
      const mapped = resolveTableEditorError(err);
      setFieldError(mapped.fieldError);
      setFormError(mapped.formError);
    } finally {
      setIsSubmitting(false);
    }
  };

  return {
    label, setLabel, fieldError, formError, isSubmitting, successResult, setSuccessResult, isClosing,
    handleAnimatedClose, handleLabelChange, handleSubmit,
  };
}
