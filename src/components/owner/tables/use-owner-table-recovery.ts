import { useState, type Dispatch, type SetStateAction } from 'react';
import type { OwnerTable } from '@/types/contracts/table-qr';
import type { TableManagementViewProps } from './TableManagementView';

type Toast = { type: 'success' | 'error' | 'info'; message: string } | null;
type Input = Pick<TableManagementViewProps, 'onTransferDevice' | 'onRefresh'> & {
  setToast: Dispatch<SetStateAction<Toast>>;
};

/** Coordinates the owner's explicit, confirmed device-recovery request. */
export function useOwnerTableRecovery({ onTransferDevice, onRefresh, setToast }: Input) {
  const [tableToTransfer, setTableToTransfer] = useState<OwnerTable | null>(
    null,
  );
  const [transferChallenge, setTransferChallenge] = useState("");
  const [transferReason, setTransferReason] = useState(
    "Khách đổi thiết bị / hết pin",
  );
  const [transferConfirmed, setTransferConfirmed] = useState(false);
  const [isTransferringDevice, setIsTransferringDevice] = useState(false);
  const [transferDeviceError, setTransferDeviceError] = useState<string | null>(
    null,
  );

  const handleConfirmTransferDevice = async () => {
    if (!tableToTransfer || !tableToTransfer.session || isTransferringDevice)
      return;
    const trimmedChallenge = transferChallenge.trim();
    if (!/^[A-Za-z0-9_-]{43}$/.test(trimmedChallenge)) {
      setTransferDeviceError(
        "Mã ghép đôi không hợp lệ. Vui lòng nhập đúng chuỗi 43 ký tự base64url do khách cung cấp.",
      );
      return;
    }
    const trimmedReason = transferReason.trim();
    if (trimmedReason.length < 5 || trimmedReason.length > 500) {
      setTransferDeviceError(
        "Vui lòng nhập lý do chuyển thiết bị (từ 5 đến 500 ký tự).",
      );
      return;
    }
    if (!transferConfirmed) {
      setTransferDeviceError(
        "Vui lòng tích chọn xác nhận đã kiểm tra trực tiếp tại bàn.",
      );
      return;
    }

    setIsTransferringDevice(true);
    setTransferDeviceError(null);
    try {
      if (onTransferDevice) {
        await onTransferDevice(tableToTransfer.id, tableToTransfer.session.id, {
          challenge: trimmedChallenge,
          expectedVersion: tableToTransfer.session.version,
          reason: trimmedReason,
          confirm: true,
        });
      }
      setToast({
        type: "success",
        message: `Đã chuyển quyền thiết bị thành công cho ${tableToTransfer.label}. Khách mới đã trở thành thiết bị đại diện.`,
      });
      setTableToTransfer(null);
      setTransferChallenge("");
      setTransferReason("Khách đổi thiết bị / hết pin");
      setTransferConfirmed(false);
      await onRefresh?.();
    } catch (err: unknown) {
      setTransferDeviceError(
        err instanceof Error
          ? err.message
          : "Không thể chuyển thiết bị. Vui lòng thử lại.",
      );
    } finally {
      setIsTransferringDevice(false);
    }
  };

  return {
    tableToTransfer, setTableToTransfer, transferChallenge, setTransferChallenge,
    transferReason, setTransferReason, transferConfirmed, setTransferConfirmed,
    isTransferringDevice, transferDeviceError, setTransferDeviceError,
    handleConfirmTransferDevice,
  };
}
