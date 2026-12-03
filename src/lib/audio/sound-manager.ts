/**
 * Phở Việt — Centralized Sound Manager
 * Quản lý phát âm thanh thông báo nghiệp vụ toàn hệ thống:
 * - Âm chuông đơn mới: /sounds/new-order-ring.wav
 * - Âm đọc thông báo đơn mới cho bếp (ngẫu nhiên 01–05): /sounds/new-order-speak-01..05.mp3
 * - Âm thanh toán thành công: /sounds/payment-success.wav
 * - Tái sử dụng HTMLAudioElement instances (không tạo mới trên mỗi render, không rò rỉ bộ nhớ).
 * - Xử lý an toàn chính sách Autoplay của trình duyệt (Chrome, Safari, iOS, Edge, Android).
 * - Hàng đợi âm thanh tuần tự (Audio Queue), phát nối tiếp chuông -> speak không bị đè tiếng.
 * - Lưu tùy chọn âm thanh (Bật/Tắt, Âm lượng) theo thiết bị qua localStorage.
 */

export type SoundType = 'new-order' | 'order-ready' | 'payment-success';
export type SoundRole = 'admin' | 'kitchen' | 'customer';

export const SOUND_PATHS: Record<SoundType, string> = {
  'new-order': '/sounds/new-order-ring.wav',
  'order-ready': '/sounds/order-ready.wav',
  'payment-success': '/sounds/payment-success.wav',
};

export const NEW_ORDER_SPEAK_PATHS = [
  '/sounds/new-order-speak-01.mp3',
  '/sounds/new-order-speak-02.mp3',
  '/sounds/new-order-speak-03.mp3',
  '/sounds/new-order-speak-04.mp3',
  '/sounds/new-order-speak-05.mp3',
] as const;

export type NewOrderSpeakPath = (typeof NEW_ORDER_SPEAK_PATHS)[number];

// Cấu hình âm lượng mặc định theo vai trò và nghiệp vụ (0.0 - 1.0)
export const DEFAULT_ROLE_VOLUMES = {
  adminNewOrder: 0.8,
  kitchenNewOrder: 1.0,
  orderReady: 0.7,
  paymentSuccess: 0.8,
  customerNotification: 0.6,
};

const STORAGE_KEY_ENABLED = 'pho_viet_sound_enabled';
const STORAGE_KEY_VOLUME = 'pho_viet_sound_volume';
// Minimal silent 1-sample PCM WAV data URI used exclusively to probe/unlock browser autoplay
// without ever muting, pausing, or altering preload state on real notification audio elements.
const SILENT_UNLOCK_WAV =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

interface AudioStep {
  cacheKey: string;
  src: string;
  volume: number;
}

interface QueueItem {
  steps: AudioStep[];
  resolve: (played: boolean) => void;
}

export function pickRandomNewOrderSpeakPath(
  randomFn: () => number = Math.random,
): NewOrderSpeakPath {
  const raw = randomFn();
  const normalized = Number.isFinite(raw) ? Math.min(0.999999, Math.max(0, raw)) : 0;
  const index = Math.floor(normalized * NEW_ORDER_SPEAK_PATHS.length);
  return NEW_ORDER_SPEAK_PATHS[index] ?? NEW_ORDER_SPEAK_PATHS[0];
}

export class SoundManager {
  private audioInstances: Map<string, HTMLAudioElement> = new Map();
  private currentAudio: HTMLAudioElement | null = null;
  private enabled = true;
  private masterVolume = 1.0;
  private unlocked = false;
  private queue: QueueItem[] = [];
  private isPlaying = false;
  private maxQueueDepth = 6;
  private isPreloaded = false;

  constructor() {
    this.initFromStorage();
    this.registerAutoplayUnlockListeners();
  }

