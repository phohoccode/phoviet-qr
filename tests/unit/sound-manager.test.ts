import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { SoundDeduplicator } from '@/lib/audio/sound-deduplicator';
import {
  SoundManager,
  SOUND_PATHS,
  NEW_ORDER_SPEAK_PATHS,
  DEFAULT_ROLE_VOLUMES,
  pickRandomNewOrderSpeakPath,
} from '@/lib/audio/sound-manager';

describe('Phở Việt — Sound Event Deduplicator Unit Tests', () => {
  let deduplicator: SoundDeduplicator;

  beforeEach(() => {
    deduplicator = new SoundDeduplicator();
  });

  it('1. seedBaseline đánh dấu các đơn hàng ban đầu và không cho phép phát âm thanh', () => {
    const existingOrders = ['order-001', 'order-002', 'order-003'];
    deduplicator.seedBaseline(existingOrders.map((id) => `new-order:${id}`));

    expect(deduplicator.checkAndMark('new-order:order-001')).toBe(false);
    expect(deduplicator.checkAndMark('new-order:order-002')).toBe(false);
    expect(deduplicator.checkAndMark('new-order:order-003')).toBe(false);
    expect(deduplicator.checkAndMark('new-order:order-004')).toBe(true);
  });

  it('2. checkAndMark chỉ trả về true LẦN ĐẦU TIÊN và chặn toàn bộ các lần gọi lặp lại', () => {
    const key = 'new-order:order-100';
    expect(deduplicator.checkAndMark(key)).toBe(true);
    expect(deduplicator.checkAndMark(key)).toBe(false);
    expect(deduplicator.checkAndMark(key)).toBe(false);
    expect(deduplicator.checkAndMark(key)).toBe(false);
  });

  it('3. Các loại sự kiện khác nhau của cùng một đơn hàng có khóa riêng biệt và không chặn lẫn nhau', () => {
    const orderId = 'order-200';
    const newOrderKey = `new-order:${orderId}`;
    const orderReadyKey = `order-ready:${orderId}`;
    const paymentSuccessKey = `payment-success:${orderId}`;

    expect(deduplicator.checkAndMark(newOrderKey)).toBe(true);
    expect(deduplicator.checkAndMark(orderReadyKey)).toBe(true);
    expect(deduplicator.checkAndMark(paymentSuccessKey)).toBe(true);

    expect(deduplicator.checkAndMark(newOrderKey)).toBe(false);
    expect(deduplicator.checkAndMark(orderReadyKey)).toBe(false);
    expect(deduplicator.checkAndMark(paymentSuccessKey)).toBe(false);
  });

  it('4. Phục hồi và dọn dẹp bộ nhớ an toàn (prune/maxKeys)', () => {
    const smallDeduplicator = new SoundDeduplicator({ maxKeys: 3, ttlMs: 1000 });

    smallDeduplicator.checkAndMark('key-1');
    smallDeduplicator.checkAndMark('key-2');
    smallDeduplicator.checkAndMark('key-3');
    smallDeduplicator.checkAndMark('key-4');

    expect(smallDeduplicator.checkAndMark('key-4')).toBe(false);
  });
});

