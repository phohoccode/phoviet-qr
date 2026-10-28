import { useEffect, useRef, useState } from 'react';
import { requestRecoveryChallenge } from '@/features/customer/api-client';

/** Explicit guest pairing request; owner authorization remains server-side. */
export function useTableRecoveryAssistance(qrCode: string) {
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (copyTimer.current) clearTimeout(copyTimer.current);
  }, []);
  const [showAssistanceModal, setShowAssistanceModal] = useState<boolean>(false);
  const [isRequestingChallenge, setIsRequestingChallenge] = useState<boolean>(false);
  const [recoveryChallengeData, setRecoveryChallengeData] = useState<{ challenge: string; expiresAt: string } | null>(null);
  const [recoveryChallengeError, setRecoveryChallengeError] = useState<string | null>(null);
  const [copiedChallenge, setCopiedChallenge] = useState<boolean>(false);

  const handleRequestChallenge = async () => {
    if (!qrCode || isRequestingChallenge) return;
    setIsRequestingChallenge(true);
    setRecoveryChallengeError(null);
    try {
      const res = await requestRecoveryChallenge(qrCode);
      setRecoveryChallengeData(res);
    } catch (err: unknown) {
      setRecoveryChallengeError(
        err instanceof Error ? err.message : 'Không thể tạo mã ghép đôi lúc này. Vui lòng thử lại.'
      );
    } finally {
      setIsRequestingChallenge(false);
    }
  };

  const handleCopyChallenge = async () => {
    if (!recoveryChallengeData?.challenge) return;
    try {
      await navigator.clipboard.writeText(recoveryChallengeData.challenge);
      setCopiedChallenge(true);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopiedChallenge(false), 2000);
    } catch {
      // Fallback
    }
  };

  return {
    showAssistanceModal, setShowAssistanceModal, isRequestingChallenge,
    recoveryChallengeData, recoveryChallengeError, copiedChallenge,
    handleRequestChallenge, handleCopyChallenge,
  };
}
