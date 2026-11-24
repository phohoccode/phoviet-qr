import { AlertCircle, Loader2, Trash2 } from "lucide-react";
import type { OwnerTable } from "@/types/contracts/table-qr";
import { useScrollLock } from "@/hooks/use-scroll-lock";

interface DeleteTableDialogProps {
  table: OwnerTable;
  isDeletingTable: boolean;
  deleteTableError: string | null;
  onClose: () => void;
  handleConfirmDeleteTable: () => void;
}

export function DeleteTableDialog({
  table,
  isDeletingTable,
  deleteTableError,
  onClose,
  handleConfirmDeleteTable,
}: DeleteTableDialogProps) {
  useScrollLock(true);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4 animate-dialog-backdrop-in overflow-y-auto"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="delete-table-title"
      aria-describedby="delete-table-desc"
    >
      <div
        className="fixed inset-0 -z-10"
        onClick={() => !isDeletingTable && onClose()}
        aria-hidden="true"
      />
      <div className="w-full max-w-md bg-white rounded-2xl border border-[#E9ECEA] shadow-xl p-5 sm:p-6 space-y-4 animate-dialog-card-in my-auto max-h-[calc(100dvh-1.5rem)]">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#FEF3F2] border border-[#FECDCA] flex items-center justify-center shrink-0">
            <Trash2 className="w-5 h-5 text-[#B42318]" aria-hidden="true" />
          </div>
          <div>
            <h3
              id="delete-table-title"
              className="text-base font-bold text-[#1D2522]"
            >
              Bạn muốn xóa {table.label}?
            </h3>
            <p className="text-xs text-[#727B77]">
              Hành động này sẽ xóa bàn khỏi hệ thống
            </p>
          </div>
        </div>

        <div
          id="delete-table-desc"
          className="space-y-2 text-xs text-[#55605C] bg-[#F7F8F7] p-3 rounded-xl border border-[#E9ECEA]"
        >
          <p>
            Mã QR của <strong>{table.label}</strong> sẽ ngừng hoạt
            động. Khách hàng sẽ không thể quét mã để xem thực đơn hoặc đặt món
            nữa.
          </p>
          <p className="text-[11px] text-[#727B77]">
            Lịch sử các đơn hàng cũ và hóa đơn liên quan đến bàn này vẫn
            được lưu trữ nguyên vẹn để đối soát.
          </p>
        </div>

        {deleteTableError && (
          <div className="p-3 rounded-xl bg-[#FEF3F2] border border-[#FECDCA] flex items-start gap-2 text-xs text-[#912018]">
            <AlertCircle
              className="w-4 h-4 text-[#B42318] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span>{deleteTableError}</span>
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            disabled={isDeletingTable}
            onClick={onClose}
            className="h-9 px-3.5 rounded-lg text-xs font-semibold bg-[#F1F3F2] hover:bg-[#E9ECEA] text-[#55605C] transition-colors focus:outline-none focus:ring-2 focus:ring-[#35977D]"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={isDeletingTable}
            onClick={handleConfirmDeleteTable}
            className="h-9 px-4 rounded-lg text-xs font-semibold bg-[#B42318] hover:bg-[#912018] text-white flex items-center gap-1.5 transition-colors shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#B42318] disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isDeletingTable ? (
              <>
                <Loader2
                  className="w-3.5 h-3.5 animate-spin"
                  aria-hidden="true"
                />
                <span>Đang xóa...</span>
              </>
            ) : (
              <>
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Xóa bàn</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
