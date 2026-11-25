/**
 * Phở Việt — Centralized Sound Manager
 * Quản lý phát âm thanh thông báo nghiệp vụ toàn hệ thống:
 * - Preload 3 file âm thanh gốc: /sounds/new-order.wav, /sounds/order-ready.wav, /sounds/payment-success.wav
 * - Tái sử dụng HTMLAudioElement instances (không tạo mới trên mỗi render, không rò rỉ bộ nhớ).
 * - Xử lý an toàn chính sách Autoplay của trình duyệt (Chrome, Safari, iOS, Edge, Android).
 * - Hàng đợi âm thanh tuần tự (Audio Queue) nhẹ nhàng, không phát đè âm thanh, giới hạn độ sâu hàng đợi.
 * - Lưu tùy chọn âm thanh (Bật/Tắt, Âm lượng) theo thiết bị qua localStorage.
 */

export type SoundType = 'new-order' | 'order-ready' | 'payment-success';
export type SoundRole = 'admin' | 'kitchen' | 'customer';

export const SOUND_PATHS: Record<SoundType, string> = {
  'new-order': '/sounds/new-order.wav',
  'order-ready': '/sounds/order-ready.wav',
  'payment-success': '/sounds/payment-success.wav',
};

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

interface QueueItem {
  type: SoundType;
  volume: number;
  resolve: (played: boolean) => void;
}

export class SoundManager {
  private audioInstances: Map<SoundType, HTMLAudioElement> = new Map();
  private enabled = true;
  private masterVolume = 1.0;
  private unlocked = false;
  private queue: QueueItem[] = [];
  private isPlaying = false;
  private maxQueueDepth = 4;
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

  /** Lắng nghe thao tác người dùng đầu tiên để unlock quyền autoplay */
  private registerAutoplayUnlockListeners(): void {
    if (typeof window === 'undefined') return;

    const unlockHandler = () => {
      void this.unlock();
      window.removeEventListener('click', unlockHandler, true);
      window.removeEventListener('touchstart', unlockHandler, true);
      window.removeEventListener('keydown', unlockHandler, true);
    };

    window.addEventListener('click', unlockHandler, { capture: true, once: true });
    window.addEventListener('touchstart', unlockHandler, { capture: true, once: true });
    window.addEventListener('keydown', unlockHandler, { capture: true, once: true });
  }

  /**
   * Preload 3 file âm thanh gốc vào bộ nhớ.
   * Tái sử dụng đối tượng Audio instance, tuyệt đối không tạo mới sau mỗi render.
   */
  preload(): void {
    if (typeof window === 'undefined' || this.isPreloaded) return;

    const types: SoundType[] = ['new-order', 'order-ready', 'payment-success'];
    for (const type of types) {
      this.getOrCreateAudio(type);
    }
    this.isPreloaded = true;
  }

  /** Lấy hoặc khởi tạo instance HTMLAudioElement */
  private getOrCreateAudio(
    type: SoundType,
    preloadMode: HTMLAudioElement['preload'] = 'auto',
  ): HTMLAudioElement | null {
    if (typeof window === 'undefined') return null;

    let audio = this.audioInstances.get(type);
    if (!audio) {
      audio = new Audio(SOUND_PATHS[type]);
      audio.preload = preloadMode;
      audio.loop = false;
      this.audioInstances.set(type, audio);
    }
    return audio;
  }

