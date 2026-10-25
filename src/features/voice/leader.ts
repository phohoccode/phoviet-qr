/** One audible tab for this origin/profile, across every owner/guest scope. */
const AUDIO_LOCK = 'phoviet:voice:audio:v1';

/** No lease fallback: without atomic browser ownership, remain silent. */
export function acquireVoiceLeadership(scope: string, onLost?: () => void): Promise<(() => void) | null> {
  if (!scope || scope.length > 512 || typeof navigator === 'undefined' || !navigator.locks ||
      typeof window === 'undefined' || (typeof document !== 'undefined' && document.visibilityState === 'hidden')) {
    return Promise.resolve(null);
  }
  return new Promise(resolve => {
    let resolved = false;
    let released = false;
    let unlock: (() => void) | undefined;
    const settle = (release: (() => void) | null) => {
      if (resolved) return;
      resolved = true;
      clearTimeout(timer);
      resolve(release);
    };
    const release = () => {
      if (released) return;
      released = true;
      window.removeEventListener('pagehide', lost);
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', hidden);
      unlock?.();
    };
    const lost = () => {
      if (released) return;
      release();
      try { onLost?.(); } catch { /* Audio ownership cannot fail an application flow. */ }
    };
    const hidden = () => { if (document.visibilityState === 'hidden') lost(); };
    const timer = setTimeout(() => { settle(null); }, 1500);
    try {
      // Web Locks rejects `{signal, ifAvailable}` together with NotSupportedError.
      // `ifAvailable` already makes this request non-blocking; the bounded timer
      // below handles an implementation that never invokes the callback.
      void navigator.locks.request(AUDIO_LOCK, { ifAvailable: true, mode: 'exclusive' }, async lock => {
        if (!lock || resolved) { settle(null); return; }
        const hold = new Promise<void>(done => { unlock = done; });
        window.addEventListener('pagehide', lost, { once: true });
        if (typeof document !== 'undefined') document.addEventListener('visibilitychange', hidden);
        settle(release);
        await hold;
      }).catch(() => { if (resolved) lost(); else settle(null); });
    } catch { settle(null); }
  });
}