describe('Phở Việt — Centralized Sound Manager Unit Tests', () => {
  let soundManager: SoundManager;
  let mockPlay: ReturnType<typeof vi.fn>;
  let mockPause: ReturnType<typeof vi.fn>;
  let playbackEvents: Array<{
    src: string;
    event: 'start' | 'end';
    muted?: boolean;
    volume?: number;
  }>;

  beforeEach(() => {
    playbackEvents = [];
    mockPause = vi.fn();

    vi.stubGlobal('window', {
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      localStorage: {
        getItem: vi.fn(),
        setItem: vi.fn(),
      },
    });

    class MockAudio {
      src: string;
      volume = 1;
      muted = false;
      currentTime = 0;
      loop = false;
      preload = 'auto';
      duration = 0.05;
      pause = mockPause;
      private listeners: Record<string, ((...args: unknown[]) => void)[]> = {};

      constructor(src: string) {
        this.src = src;
      }

      play = vi.fn(async () => {
        playbackEvents.push({ src: this.src, event: 'start' });
        setTimeout(() => {
          playbackEvents.push({ src: this.src, event: 'end' });
          this.emitEnded();
        }, 10);
      });

      addEventListener(event: string, cb: (...args: unknown[]) => void) {
        this.listeners[event] = this.listeners[event] || [];
        this.listeners[event].push(cb);
      }

      removeEventListener(event: string, cb: (...args: unknown[]) => void) {
        this.listeners[event] = (this.listeners[event] || []).filter(
          (fn) => fn !== cb,
        );
      }

      emitEnded() {
        const list = [...(this.listeners.ended || [])];
        this.listeners.ended = [];
        for (const fn of list) {
          fn();
        }
      }
    }

    class TrackedMockAudio extends MockAudio {
      override play = vi.fn(() => {
        const result = mockPlay.call(this);
        if (result && typeof (result as Promise<unknown>).then === 'function') {
          return (result as Promise<unknown>).then(() => {
            if (!this.src.startsWith('data:')) {
              playbackEvents.push({
                src: this.src,
                event: 'start',
                muted: this.muted,
                volume: this.volume,
              });
              setTimeout(() => {
                playbackEvents.push({ src: this.src, event: 'end' });
                this.emitEnded();
              }, 10);
            }
          });
        }
        return Promise.resolve();
      });
    }

    mockPlay = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('Audio', TrackedMockAudio);

    soundManager = new SoundManager();
  });

  it('1. Cấu hình đúng new-order-ring.wav, payment-success.wav và 5 file speak 01–05 có thật trên ổ đĩa', () => {
    soundManager.preload();

    expect(SOUND_PATHS['new-order']).toBe('/sounds/new-order-ring.wav');
    expect(SOUND_PATHS['payment-success']).toBe('/sounds/payment-success.wav');
    expect(NEW_ORDER_SPEAK_PATHS).toEqual([
      '/sounds/new-order-speak-01.mp3',
      '/sounds/new-order-speak-02.mp3',
      '/sounds/new-order-speak-03.mp3',
      '/sounds/new-order-speak-04.mp3',
      '/sounds/new-order-speak-05.mp3',
    ]);

    for (const relPath of [
      SOUND_PATHS['new-order'],
      SOUND_PATHS['payment-success'],
      ...NEW_ORDER_SPEAK_PATHS,
    ]) {
      const absPath = path.join(process.cwd(), 'public', relPath.replace(/^\//, ''));
      expect(existsSync(absPath)).toBe(true);
    }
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

    const played = await soundManager.playNewOrderWithSpeak('kitchen');
    expect(played).toBe(false);
    expect(playbackEvents).toHaveLength(0);
  });

  it('5. Phát new-order-ring.wav xong rồi mới phát ngẫu nhiên new-order-speak-01..05.mp3 cho bếp', async () => {
    soundManager.enable();

    const played = await soundManager.playNewOrderWithSpeak('kitchen', () => 0.45);
    expect(played).toBe(true);

    expect(playbackEvents).toEqual([
      { src: '/sounds/new-order-ring.wav', event: 'start', muted: false, volume: 1 },
      { src: '/sounds/new-order-ring.wav', event: 'end' },
      { src: '/sounds/new-order-speak-03.mp3', event: 'start', muted: false, volume: 1 },
      { src: '/sounds/new-order-speak-03.mp3', event: 'end' },
    ]);
  });

  it('6. Chọn ngẫu nhiên phủ đủ 5 câu speak 01–05', () => {
    expect(pickRandomNewOrderSpeakPath(() => 0.0)).toBe('/sounds/new-order-speak-01.mp3');
    expect(pickRandomNewOrderSpeakPath(() => 0.25)).toBe('/sounds/new-order-speak-02.mp3');
    expect(pickRandomNewOrderSpeakPath(() => 0.5)).toBe('/sounds/new-order-speak-03.mp3');
    expect(pickRandomNewOrderSpeakPath(() => 0.75)).toBe('/sounds/new-order-speak-04.mp3');
    expect(pickRandomNewOrderSpeakPath(() => 0.99)).toBe('/sounds/new-order-speak-05.mp3');
  });

  it('7. Không phát phần speak nếu new-order-ring bị chặn autoplay (NotAllowedError)', async () => {
    const notAllowedError = new Error('Autoplay blocked');
    notAllowedError.name = 'NotAllowedError';
    mockPlay.mockRejectedValueOnce(notAllowedError);

    const result = await soundManager.playNewOrderWithSpeak('kitchen');
    expect(result).toBe(false);
    expect(playbackEvents).toHaveLength(0);
  });

  it('8. Mô phỏng 10 đơn hàng liên tiếp vào bếp đều giữ đúng thứ tự ring -> speak', async () => {
    soundManager.enable();
    const rolls = [0.05, 0.25, 0.45, 0.65, 0.85, 0.15, 0.35, 0.55, 0.75, 0.95];

    for (let i = 0; i < 10; i += 1) {
      const ok = await soundManager.playNewOrderWithSpeak('kitchen', () => rolls[i]);
      expect(ok).toBe(true);
    }

    const startEvents = playbackEvents.filter((e) => e.event === 'start');
    expect(startEvents).toHaveLength(20);
    for (let i = 0; i < 10; i += 1) {
      expect(startEvents[i * 2].src).toBe('/sounds/new-order-ring.wav');
      expect(startEvents[i * 2].muted).toBe(false);
      expect(startEvents[i * 2 + 1].src).toMatch(/^\/sounds\/new-order-speak-0[1-5]\.mp3$/);
      expect(startEvents[i * 2 + 1].muted).toBe(false);
    }
  });

  it('9. unlock thất bại rồi thành công không bao giờ làm kẹt muted=true trên new-order-ring.wav', async () => {
    soundManager.preload();
    const abortErr = new Error('Interrupted');
    abortErr.name = 'AbortError';
    mockPlay.mockRejectedValueOnce(abortErr);

    const firstUnlock = await soundManager.unlock();
    expect(firstUnlock).toBe(false);

    const secondUnlock = await soundManager.unlock();
    expect(secondUnlock).toBe(true);

    const ok = await soundManager.playNewOrderWithSpeak('kitchen', () => 0.2);
    expect(ok).toBe(true);
    expect(playbackEvents).toEqual([
      { src: '/sounds/new-order-ring.wav', event: 'start', muted: false, volume: 1 },
      { src: '/sounds/new-order-ring.wav', event: 'end' },
      { src: '/sounds/new-order-speak-02.mp3', event: 'start', muted: false, volume: 1 },
      { src: '/sounds/new-order-speak-02.mp3', event: 'end' },
    ]);
  });
});
