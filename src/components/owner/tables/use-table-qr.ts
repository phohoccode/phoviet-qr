import { useEffect, useRef, useState } from 'react';
import type { OwnerQrCode } from '@/types/contracts/table-qr';
import { rotateOwnerQrCode, MenuApiError } from '@/features/owner/api-client';
import type { TableQrModalProps } from './TableQrModal';
import { publicQrUrl } from '../qr/qr-view-model';
import { iosToast } from '@/components/ui/Toast';

/** QR command controller; server rejects rotation of occupied tables. */
export function useTableQr({ table, qrCode: initialQrCode, onQrRotated }: TableQrModalProps) {
  const [prevTableId, setPrevTableId] = useState<string>(table.id);
  const [overrideQr, setOverrideQr] = useState<OwnerQrCode | null>(null);
  const currentQr: OwnerQrCode | null =
    overrideQr ?? initialQrCode ?? table.qr ?? null;

  const [isRotating, setIsRotating] = useState(false);
  const [rotateError, setRotateError] = useState<string | null>(null);
  const [showRotateConfirm, setShowRotateConfirm] = useState(false);
  const [justRotated, setJustRotated] = useState(false);
  // Idempotent Request ID cho thao tác rotate (UI-02)
  const rotateRequestIdRef = useRef<string | null>(null);
  const generation = useRef(0);

  useEffect(() => {
    rotateRequestIdRef.current = null;
    generation.current += 1;
    return () => { generation.current += 1; };
  }, [table.id]);

  if (table.id !== prevTableId) {
    setPrevTableId(table.id);
    setOverrideQr(null);
    setRotateError(null);
    setIsRotating(false);
    setShowRotateConfirm(false);
    setJustRotated(false);
  }

  // UI-03: Chỉ coi là URL hợp lệ khi có publicUrl thật từ server và QR đang active, chưa thu hồi
  const fullPublicUrl = publicQrUrl(currentQr);
  const isValidPublicUrl = Boolean(fullPublicUrl);

  // Kiểm tra phiên hoạt động
  const hasActiveSession = table.session !== null;

  const handleRotateQr = async () => {
    if (!currentQr?.id) {
      const message = "Bàn chưa có mã QR active để thực hiện đổi mã.";
      setRotateError(message);
      iosToast.error(message);
      return;
    }

    if (hasActiveSession) {
      const message =
        "Không thể đổi mã QR khi bàn đang có phiên hoạt động hoặc chờ thanh toán. Vui lòng đóng hoặc kết thúc phiên bàn trước.";
      setRotateError(message);
      setShowRotateConfirm(false);
      iosToast.warning(message);
      return;
    }

    setIsRotating(true);
    setRotateError(null);

    if (!rotateRequestIdRef.current) {
      rotateRequestIdRef.current = crypto.randomUUID();
    }
    const requestId = rotateRequestIdRef.current;
    const commandGeneration = generation.current;

    try {
      const newQrData = await rotateOwnerQrCode(currentQr.id, {
        expectedUpdatedAt: currentQr.updatedAt,
        confirm: true,
        requestId,
      });
      if (commandGeneration !== generation.current) return;

      // Thành công -> xóa requestId chờ
      rotateRequestIdRef.current = null;
      setOverrideQr(newQrData);
      setJustRotated(true);
      setShowRotateConfirm(false);
      iosToast.success(
        "Đã đổi mã QR mới! Mã QR cũ đã mất hiệu lực, vui lòng in và dán lại mã mới.",
      );
      onQrRotated?.(newQrData);
    } catch (err: unknown) {
      if (commandGeneration !== generation.current) return;
      if (err instanceof MenuApiError) {
        const field = err.error.details?.field;
        const code = err.error.code;

        let message: string;
        if (code === "INVALID_STATE_TRANSITION" && field === "activeSession") {
          rotateRequestIdRef.current = null;
          message =
            "Đổi mã QR bị chặn vì bàn đang có phiên hoạt động hoặc chờ thanh toán.";
        } else if (
          code === "INVALID_STATE_TRANSITION" &&
          field === "expectedUpdatedAt"
        ) {
          rotateRequestIdRef.current = null;
          message =
            "Mã QR đã được cập nhật bởi một thao tác khác. Vui lòng tải lại trang.";
        } else if (
          code === "INVALID_STATE_TRANSITION" &&
          (field === "rotation" || field === "retiredQr")
        ) {
          rotateRequestIdRef.current = null;
          message =
            "Mã QR hiện tại không hợp lệ hoặc đã ngừng hoạt động để đổi mã.";
        } else {
          message = err.error.message || "Không thể đổi mã QR của bàn này.";
        }
        setRotateError(message);
        iosToast.error(message);
      } else {
        const message =
          "Lỗi mạng khi yêu cầu đổi mã QR bàn. Bấm thử lại để gửi lại yêu cầu.";
        setRotateError(message);
        iosToast.error(message);
      }
    } finally {
      if (commandGeneration === generation.current) setIsRotating(false);
    }
  };

  return {
    currentQr, isRotating, rotateError, showRotateConfirm,
    setShowRotateConfirm, justRotated, isValidPublicUrl, fullPublicUrl,
    hasActiveSession, handleRotateQr,
  };
}
