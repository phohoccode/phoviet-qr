import { describe, it, expect, beforeEach, vi } from 'vitest';
import { SoundDeduplicator } from '@/lib/audio/sound-deduplicator';
import { SoundManager, SOUND_PATHS, DEFAULT_ROLE_VOLUMES } from '@/lib/audio/sound-manager';

describe('Phở Việt — Sound Event Deduplicator Unit Tests', () => {
  let deduplicator: SoundDeduplicator;

  beforeEach(() => {
    deduplicator = new SoundDeduplicator();
  });

  it('1. seedBaseline đánh dấu các đơn hàng ban đầu và không cho phép phát âm thanh', () => {
    const existingOrders = ['order-001', 'order-002', 'order-003'];
    deduplicator.seedBaseline(existingOrders.map((id) => `new-order:${id}`));

    // Tất cả các đơn trong baseline phải bị chặn
    expect(deduplicator.checkAndMark('new-order:order-001')).toBe(false);
    expect(deduplicator.checkAndMark('new-order:order-002')).toBe(false);
    expect(deduplicator.checkAndMark('new-order:order-003')).toBe(false);

    // Đơn mới thực sự chưa có trong baseline phải được chấp nhận
    expect(deduplicator.checkAndMark('new-order:order-004')).toBe(true);
  });

  it('2. checkAndMark chỉ trả về true LẦN ĐẦU TIÊN và chặn toàn bộ các lần gọi lặp lại', () => {
    const key = 'new-order:order-100';

    // Lần đầu tiên: Cho phép phát
    expect(deduplicator.checkAndMark(key)).toBe(true);

    // Các lần tiếp theo (do React re-render, Strict Mode, Realtime reconnect, refetch): Chặn hoàn toàn
    expect(deduplicator.checkAndMark(key)).toBe(false);
    expect(deduplicator.checkAndMark(key)).toBe(false);
    expect(deduplicator.checkAndMark(key)).toBe(false);
  });

  it('3. Các loại sự kiện khác nhau của cùng một đơn hàng có khóa riêng biệt và không chặn lẫn nhau', () => {
    const orderId = 'order-200';

    const newOrderKey = `new-order:${orderId}`;
    const orderReadyKey = `order-ready:${orderId}`;
    const paymentSuccessKey = `payment-success:${orderId}`;

    // Cả 3 sự kiện đều phải được phát lần đầu cho cùng một orderId
    expect(deduplicator.checkAndMark(newOrderKey)).toBe(true);
    expect(deduplicator.checkAndMark(orderReadyKey)).toBe(true);
    expect(deduplicator.checkAndMark(paymentSuccessKey)).toBe(true);

    // Nhưng khi gọi lại bất kỳ sự kiện nào thì đều bị chặn
    expect(deduplicator.checkAndMark(newOrderKey)).toBe(false);
    expect(deduplicator.checkAndMark(orderReadyKey)).toBe(false);
    expect(deduplicator.checkAndMark(paymentSuccessKey)).toBe(false);
  });

  it('4. Phục hồi và dọn dẹp bộ nhớ an toàn (prune/maxKeys)', () => {
    const smallDeduplicator = new SoundDeduplicator({ maxKeys: 3, ttlMs: 1000 });

    smallDeduplicator.checkAndMark('key-1');
    smallDeduplicator.checkAndMark('key-2');
    smallDeduplicator.checkAndMark('key-3');
    smallDeduplicator.checkAndMark('key-4'); // Vượt maxKeys, sẽ loại bớt khóa cũ

    expect(smallDeduplicator.checkAndMark('key-4')).toBe(false);
  });
});

describe('Phở Việt — Centralized Sound Manager Unit Tests', () => {
  let soundManager: SoundManager;
  let mockPlay: ReturnType<typeof vi.fn>;
  let mockPause: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    mockPlay = vi.fn().mockResolvedValue(undefined);
    mockPause = vi.fn();

    // Stub window trong Node environment của unit test
    vi.stubGlobal('window', {
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      localStorage: {
        getItem: vi.fn(),
        setItem: vi.fn(),
      },
    });

    // Mock HTMLAudioElement
    class MockAudio {
      src: string;
      volume = 1;
      currentTime = 0;
      loop = false;
      preload = 'auto';
      play = mockPlay;
      pause = mockPause;
      private listeners: Record<string, ((...args: unknown[]) => void)[]> = {};

      constructor(src: string) {
        this.src = src;
      }

      addEventListener(event: string, cb: (...args: unknown[]) => void) {
        this.listeners[event] = this.listeners[event] || [];
        this.listeners[event].push(cb);
        if (event === 'ended') {
          setTimeout(() => cb(), 10);
        }
      }

      removeEventListener(_event: string, _cb: (...args: unknown[]) => void) {}
    }

    vi.stubGlobal('Audio', MockAudio);

    soundManager = new SoundManager();
  });

  it('1. Preload 3 file âm thanh gốc đúng đường dẫn', () => {
    soundManager.preload();

    expect(SOUND_PATHS['new-order']).toBe('/sounds/new-order.wav');
    expect(SOUND_PATHS['order-ready']).toBe('/sounds/order-ready.wav');
    expect(SOUND_PATHS['payment-success']).toBe('/sounds/payment-success.wav');
  });

  it('2. Quản lý trạng thái Bật / Tắt (Enable / Disable)', () => {
    expect(soundManager.isEnabled()).toBe(true);

    soundManager.disable();
    expect(soundManager.isEnabled()).toBe(false);

    soundManager.enable();
    expect(soundManager.isEnabled()).toBe(true);
  });

  it('3. Điều chỉnh âm lượng Master và kiểm tra âm lượng mặc định theo vai trò', () => {
    soundManager.setVolume(0.5);
    expect(soundManager.getVolume()).toBe(0.5);

    // Giới hạn trong khoảng [0, 1]
    soundManager.setVolume(1.5);
    expect(soundManager.getVolume()).toBe(1.0);

    soundManager.setVolume(-0.2);
    expect(soundManager.getVolume()).toBe(0.0);

    expect(DEFAULT_ROLE_VOLUMES.adminNewOrder).toBe(0.8);
    expect(DEFAULT_ROLE_VOLUMES.kitchenNewOrder).toBe(1.0);
    expect(DEFAULT_ROLE_VOLUMES.orderReady).toBe(0.7);
    expect(DEFAULT_ROLE_VOLUMES.paymentSuccess).toBe(0.8);
    expect(DEFAULT_ROLE_VOLUMES.customerNotification).toBe(0.6);
  });

  it('4. Không phát âm thanh khi SoundManager bị vô hiệu hóa (disabled)', async () => {
    soundManager.disable();

    const played = await soundManager.playNewOrder('admin');
    expect(played).toBe(false);
    expect(mockPlay).not.toHaveBeenCalled();
  });

  it('5. Phát âm thanh khi được kích hoạt (enabled)', async () => {
    soundManager.enable();

    void soundManager.playNewOrder('admin');
    expect(mockPlay).toHaveBeenCalled();
  });

  it('6. Xử lý an toàn khi trình duyệt chặn Autoplay (NotAllowedError)', async () => {
    const notAllowedError = new Error('Autoplay blocked');
    notAllowedError.name = 'NotAllowedError';
    mockPlay.mockRejectedValueOnce(notAllowedError);

    // Không được throw lỗi unhandled rejection ra ngoài
    const result = await soundManager.playNewOrder('admin');
    expect(result).toBe(false);
  });
});
