import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

// Host to drive useEffect in node environment
const hookHost = vi.hoisted(() => ({
  effects: [] as (() => void)[],
  cleanups: [] as (() => void)[],
}));

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>();
  return {
    ...actual,
    useEffect: (effect: () => void | (() => void)) => {
      hookHost.effects.push(() => {
        const cleanup = effect();
        if (typeof cleanup === 'function') {
          hookHost.cleanups.push(cleanup);
        }
      });
    },
  };
});

import { useScrollLock, getActiveScrollLocksCount, resetScrollLocks } from '../../src/hooks/use-scroll-lock';

describe('useScrollLock hook', () => {
  let originalDocument: typeof globalThis.document;
  let originalWindow: typeof globalThis.window;

  let mockHtml: { style: { overflow: string }; clientWidth: number };
  let mockBody: { style: { overflow: string; paddingRight: string } };

  beforeEach(() => {
    resetScrollLocks();
    hookHost.effects = [];
    hookHost.cleanups = [];

    mockHtml = { style: { overflow: '' }, clientWidth: 1008 };
    mockBody = { style: { overflow: '', paddingRight: '' } };

    originalDocument = globalThis.document;
    originalWindow = globalThis.window;

    globalThis.document = {
      documentElement: mockHtml,
      body: mockBody,
    } as unknown as Document;

    globalThis.window = {
      innerWidth: 1024,
    } as unknown as Window & typeof globalThis;
  });

  afterEach(() => {
    resetScrollLocks();
    globalThis.document = originalDocument;
    globalThis.window = originalWindow;
    vi.restoreAllMocks();
  });

  function useMountScrollLock(lock: boolean) {
    useScrollLock(lock);
    const effectIndex = hookHost.effects.length - 1;
    const cleanupBefore = hookHost.cleanups.length;
    hookHost.effects[effectIndex]();
    const cleanup = hookHost.cleanups[cleanupBefore];

    return () => {
      if (cleanup) cleanup();
    };
  }

  it('hides scroll on documentElement and body when lock is true', () => {
    expect(getActiveScrollLocksCount()).toBe(0);

    const unmount = useMountScrollLock(true);

    expect(getActiveScrollLocksCount()).toBe(1);
    expect(mockHtml.style.overflow).toBe('hidden');
    expect(mockBody.style.overflow).toBe('hidden');
    // Scrollbar width: 1024 - 1008 = 16px
    expect(mockBody.style.paddingRight).toBe('16px');

    // When drawer closes / unmounts
    unmount();

    expect(getActiveScrollLocksCount()).toBe(0);
    expect(mockHtml.style.overflow).toBe('');
    expect(mockBody.style.overflow).toBe('');
    expect(mockBody.style.paddingRight).toBe('');
  });

  it('does not alter styles when lock is false', () => {
    mockHtml.style.overflow = 'auto';
    mockBody.style.overflow = 'auto';

    const unmount = useMountScrollLock(false);

    expect(getActiveScrollLocksCount()).toBe(0);
    expect(mockHtml.style.overflow).toBe('auto');
    expect(mockBody.style.overflow).toBe('auto');

    unmount();
    expect(mockHtml.style.overflow).toBe('auto');
  });

  it('handles nested drawers gracefully with reference counting', () => {
    // Drawer 1 opens (e.g. CartSheet)
    const unmountDrawer1 = useMountScrollLock(true);
    expect(getActiveScrollLocksCount()).toBe(1);
    expect(mockHtml.style.overflow).toBe('hidden');
    expect(mockBody.style.overflow).toBe('hidden');

    // Drawer 2 opens while Drawer 1 is still open (e.g. EditCartItemDialog)
    const unmountDrawer2 = useMountScrollLock(true);
    expect(getActiveScrollLocksCount()).toBe(2);
    expect(mockHtml.style.overflow).toBe('hidden');
    expect(mockBody.style.overflow).toBe('hidden');

    // Drawer 2 closes first
    unmountDrawer2();
    expect(getActiveScrollLocksCount()).toBe(1);
    // Should STILL be hidden because Drawer 1 is open
    expect(mockHtml.style.overflow).toBe('hidden');
    expect(mockBody.style.overflow).toBe('hidden');

    // Drawer 1 closes
    unmountDrawer1();
    expect(getActiveScrollLocksCount()).toBe(0);
    // Should now be restored
    expect(mockHtml.style.overflow).toBe('');
    expect(mockBody.style.overflow).toBe('');
  });

  it('is safe in SSR environment when window or document is undefined', () => {
    // @ts-expect-error test SSR
    delete globalThis.window;
    // @ts-expect-error test SSR
    delete globalThis.document;

    expect(() => {
      useMountScrollLock(true);
    }).not.toThrow();

    expect(getActiveScrollLocksCount()).toBe(0);
  });
});
