/**
 * Phở Việt — Sound Event Deduplicator
 * Đảm bảo mỗi sự kiện nghiệp vụ chỉ phát âm thanh DUY NHẤT một lần trên mỗi màn hình:
 * - Khắc phục hoàn toàn React Strict Mode double-invoke, React re-render, component remount.
 * - Khắc phục Supabase Realtime resend, reconnect, refetch dữ liệu, hydration, snapshot baseline.
 * - Phân biệt dữ liệu snapshot ban đầu với sự kiện mới thực sự.
 */

export interface DeduplicationOptions {
  maxKeys?: number;
  ttlMs?: number; // Mặc định 1 giờ
}

export class SoundDeduplicator {
  private seenKeys: Map<string, number> = new Map();
  private maxKeys: number;
  private ttlMs: number;

  constructor(options: DeduplicationOptions = {}) {
    this.maxKeys = options.maxKeys ?? 2000;
    this.ttlMs = options.ttlMs ?? 60 * 60 * 1000; // 1 giờ
  }

  /**
   * Khởi tạo baseline từ dữ liệu snapshot ban đầu.
   * Tất cả các khóa này sẽ được đánh dấu là "đã biết", TUYỆT ĐỐI không phát âm thanh.
   */
  seedBaseline(keys: string[]): void {
    const now = Date.now();
    for (const key of keys) {
      if (key) {
        this.seenKeys.set(key, now);
      }
    }
    this.pruneIfNeeded();
  }

  /**
   * Kiểm tra và đánh dấu một sự kiện.
   * Trả về `true` NẾU VÀ CHỈ NẾU sự kiện này chưa từng được phát âm thanh.
   * Nếu đã phát rồi, trả về `false`.
   */
  checkAndMark(key: string): boolean {
    if (!key) return false;

    const now = Date.now();
    const existingTime = this.seenKeys.get(key);

    if (existingTime !== undefined) {
      // Đã từng xử lý khóa này
      if (now - existingTime < this.ttlMs) {
        return false;
      }
    }

    // Sự kiện mới thực sự -> đánh dấu và cho phép phát âm thanh
    this.seenKeys.set(key, now);
    this.pruneIfNeeded();
    return true;
  }

  /** Kiểm tra khóa đã tồn tại hay chưa */
  has(key: string): boolean {
    if (!key) return false;
    const existingTime = this.seenKeys.get(key);
    if (existingTime === undefined) return false;
    return Date.now() - existingTime < this.ttlMs;
  }

  /** Dọn dẹp các khóa quá hạn hoặc vượt quá giới hạn */
  private pruneIfNeeded(): void {
    const now = Date.now();
    if (this.seenKeys.size > this.maxKeys) {
      for (const [key, timestamp] of this.seenKeys.entries()) {
        if (now - timestamp >= this.ttlMs) {
          this.seenKeys.delete(key);
        }
      }

      // Nếu vẫn vượt quá maxKeys sau khi lọc TTL, xóa bớt các khóa cũ nhất
      if (this.seenKeys.size > this.maxKeys) {
        const sortedEntries = Array.from(this.seenKeys.entries()).sort(
          (a, b) => a[1] - b[1]
        );
        const toRemove = sortedEntries.slice(0, sortedEntries.length - this.maxKeys);
        for (const [k] of toRemove) {
          this.seenKeys.delete(k);
        }
      }
    }
  }

  /** Xóa toàn bộ bộ nhớ cache (dành cho kiểm thử hoặc reset phiên) */
  clear(): void {
    this.seenKeys.clear();
  }
}

/** Singleton instance dùng chung toàn ứng dụng */
export const soundDeduplicator = new SoundDeduplicator();