  /** Đọc cấu hình từ localStorage nếu đang ở môi trường trình duyệt */
  private initFromStorage(): void {
    if (typeof window === 'undefined') return;

    try {
      const storedEnabled = localStorage.getItem(STORAGE_KEY_ENABLED);
      if (storedEnabled !== null) {
        this.enabled = storedEnabled === 'true';
      }

      const storedVolume = localStorage.getItem(STORAGE_KEY_VOLUME);
      if (storedVolume !== null) {
        const parsed = parseFloat(storedVolume);
        if (!isNaN(parsed) && parsed >= 0 && parsed <= 1) {
          this.masterVolume = parsed;
        }
      }
    } catch {
      // Bỏ qua lỗi truy cập localStorage (private mode hoặc quota)
    }
  }

  /** Lắng nghe thao tác người dùng cho đến khi unlock thành công quyền autoplay */
  private registerAutoplayUnlockListeners(): void {
    if (typeof window === 'undefined') return;

    const removeListeners = () => {
      window.removeEventListener('click', unlockHandler, true);
      window.removeEventListener('touchend', unlockHandler, true);
      window.removeEventListener('keydown', unlockHandler, true);
    };

    const unlockHandler = () => {
      void this.unlock().then((ok) => {
        if (ok) {
          removeListeners();
        }
      });
    };

    window.addEventListener('click', unlockHandler, { capture: true, passive: true });
    window.addEventListener('touchend', unlockHandler, { capture: true, passive: true });
    window.addEventListener('keydown', unlockHandler, { capture: true });
  }

  /**
   * Preload các file âm thanh đang dùng (chuông đơn mới, thanh toán, và 5 câu speak 01–05).
   * Tái sử dụng đối tượng Audio instance, tuyệt đối không tạo mới sau mỗi render.
   */
  preload(): void {
    if (typeof window === 'undefined' || this.isPreloaded) return;

    this.getOrCreateAudioBySrc('new-order', SOUND_PATHS['new-order']);
    this.getOrCreateAudioBySrc('payment-success', SOUND_PATHS['payment-success']);
    for (let i = 0; i < NEW_ORDER_SPEAK_PATHS.length; i += 1) {
      const path = NEW_ORDER_SPEAK_PATHS[i];
      this.getOrCreateAudioBySrc(`new-order-speak-${i + 1}`, path);
    }
    this.isPreloaded = true;
  }

  /** Lấy hoặc khởi tạo instance HTMLAudioElement theo cacheKey & đường dẫn */
  private getOrCreateAudioBySrc(
    cacheKey: string,
    src: string,
    preloadMode: HTMLAudioElement['preload'] = 'auto',
  ): HTMLAudioElement | null {
    if (typeof window === 'undefined') return null;

    let audio = this.audioInstances.get(cacheKey);
    if (!audio) {
      audio = new Audio(src);
      audio.preload = preloadMode;
      audio.loop = false;
      this.audioInstances.set(cacheKey, audio);
    }
    return audio;
  }

  /** Unlock quyền phát âm thanh của trình duyệt một cách im lặng bằng silent WAV riêng biệt */
  async unlock(): Promise<boolean> {
    if (this.unlocked) return true;
    if (typeof window === 'undefined') return false;

    const probeAudio = this.getOrCreateAudioBySrc(
      '__unlock_probe__',
      SILENT_UNLOCK_WAV,
      'auto',
    );
    if (!probeAudio) return false;

    const previousMuted = probeAudio.muted;
    const previousVolume = probeAudio.volume;
    try {
      probeAudio.muted = true;
      probeAudio.volume = 0;
      await probeAudio.play();
      probeAudio.pause();
      probeAudio.currentTime = 0;
      this.unlocked = true;
      return true;
    } catch {
      return false;
    } finally {
      probeAudio.muted = previousMuted;
      probeAudio.volume = previousVolume;
    }
  }

