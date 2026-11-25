import { useCallback, useEffect, useRef, useState } from "react";

/** Keeps the existing exit animation and cancels its callback on unmount. */
export function useAnimatedDialogClose(onClose: () => void, beforeClose?: () => void) {
  const [isClosing, setIsClosing] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const handleAnimatedClose = useCallback(() => {
    if (timer.current) return;
    beforeClose?.();
    setIsClosing(true);
    timer.current = setTimeout(() => {
      timer.current = null;
      onClose();
      setIsClosing(false);
    }, 180);
  }, [onClose, beforeClose]);

  return { isClosing, handleAnimatedClose };
}
