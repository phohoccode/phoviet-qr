import { useState } from 'react';
import type { QRResolution } from '../../../docs/contracts/types';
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
          setVerifyError('Mã chưa đúng, vui lòng thử lại.');
        } else if (error.error.code === 'TABLE_IN_USE' || error.status === 409) {
          setVerifyError('Bàn này đang có khách đặt món. Vui lòng liên hệ quán nếu bạn đang ngồi tại bàn.');
        } else if (error.error.code === 'GUEST_GRANT_EXPIRED') {
          setVerifyError('Phiên xác minh đã hết hạn. Vui lòng nhờ nhân viên hỗ trợ khôi phục quyền gọi món.');
        } else if (error.status === 429 || error.error.code === 'RATE_LIMITED') {
          setVerifyError('Bạn thử quá nhiều lần. Hãy đợi một chút rồi thử lại.');
        } else if (error.status === 410 || error.error.code === 'SESSION_EXPIRED' || error.error.code === 'SESSION_CHECKOUT_PENDING') {
          setVerifyError('Phiên bàn đã kết thúc, vui lòng hỏi quán.');
        } else if (error.status === 409 || error.error.code === 'DUPLICATE_REQUEST_CONFLICT') {
          setVerifyError('Mã PIN đã thay đổi. Vui lòng xin mã mới từ chủ quán.');
        } else {
          setVerifyError(error.error.message || 'Mã chưa đúng, vui lòng thử lại.');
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
              setLocationError('Vị trí thiết bị nằm ngoài phạm vi phục vụ tại quán.');
            } else if (err.error.code === 'LOCATION_ACCURACY_INSUFFICIENT') {
              setLocationError('Độ chính xác vị trí chưa đủ (yêu cầu GPS tốt hơn). Vui lòng di chuyển lại gần quán hoặc nhập mã PIN.');
            } else if (err.error.code === 'LOCATION_REQUIRED') {
              setLocationError('Cần cho phép vị trí để xác minh bàn.');
            } else if (err.error.code === 'TABLE_IN_USE' || err.status === 409) {
              setLocationError('Bàn này đang có khách đặt món. Vui lòng liên hệ quán nếu bạn đang ngồi tại bàn.');
            } else if (err.status === 429) {
              setLocationError('Thao tác quá thường xuyên. Vui lòng thử lại sau.');
            } else {
              setLocationError(err.error.message || 'Không thể xác thực vị trí. Vui lòng thử lại.');
            }
          } else {
            setLocationError('Lỗi kết nối khi xác thực vị trí. Vui lòng thử lại.');
          }
        } finally {
          setIsLocating(false);
        }
      },
      (geoError) => {
        setIsLocating(false);
        if (geoError.code === 1) {
          setLocationError('Quyền truy cập vị trí bị từ chối. Vui lòng bật định vị hoặc liên hệ nhân viên nhập mã PIN.');
        } else if (geoError.code === 2) {
          setLocationError('Không thể xác định vị trí thiết bị. Vui lòng thử lại hoặc nhờ quán hỗ trợ.');
        } else if (geoError.code === 3) {
          setLocationError('Hết thời gian tìm kiếm GPS. Vui lòng thử lại hoặc nhờ quán hỗ trợ.');
        } else {
          setLocationError('Không thể truy cập GPS thiết bị. Vui lòng thử lại hoặc nhập PIN.');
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
