import { useState, useRef, useEffect } from 'react';
import { writeOwnerQrCode, rotateOwnerQrCode, MenuApiError } from '@/features/owner/api-client';
import type { TakeawayQrCardProps } from './TakeawayQrCard';

/** Mutates the dashboard's takeaway QR with retry identity. */
export function useTakeawayQr({ qrCode, onReloadQr, onQrUpdated }: Pick<TakeawayQrCardProps, 'qrCode' | 'onReloadQr' | 'onQrUpdated'>) {
  const [isCreating, setIsCreating] = useState(false);
  const [isRotating, setIsRotating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showRotateConfirm, setShowRotateConfirm] = useState(false);
  const [justRotated, setJustRotated] = useState(false);

  // Idempotent Request IDs: giữ nguyên command requestId qua retry / timeout (UI-02)
  const createRequestIdRef = useRef<string | null>(null);
  const rotateRequestIdRef = useRef<string | null>(null);

  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const handleCreateTakeawayQr = async () => {
    if (isCreating) return;
    setIsCreating(true);
    setErrorMessage(null);
    if (!createRequestIdRef.current) {
      createRequestIdRef.current = crypto.randomUUID();
    }
    const requestId = createRequestIdRef.current;

    try {
      const createdQr = await writeOwnerQrCode({
        action: "create",
        type: "takeaway",
        tableId: null,
        requestId,
      });

      // Thành công -> xóa requestId chờ
      if (!mounted.current) return;
      createRequestIdRef.current = null;
      onQrUpdated(createdQr);
    } catch (err: unknown) {
      if (!mounted.current) return;
      if (err instanceof MenuApiError) {
        if (err.error.details?.field === "activeQr") {
          // Quán đã có active QR -> refetch để đồng bộ ngay (UI-01)
          createRequestIdRef.current = null;
          setErrorMessage(
            "Quán đã có mã QR mang đi đang hoạt động. Đang tải mã mới nhất.",
          );
          await onReloadQr();
          return;
        }
        setErrorMessage(err.error.message || "Không thể tạo mã QR mang đi.");
      } else {
        setErrorMessage(
          "Lỗi mạng khi tạo mã QR mang đi. Vui lòng bấm thử lại.",
        );
      }
    } finally {
      if (mounted.current) setIsCreating(false);
    }
  };

  // Đổi mã QR mang đi qua POST /api/owner/qr-codes/:id/rotate
  const handleRotateTakeawayQr = async () => {
    if (!qrCode?.id) {
      setErrorMessage("Chưa có mã QR mang đi để thực hiện đổi mã.");
      return;
    }

    if (isRotating) return;
    setIsRotating(true);
    setErrorMessage(null);
    if (!rotateRequestIdRef.current) {
      rotateRequestIdRef.current = crypto.randomUUID();
    }
    const requestId = rotateRequestIdRef.current;

    try {
      const newQr = await rotateOwnerQrCode(qrCode.id, {
        expectedUpdatedAt: qrCode.updatedAt,
        confirm: true,
        requestId,
      });

      // Thành công -> xóa requestId chờ
      if (!mounted.current) return;
      rotateRequestIdRef.current = null;
      setJustRotated(true);
      setShowRotateConfirm(false);
      onQrUpdated(newQr);
    } catch (err: unknown) {
      if (!mounted.current) return;
      if (err instanceof MenuApiError) {
        const field = err.error.details?.field;
        if (field === "expectedUpdatedAt") {
          rotateRequestIdRef.current = null;
          setErrorMessage(
            "Mã QR quầy đã bị cập nhật bởi thao tác khác. Đang làm mới dữ liệu...",
          );
          await onReloadQr();
        } else if (field === "rotation" || field === "retiredQr") {
          rotateRequestIdRef.current = null;
          setErrorMessage("Mã QR quầy không hợp lệ hoặc đã ngừng hoạt động.");
          await onReloadQr();
        } else {
          setErrorMessage(err.error.message || "Không thể đổi mã QR quầy.");
        }
      } else {
        setErrorMessage(
          "Lỗi mạng khi yêu cầu đổi mã QR quầy. Bấm thử lại để gửi lại yêu cầu.",
        );
      }
    } finally {
      if (mounted.current) setIsRotating(false);
    }
  };

  return {
    isCreating, isRotating, errorMessage, showRotateConfirm,
    setShowRotateConfirm, justRotated, handleCreateTakeawayQr, handleRotateTakeawayQr,
  };
}