  /** Unlock quyền phát âm thanh của trình duyệt mà không ép tải đồng loạt 1.37 MB .wav */
  async unlock(): Promise<boolean> {
    if (this.unlocked) return true;
    if (typeof window === 'undefined') return false;

    try {
      const testAudio = this.getOrCreateAudio('new-order', 'metadata');
      if (testAudio) {
        // Keep the user-gesture unlock, but make the probe unconditionally
        // silent so clicking a dashboard tab can never produce a sound.
        const previousMuted = testAudio.muted;
        const previousVolume = testAudio.volume;
        testAudio.muted = true;
        testAudio.volume = 0;
        await testAudio.play();
        testAudio.pause();
        testAudio.currentTime = 0;
        testAudio.muted = previousMuted;
        testAudio.volume = previousVolume;
      }
      this.unlocked = true;
      return true;
    } catch {
      return false;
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
    this.queue = []; // Xóa sạch hàng đợi khi tắt âm thanh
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
   * Phát âm thanh Đơn mới (new-order.wav).
   * - Admin POS: 80% volume
   * - Kitchen Display: 100% volume
   */
  async playNewOrder(role: 'admin' | 'kitchen' = 'admin'): Promise<boolean> {
    const baseVolume =
      role === 'kitchen'
        ? DEFAULT_ROLE_VOLUMES.kitchenNewOrder
        : DEFAULT_ROLE_VOLUMES.adminNewOrder;
    return this.enqueue('new-order', baseVolume);
  }

  /**
   * Phát âm thanh Món đã làm xong (order-ready.wav).
   * - Admin POS: 70% volume
   * - Customer: 60% volume
   */
  async playOrderReady(role: 'admin' | 'customer' = 'admin'): Promise<boolean> {
    const baseVolume =
      role === 'customer'
        ? DEFAULT_ROLE_VOLUMES.customerNotification
        : DEFAULT_ROLE_VOLUMES.orderReady;
    return this.enqueue('order-ready', baseVolume);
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
    return this.enqueue('payment-success', baseVolume);
  }

  /**
   * Phát âm thanh kiểm tra (Test Sound)
   */
  async playTestSound(type: SoundType = 'new-order'): Promise<boolean> {
    return this.enqueue(type, 0.7);
  }

  /** Đưa âm thanh vào hàng đợi để phát tuần tự, không phát đè */
  private enqueue(type: SoundType, baseVolume: number): Promise<boolean> {
    if (!this.enabled || typeof window === 'undefined') {
      return Promise.resolve(false);
    }

    // Nếu hàng đợi đã quá tải, loại bỏ yêu cầu cũ nhất để giữ thông tin mới nhất
    if (this.queue.length >= this.maxQueueDepth) {
      const dropped = this.queue.shift();
      dropped?.resolve(false);
    }

    return new Promise<boolean>((resolve) => {
      const calculatedVolume = Math.max(
        0,
        Math.min(1, baseVolume * this.masterVolume)
      );

      this.queue.push({
        type,
        volume: calculatedVolume,
        resolve,
      });

      this.processQueue();
    });
  }

  /** Xử lý hàng đợi phát tuần tự */
  private processQueue(): void {
    if (this.isPlaying || this.queue.length === 0) return;

    const item = this.queue.shift();
    if (!item) return;

    const audio = this.getOrCreateAudio(item.type);
    if (!audio) {
      item.resolve(false);
      this.processQueue();
      return;
    }

    this.isPlaying = true;
    audio.volume = item.volume;
    audio.currentTime = 0;

    let hasCleanedUp = false;
    const timerHolder: { id?: ReturnType<typeof setTimeout> } = {};

    const cleanup = (success: boolean) => {
      if (hasCleanedUp) return;
      hasCleanedUp = true;
      if (timerHolder.id !== undefined) clearTimeout(timerHolder.id);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
      this.isPlaying = false;
      item.resolve(success);

      // Khoảng nghỉ nhỏ 150ms giữa hai âm thanh liên tiếp để nghe rõ từng âm
      setTimeout(() => {
        this.processQueue();
      }, 150);
    };

    const onEnded = () => cleanup(true);
    const onError = () => cleanup(false);

    audio.addEventListener('ended', onEnded, { once: true });
    audio.addEventListener('error', onError, { once: true });

    // Timeout an toàn 4.5s phòng trường hợp trình duyệt không kích hoạt ended event
    timerHolder.id = setTimeout(() => {
      cleanup(true);
    }, 4500);

    const playPromise = audio.play();
    if (playPromise !== undefined) {
      playPromise
        .then(() => {
          this.unlocked = true;
        })
        .catch((err: unknown) => {
          // Trình duyệt chặn autoplay hoặc tương tác bị giới hạn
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
