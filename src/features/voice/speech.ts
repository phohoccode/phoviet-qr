/** Client-only Web Speech boundary. Callers provide approved template output only. */
const FIXED_MESSAGES = new Set([
  "Hệ thống âm thanh Phở Việt đã sẵn sàng.",
  "Có giao dịch cần đối soát thanh toán.",
  "Có đơn mới trong hàng đợi.",
  "Bàn của bạn đã thanh toán. Cảm ơn quý khách!",
]);
const TICKET = "(?:[1-9][0-9]{0,4}|mới)";
const SAFE_SENTENCES = [
  new RegExp(`^Có đơn mang đi mới, số phiếu ${TICKET}\\.$`, "u"),
  new RegExp(
    `^Có đơn mới tại bàn [\\p{L}\\p{N} ._\\-]{1,32}, số phiếu ${TICKET}\\.$`,
    "u",
  ),
  /^Có [1-9][0-9]{0,4} đơn mới trong hàng đợi\.$/u,
  new RegExp(`^Đơn số ${TICKET} đã thanh toán thành công\\.$`, "u"),
  new RegExp(
    `^Đơn số ${TICKET} đã sẵn sàng\\. Vui lòng đến quầy nhận món\\.$`,
    "u",
  ),
];

export function isApprovedSpeechText(text: string): boolean {
  return (
    text.length <= 160 &&
    !/[0-9]{6,}/u.test(text) &&
    (FIXED_MESSAGES.has(text) ||
      SAFE_SENTENCES.some((pattern) => pattern.test(text)))
  );
}

export function isVietnameseSpeechVoice(voice: SpeechSynthesisVoice): boolean {
  return /^(vi|vi-vn)$/i.test(voice.lang.replaceAll("_", "-"));
}

type ActiveSpeech = { owner: BrowserSpeech; cancel: () => void };
let activeSpeech: ActiveSpeech | null = null;

export class BrowserSpeech {
  private voice: SpeechSynthesisVoice | null = null;

  get supported(): boolean {
    return (
      typeof window !== "undefined" &&
      typeof window.speechSynthesis?.speak === "function" &&
      typeof window.SpeechSynthesisUtterance === "function"
    );
  }

  /** Never selects an English voice from a Vietnamese-sounding display name. */
  loadVoice(signal?: AbortSignal): Promise<boolean> {
    if (signal?.aborted) return Promise.reject(new Error("VOICE_CANCELLED"));
    if (!this.supported) return Promise.resolve(false);
    const synth = window.speechSynthesis;
    const find = () => {
      try {
        const voices = synth.getVoices();

        return (
          voices.find(
            (v) => v.lang.toLowerCase().replaceAll("_", "-") === "vi-vn",
          ) ??
          voices.find(isVietnameseSpeechVoice) ??
          null
        );
      } catch {
        return null;
      }
    };
    this.voice = find();
    if (this.voice) return Promise.resolve(true);
    return new Promise((resolve, reject) => {
      let finished = false;
      const cleanup = () => {
        clearTimeout(timer);
        synth.removeEventListener("voiceschanged", changed);
        signal?.removeEventListener("abort", aborted);
      };
      const finish = (aborted = false) => {
        if (finished) return;
        finished = true;
        cleanup();
        if (aborted) reject(new Error("VOICE_CANCELLED"));
        else {
          this.voice = find();
          resolve(this.voice !== null);
        }
      };
      const changed = () => {
        if (find()) finish();
      };
      const aborted = () => finish(true);
      const timer = setTimeout(() => finish(), 1200);
      synth.addEventListener("voiceschanged", changed);
      signal?.addEventListener("abort", aborted, { once: true });
      // Account for a voice becoming available while listeners were installed.
      changed();
    });
  }

  speak(text: string): Promise<void> {
    if (!isApprovedSpeechText(text))
      return Promise.reject(new Error("VOICE_UNSAFE_TEXT"));
    if (!this.supported) return Promise.reject(new Error("VOICE_UNSUPPORTED"));
    if (
      typeof document !== "undefined" &&
      document.visibilityState === "hidden"
    )
      return Promise.reject(new Error("VOICE_BLOCKED"));
    if (!this.voice || !isVietnameseSpeechVoice(this.voice))
      return Promise.reject(new Error("VOICE_NO_VIETNAMESE"));
    const synth = window.speechSynthesis;
    if (activeSpeech || synth.speaking || synth.pending)
      return Promise.reject(new Error("VOICE_BUSY"));
    return new Promise((resolve, reject) => {
      let utterance: SpeechSynthesisUtterance;
      try {
        utterance = new window.SpeechSynthesisUtterance(text);
      } catch {
        reject(new Error("VOICE_FAILED"));
        return;
      }
      let settled = false;
      let started = false;
      let timer: ReturnType<typeof setTimeout>;
      const finish = (code?: string, cancel = false) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        utterance.onstart = utterance.onend = utterance.onerror = null;
        if (activeSpeech?.owner === this) {
          if (cancel) {
            try {
              synth.cancel();
            } catch {
              /* Fixed error below. */
            }
          }
          activeSpeech = null;
        }
        if (code) reject(new Error(code));
        else resolve();
      };
      activeSpeech = {
        owner: this,
        cancel: () => finish("VOICE_CANCELLED", true),
      };
      utterance.voice = this.voice;
      utterance.lang = this.voice!.lang;
      utterance.rate = 1;
      utterance.pitch = 1;
      utterance.onstart = () => {
        started = true;
        clearTimeout(timer);
        timer = setTimeout(() => finish("VOICE_TIMEOUT", true), 20000);
      };
      utterance.onend = () => finish(started ? undefined : "VOICE_BLOCKED");
      utterance.onerror = (event) =>
        finish(
          event.error === "not-allowed" ? "VOICE_BLOCKED" : "VOICE_FAILED",
        );
      timer = setTimeout(() => finish("VOICE_TIMEOUT", true), 5000);
      try {
        synth.speak(utterance);
      } catch {
        finish("VOICE_FAILED", true);
      }
    });
  }

  /** Does not cancel utterances owned by another consumer/adapter. */
  cancel(): void {
    if (activeSpeech?.owner === this) activeSpeech.cancel();
  }
}