  isUnlocked(): boolean {
    return this.unlocked;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  getVolume(): number {
    return this.masterVolume;
  }

  enable(): void {
    this.enabled = true;
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(STORAGE_KEY_ENABLED, 'true');
      } catch {}
    }
  }

  disable(): void {
    this.enabled = false;
    for (const dropped of this.queue) {
      dropped.resolve(false);
    }
    this.queue = [];
    if (this.currentAudio) {
      try {
        this.currentAudio.pause();
        this.currentAudio.currentTime = 0;
      } catch {}
    }
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(STORAGE_KEY_ENABLED, 'false');
      } catch {}
    }
  }

  setVolume(volume: number): void {
    const clamped = Math.max(0, Math.min(1, volume));
    this.masterVolume = clamped;
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(STORAGE_KEY_VOLUME, String(clamped));
      } catch {}
    }
  }

  /**
   * Phát âm thanh chuông Đơn mới (new-order-ring.wav).
   * - Admin POS: 80% volume
   * - Kitchen Display: 100% volume
   */
  async playNewOrder(role: 'admin' | 'kitchen' = 'admin'): Promise<boolean> {
    const baseVolume =
      role === 'kitchen'
        ? DEFAULT_ROLE_VOLUMES.kitchenNewOrder
        : DEFAULT_ROLE_VOLUMES.adminNewOrder;
    return this.enqueueSteps([
      {
        cacheKey: 'new-order',
        src: SOUND_PATHS['new-order'],
        volume: this.resolveVolume(baseVolume),
      },
    ]);
  }

  /**
   * Phát chuỗi âm thanh Đơn mới cho Bếp:
   * 1. Phát tiếng chuông /sounds/new-order-ring.wav
   * 2. Sau khi tiếng chuông chạy xong, phát ngẫu nhiên 1 file speak 01–05
   *    (/sounds/new-order-speak-01.mp3 .. /sounds/new-order-speak-05.mp3)
   */
  async playNewOrderWithSpeak(
    role: 'admin' | 'kitchen' = 'kitchen',
    randomFn: () => number = Math.random,
  ): Promise<boolean> {
    const baseVolume =
      role === 'kitchen'
        ? DEFAULT_ROLE_VOLUMES.kitchenNewOrder
        : DEFAULT_ROLE_VOLUMES.adminNewOrder;
    const volume = this.resolveVolume(baseVolume);
    const speakPath = pickRandomNewOrderSpeakPath(randomFn);
    const speakIdx = NEW_ORDER_SPEAK_PATHS.indexOf(speakPath) + 1;

    return this.enqueueSteps([
      {
        cacheKey: 'new-order',
        src: SOUND_PATHS['new-order'],
        volume,
      },
      {
        cacheKey: `new-order-speak-${speakIdx}`,
        src: speakPath,
        volume,
      },
    ]);
  }

  /**
   * Phát âm thanh Món đã làm xong.
   * - Admin POS: 70% volume
   * - Customer: 60% volume
   */
  async playOrderReady(role: 'admin' | 'customer' = 'admin'): Promise<boolean> {
    const baseVolume =
      role === 'customer'
        ? DEFAULT_ROLE_VOLUMES.customerNotification
        : DEFAULT_ROLE_VOLUMES.orderReady;
    return this.enqueueSteps([
      {
        cacheKey: 'order-ready',
        src: SOUND_PATHS['order-ready'],
        volume: this.resolveVolume(baseVolume),
      },
    ]);
  }

  /**
   * Phát âm thanh Thanh toán thành công (payment-success.wav).
   * - Admin POS: 80% volume
   * - Customer: 60% volume
   */
  async playPaymentSuccess(role: 'admin' | 'customer' = 'admin'): Promise<boolean> {
    const baseVolume =
      role === 'customer'
        ? DEFAULT_ROLE_VOLUMES.customerNotification
        : DEFAULT_ROLE_VOLUMES.paymentSuccess;
    return this.enqueueSteps([
      {
        cacheKey: 'payment-success',
        src: SOUND_PATHS['payment-success'],
        volume: this.resolveVolume(baseVolume),
      },
    ]);
  }

  /**
   * Phát âm thanh kiểm tra (Test Sound)
   */
  async playTestSound(type: SoundType = 'new-order'): Promise<boolean> {
    return this.enqueueSteps([
      {
        cacheKey: type,
        src: SOUND_PATHS[type],
        volume: this.resolveVolume(0.7),
      },
    ]);
  }

  private resolveVolume(baseVolume: number): number {
    return Math.max(0, Math.min(1, baseVolume * this.masterVolume));
  }

  /** Đưa chuỗi bước âm thanh vào hàng đợi để phát tuần tự, không phát đè */
  private enqueueSteps(steps: AudioStep[]): Promise<boolean> {
    if (!this.enabled || typeof window === 'undefined' || steps.length === 0) {
      return Promise.resolve(false);
    }

    // Nếu hàng đợi đã quá tải, loại bỏ yêu cầu cũ nhất để giữ thông tin mới nhất
    if (this.queue.length >= this.maxQueueDepth) {
      const dropped = this.queue.shift();
      dropped?.resolve(false);
    }

    return new Promise<boolean>((resolve) => {
      this.queue.push({
        steps,
        resolve,
      });

      this.processQueue();
    });
  }

  /** Xử lý hàng đợi phát tuần tự từng QueueItem (mỗi item có thể gồm 1 hoặc nhiều AudioStep nối tiếp) */
  private processQueue(): void {
    if (this.isPlaying || this.queue.length === 0) return;

    const item = this.queue.shift();
    if (!item) return;

    this.isPlaying = true;
    this.playStepSequence(item.steps, 0, (played) => {
      this.isPlaying = false;
      item.resolve(played);
      setTimeout(() => {
        this.processQueue();
      }, 150);
    });
  }

  private playStepSequence(
    steps: AudioStep[],
    index: number,
    done: (played: boolean) => void,
  ): void {
    if (!this.enabled || index >= steps.length) {
      done(index > 0 && this.enabled);
      return;
    }

    const step = steps[index];
    this.playSingleStep(step, (success) => {
      if (!success || !this.enabled) {
        done(false);
        return;
      }

      if (index + 1 >= steps.length) {
        done(true);
        return;
      }

      // Khoảng nghỉ nhỏ 120ms sau khi ring kết thúc rồi mới phát phần speak
      setTimeout(() => {
        this.playStepSequence(steps, index + 1, done);
      }, 120);
    });
  }

  private playSingleStep(
    step: AudioStep,
    onComplete: (success: boolean) => void,
  ): void {
    const audio = this.getOrCreateAudioBySrc(step.cacheKey, step.src);
    if (!audio) {
      onComplete(false);
      return;
    }

    this.currentAudio = audio;
    audio.preload = 'auto';
    audio.muted = false;
    audio.volume = step.volume;
    audio.currentTime = 0;

    let hasCleanedUp = false;
    const timerHolder: { id?: ReturnType<typeof setTimeout> } = {};

    const cleanup = (success: boolean) => {
      if (hasCleanedUp) return;
      hasCleanedUp = true;
      if (timerHolder.id !== undefined) clearTimeout(timerHolder.id);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
      if (this.currentAudio === audio) {
        this.currentAudio = null;
      }
      onComplete(success);
    };

    const onEnded = () => cleanup(true);
    const onError = () => cleanup(false);

    audio.addEventListener('ended', onEnded, { once: true });
    audio.addEventListener('error', onError, { once: true });

    // Timeout an toàn phòng trường hợp trình duyệt không kích hoạt ended event
    const durationMs =
      typeof audio.duration === 'number' &&
      Number.isFinite(audio.duration) &&
      audio.duration > 0
        ? Math.ceil(audio.duration * 1000) + 2500
        : 8000;
    timerHolder.id = setTimeout(() => {
      cleanup(true);
    }, Math.max(6000, durationMs));

    const playPromise = audio.play();
    if (playPromise !== undefined) {
      playPromise
        .then(() => {
          this.unlocked = true;
        })
        .catch((err: unknown) => {
          if ((err as Error)?.name === 'NotAllowedError') {
            this.unlocked = false;
          }
          cleanup(false);
        });
    }
  }
}

/** Singleton instance dùng chung toàn frontend */
export const soundManager = new SoundManager();
