import { Check, Copy, KeyRound, Loader2, Users } from "lucide-react";
import { useScrollLock } from "@/hooks/use-scroll-lock";
import { useAnimatedDialogClose } from "@/hooks/use-animated-dialog-close";

interface Props {
  showAssistanceModal: boolean;
  setShowAssistanceModal: (show: boolean) => void;
  tableLabel: string;
  recoveryChallengeData: { challenge: string; expiresAt: string } | null;
  handleCopyChallenge: () => Promise<void>;
  copiedChallenge: boolean;
  recoveryChallengeError: string | null;
  isRequestingChallenge: boolean;
  handleRequestChallenge: () => Promise<void>;
}

export function CheckoutRecoveryDialog({
  showAssistanceModal,
  setShowAssistanceModal,
  tableLabel,
  recoveryChallengeData,
  handleCopyChallenge,
  copiedChallenge,
  recoveryChallengeError,
  isRequestingChallenge,
  handleRequestChallenge,
}: Props) {
  useScrollLock(showAssistanceModal);

  const { isClosing, handleAnimatedClose } = useAnimatedDialogClose(() =>
    setShowAssistanceModal(false),
  );

  return (
    <>
      {showAssistanceModal && (
        <div
          className={`fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto ${
            isClosing
              ? "animate-dialog-backdrop-out"
              : "animate-dialog-backdrop-in"
          }`}
          role="dialog"
          aria-modal="true"
          aria-labelledby="assistance-dialog-title"
          onClick={handleAnimatedClose}
        >
          <div
            className={`w-full max-w-sm bg-white rounded-2xl sm:rounded-3xl p-5 sm:p-6 shadow-xl border border-[#E9ECEA] space-y-4 my-auto max-h-[calc(100dvh-1.5rem)] ${
              isClosing ? "animate-dialog-card-out" : "animate-dialog-card-in"
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-2xl bg-[#FEF6EE] text-[#B54708] flex items-center justify-center mx-auto shadow-xs">
              <Users className="w-6 h-6" aria-hidden="true" />
            </div>

            <div className="text-center space-y-1.5">
              <h3
                id="assistance-dialog-title"
                className="text-base font-bold text-[#1D2522]"
              >
                Hỗ trợ tại {tableLabel}
              </h3>
              <p className="text-xs text-[#55605C] leading-relaxed">
                Để bảo đảm an toàn và không tạo đơn trùng lặp, mỗi bàn chỉ cho
                phép một thiết bị đại diện đặt món.
              </p>
            </div>

            <div className="p-3.5 bg-[#FAFBFB] border border-[#E9ECEA] rounded-2xl text-xs space-y-2.5 text-[#55605C]">
              <div className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-[#E8F4F0] text-[#1D725E] font-bold text-[11px] flex items-center justify-center shrink-0">
                  1
                </span>
                <span>
                  <strong>Đi cùng bạn bè:</strong> Nhờ người đã gửi đơn đầu tiên
                  chọn <em>&quot;Gọi thêm món&quot;</em> trên máy của họ.
                </span>
              </div>
              <div className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-[#E8F4F0] text-[#1D725E] font-bold text-[11px] flex items-center justify-center shrink-0">
                  2
                </span>
                <span>
                  <strong>Đổi điện thoại / Hết pin:</strong> Lấy mã ghép đôi bên
                  dưới và cung cấp cho nhân viên quán để được chuyển quyền sang
                  máy này.
                </span>
              </div>

              {/* Khối hiển thị / tạo mã ghép đôi chuyển thiết bị */}
              <div className="pt-2 border-t border-[#E9ECEA]">
                {recoveryChallengeData ? (
                  <div className="p-3 rounded-xl bg-white border border-[#35977D] text-center space-y-2">
                    <span className="text-[11px] font-bold text-[#1D725E] uppercase tracking-wider block">
                      MÃ GHÉP ĐÔI THIẾT BỊ
                    </span>
                    <div className="font-mono font-bold text-xs sm:text-sm text-[#1D2522] break-all select-all p-2 bg-[#F7F8F7] rounded-lg border border-[#E9ECEA]">
                      {recoveryChallengeData.challenge}
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyChallenge}
                      className="h-8 px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 bg-[#1D725E] text-white hover:bg-[#165B4B] transition-colors"
                    >
                      {copiedChallenge ? (
                        <>
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Đã sao chép</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Sao chép mã</span>
                        </>
                      )}
                    </button>
                    <p className="text-[10px] text-[#727B77]">
                      Mã có hiệu lực 5 phút. Vui lòng đọc mã này cho nhân viên
                      quán tại bàn.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {recoveryChallengeError && (
                      <p className="text-[11px] text-[#B42318]">
                        {recoveryChallengeError}
                      </p>
                    )}
                    <button
                      type="button"
                      disabled={isRequestingChallenge}
                      onClick={handleRequestChallenge}
                      className="w-full h-9 rounded-xl border border-[#35977D] text-[#1D725E] bg-white hover:bg-[#E8F4F0] text-xs font-bold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                    >
                      {isRequestingChallenge ? (
                        <>
                          <Loader2
                            className="w-3.5 h-3.5 animate-spin"
                            aria-hidden="true"
                          />
                          <span>Đang lấy mã ghép đôi...</span>
                        </>
                      ) : (
                        <>
                          <KeyRound
                            className="w-3.5 h-3.5"
                            aria-hidden="true"
                          />
                          <span>Lấy mã ghép đôi thiết bị</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={handleAnimatedClose}
              className="w-full h-11 rounded-xl bg-[#1D725E] hover:bg-[#165B4B] text-white text-xs font-bold transition-all shadow-xs"
            >
              Đã hiểu
            </button>
          </div>
        </div>
      )}
    </>
  );
}
