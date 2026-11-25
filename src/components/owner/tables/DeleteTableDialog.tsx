import { AlertCircle, Loader2, Trash2 } from "lucide-react";
import type { OwnerTable } from "@/types/contracts/table-qr";
import { useScrollLock } from "@/hooks/use-scroll-lock";
import { useAnimatedDialogClose } from "@/hooks/use-animated-dialog-close";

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
  const { isClosing, handleAnimatedClose } = useAnimatedDialogClose(onClose);

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto ${
        isClosing ? "animate-dialog-backdrop-out" : "animate-dialog-backdrop-in"
      }`}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="delete-table-title"
      aria-describedby="delete-table-desc"
    >
      <div
        className="fixed inset-0 -z-10"
        onClick={() => !isDeletingTable && handleAnimatedClose()}
        aria-hidden="true"
      />
      <div
        className={`w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-xl p-5 sm:p-6 space-y-4 my-auto max-h-[calc(100dvh-1.5rem)] ${
          isClosing ? "animate-dialog-card-out" : "animate-dialog-card-in"
        }`}
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center shrink-0">
            <Trash2 className="w-5 h-5 text-rose-600" aria-hidden="true" />
          </div>
          <div>
            <h3
              id="delete-table-title"
              className="text-base font-bold text-slate-900"
            >
              Bạn muốn xóa {table.label}?
            </h3>
            <p className="text-xs text-slate-500">
              Hành động này sẽ xóa bàn khỏi hệ thống
            </p>
          </div>
        </div>

        <div
          id="delete-table-desc"
          className="space-y-2 text-xs text-slate-700 bg-slate-50 p-3 rounded-xl border border-slate-200"
        >
          <p>
            Mã QR của <strong>{table.label}</strong> sẽ ngừng hoạt
            động. Khách hàng sẽ không thể quét mã để xem thực đơn hoặc đặt món
            nữa.
          </p>
          <p className="text-[11px] text-slate-500">
            Lịch sử các đơn hàng cũ và hóa đơn liên quan đến bàn này vẫn
            được lưu trữ nguyên vẹn để đối soát.
          </p>
        </div>

        {deleteTableError && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2 text-xs text-rose-600">
            <AlertCircle
              className="w-4 h-4 text-rose-600 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span>{deleteTableError}</span>
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            disabled={isDeletingTable}
            onClick={handleAnimatedClose}
            className="h-9 px-3.5 rounded-lg text-xs font-semibold bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 transition-colors focus:outline-none focus:ring-2 focus:ring-[#35977D]"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={isDeletingTable}
            onClick={handleConfirmDeleteTable}
            className="h-9 px-4 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white flex items-center gap-1.5 transition-colors shadow-2xs focus:outline-none focus:ring-2 focus:ring-rose-600 disabled:opacity-60 disabled:cursor-not-allowed"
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
