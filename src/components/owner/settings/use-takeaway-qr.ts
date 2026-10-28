import { useState, useRef, useEffect, useCallback } from 'react';
import type { OwnerQrCode } from '@/types/contracts/table-qr';
import { fetchOwnerQrCodes, writeOwnerQrCode, rotateOwnerQrCode, MenuApiError } from '@/features/owner/api-client';
import type { TakeawayQrCardProps } from './TakeawayQrCard';
import { activeTakeawayQr, publicQrUrl } from '../qr/qr-view-model';

/** Loads and mutates the takeaway QR through the owner API with retry identity. */
export function useTakeawayQr({ initialQrCode, isLoading, onQrUpdated }: TakeawayQrCardProps) {
  // Lọc chỉ nhận initialQrCode nếu nó thực sự active và chưa thu hồi
  const cleanInitialQr =
    initialQrCode && initialQrCode.active && !initialQrCode.retiredAt
      ? initialQrCode
      : null;

  const [overrideQr, setOverrideQr] = useState<OwnerQrCode | null>(null);
  const currentQr: OwnerQrCode | null = overrideQr ?? cleanInitialQr ?? null;
  const [isLoadingQr, setIsLoadingQr] = useState<boolean>(!cleanInitialQr);
  const effectiveLoading = isLoading !== undefined ? isLoading : isLoadingQr;
  const [isCreating, setIsCreating] = useState(false);
  const [isRotating, setIsRotating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showRotateConfirm, setShowRotateConfirm] = useState(false);
  const [justRotated, setJustRotated] = useState(false);

  // Idempotent Request IDs: giữ nguyên command requestId qua retry / timeout (UI-02)
  const createRequestIdRef = useRef<string | null>(null);
  const rotateRequestIdRef = useRef<string | null>(null);

  const mounted = useRef(false);
  const readGeneration = useRef(0);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; readGeneration.current += 1; };
  }, []);

  // One read path for mount, conflict recovery and manual reload.
  const loadTakeawayQr = useCallback(async (signal?: AbortSignal) => {
    const generation = ++readGeneration.current;
    const isCurrent = () => mounted.current && !signal?.aborted && generation === readGeneration.current;
    setIsLoadingQr(true);
    setErrorMessage(null);
    try {
      const active = activeTakeawayQr(await fetchOwnerQrCodes(signal));
      if (!isCurrent()) return;
      setOverrideQr(active);
      if (active) onQrUpdated?.(active);
    } catch {
      if (isCurrent()) setErrorMessage("Không thể tải thông tin mã QR mang đi từ máy chủ.");
    } finally {
      if (isCurrent()) setIsLoadingQr(false);
    }
  }, [onQrUpdated]);

  useEffect(() => {
    if (cleanInitialQr) return;
    const controller = new AbortController();
    queueMicrotask(() => { if (!controller.signal.aborted) void loadTakeawayQr(controller.signal); });
    return () => controller.abort();
  }, [cleanInitialQr, loadTakeawayQr]);

  const fullPublicUrl = publicQrUrl(currentQr);
  const isValidPublicUrl = Boolean(fullPublicUrl);

  const handleCreateTakeawayQr = async () => {
    if (isCreating) return;
    readGeneration.current += 1;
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
      setOverrideQr(createdQr);
      onQrUpdated?.(createdQr);
    } catch (err: unknown) {
      if (!mounted.current) return;
      if (err instanceof MenuApiError) {
        if (err.error.details?.field === "activeQr") {
          // Quán đã có active QR -> refetch để đồng bộ ngay (UI-01)
          createRequestIdRef.current = null;
          await loadTakeawayQr();
          setErrorMessage(
            "Quán đã có mã QR mang đi đang hoạt động. Đã đồng bộ mã mới nhất.",
          );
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
    if (!currentQr?.id) {
      setErrorMessage("Chưa có mã QR mang đi để thực hiện đổi mã.");
      return;
    }

    if (isRotating) return;
    readGeneration.current += 1;
    setIsRotating(true);
    setErrorMessage(null);
    if (!rotateRequestIdRef.current) {
      rotateRequestIdRef.current = crypto.randomUUID();
    }
    const requestId = rotateRequestIdRef.current;

    try {
      const newQr = await rotateOwnerQrCode(currentQr.id, {
        expectedUpdatedAt: currentQr.updatedAt,
        confirm: true,
        requestId,
      });

      // Thành công -> xóa requestId chờ
      if (!mounted.current) return;
      rotateRequestIdRef.current = null;
      setOverrideQr(newQr);
      setJustRotated(true);
      setShowRotateConfirm(false);
      onQrUpdated?.(newQr);
    } catch (err: unknown) {
      if (!mounted.current) return;
      if (err instanceof MenuApiError) {
        const field = err.error.details?.field;
        if (field === "expectedUpdatedAt") {
          rotateRequestIdRef.current = null;
          setErrorMessage(
            "Mã QR quầy đã bị cập nhật bởi thao tác khác. Đang làm mới dữ liệu...",
          );
          await loadTakeawayQr();
        } else if (field === "rotation" || field === "retiredQr") {
          rotateRequestIdRef.current = null;
          setErrorMessage("Mã QR quầy không hợp lệ hoặc đã ngừng hoạt động.");
          await loadTakeawayQr();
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
    currentQr, effectiveLoading, isCreating, isRotating, errorMessage, showRotateConfirm,
    setShowRotateConfirm, justRotated, isValidPublicUrl, fullPublicUrl,
    loadTakeawayQr, handleCreateTakeawayQr, handleRotateTakeawayQr,
  };
}
