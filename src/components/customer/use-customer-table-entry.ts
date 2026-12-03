import { useState } from 'react';
import type { QRResolution } from '@contracts';
import type { CartStore } from '@/features/cart';
import { menuRequest, MenuApiError, authorizeQuickTableSession } from '@/features/customer/api-client';

/** Presentation orchestration only: PIN/GPS grants are issued by the server. */
export function useCustomerTableEntry(qrCode: string, cartStore: CartStore) {
  const [isVerifying, setIsVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const handleVerifySession = async (sessionCode: string) => {
    if (isVerifying) return;
    setIsVerifying(true);
    setVerifyError(null);
    try {
      const verified = await menuRequest<QRResolution>('/api/public/table-sessions/verify', 'POST', {
        qrCode, sessionCode: sessionCode.trim(),
      });
      // Invalidate any older R01 response before applying the verified DTO.
      const result = cartStore.applyResolution(verified);
      if (!result.ok) { setVerifyError(result.issue.message); return; }
      // If verification interrupted initial menu loading, complete the shared load.
      if (!cartStore.getState().menuFresh) await cartStore.refresh();
    } catch (error) {
      if (error instanceof MenuApiError) {
        if (error.status === 401 || error.status === 400 || error.status === 422 || error.error.code === 'INVALID_SESSION_CODE') {
          setVerifyError('Mã PIN chưa đúng, vui lòng thử lại.');
        } else if (error.error.code === 'TABLE_IN_USE' || error.status === 409) {
          setVerifyError('Bàn này đang có người đặt món. Hãy liên hệ nhân viên nếu bạn đang ngồi tại bàn.');
        } else if (error.error.code === 'GUEST_GRANT_EXPIRED') {
          setVerifyError('Lượt xác nhận đã hết hạn. Vui lòng nhờ nhân viên hỗ trợ.');
        } else if (error.status === 429 || error.error.code === 'RATE_LIMITED') {
          setVerifyError('Bạn thử quá nhiều lần. Hãy đợi một chút rồi thử lại.');
        } else if (error.status === 410 || error.error.code === 'SESSION_EXPIRED' || error.error.code === 'SESSION_CHECKOUT_PENDING') {
          setVerifyError('Lượt phục vụ tại bàn đã kết thúc. Vui lòng hỏi nhân viên để được hỗ trợ.');
        } else if (error.status === 409 || error.error.code === 'DUPLICATE_REQUEST_CONFLICT') {
          setVerifyError('Mã PIN đã thay đổi. Vui lòng xin mã mới từ nhân viên.');
        } else {
          setVerifyError(error.error.message || 'Mã PIN chưa đúng, vui lòng thử lại.');
        }
      } else {
        setVerifyError('Không thể kết nối. Kiểm tra mạng và thử lại.');
      }
    } finally {
      setIsVerifying(false);
    }
  };

  const handleRequestLocation = async () => {
    if (isLocating) return;
    setLocationError(null);
    setIsLocating(true);

    if (typeof window === 'undefined' || !navigator.geolocation) {
      setLocationError('Trình duyệt không hỗ trợ xác định vị trí.');
      setIsLocating(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const { latitude, longitude, accuracy } = position.coords;
          const verified = await authorizeQuickTableSession({
            qrCode,
            location: {
              latitude,
              longitude,
              accuracyMeters: accuracy,
            },
          });
          const result = cartStore.applyResolution(verified);
          if (!result.ok) {
            setLocationError(result.issue.message);
            return;
          }
          if (!cartStore.getState().menuFresh) {
            await cartStore.refresh();
          }
        } catch (err: unknown) {
          if (err instanceof MenuApiError) {
            if (err.error.code === 'LOCATION_OUTSIDE_ALLOWED_AREA') {
              setLocationError('Vị trí của bạn nằm ngoài phạm vi phục vụ của quán.');
            } else if (err.error.code === 'LOCATION_ACCURACY_INSUFFICIENT') {
              setLocationError('Vị trí chưa đủ chính xác. Vui lòng di chuyển lại gần quán hoặc nhập mã PIN.');
            } else if (err.error.code === 'LOCATION_REQUIRED') {
              setLocationError('Vui lòng cho phép chia sẻ vị trí để xác nhận bàn.');
            } else if (err.error.code === 'TABLE_IN_USE' || err.status === 409) {
              setLocationError('Bàn này đang có người đặt món. Hãy liên hệ nhân viên nếu bạn đang ngồi tại bàn.');
            } else if (err.status === 429) {
              setLocationError('Bạn thao tác hơi nhanh. Vui lòng thử lại sau.');
            } else {
              setLocationError(err.error.message || 'Không thể xác nhận vị trí. Vui lòng thử lại.');
            }
          } else {
            setLocationError('Không thể kết nối khi kiểm tra vị trí. Vui lòng thử lại.');
          }
        } finally {
          setIsLocating(false);
        }
      },
      (geoError) => {
        setIsLocating(false);
        if (geoError.code === 1) {
          setLocationError('Bạn chưa bật quyền chia sẻ vị trí. Hãy bật định vị hoặc nhập mã PIN bàn.');
        } else if (geoError.code === 2) {
          setLocationError('Không thể xác định vị trí lúc này. Vui lòng thử lại hoặc nhập mã PIN.');
        } else if (geoError.code === 3) {
          setLocationError('Không thể xác định vị trí lúc này. Vui lòng thử lại hoặc nhập mã PIN.');
        } else {
          setLocationError('Không thể truy cập vị trí thiết bị. Vui lòng thử lại hoặc nhập mã PIN.');
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      }
    );
  };


  return { isVerifying, verifyError, isLocating, locationError, handleVerifySession, handleRequestLocation };
}
