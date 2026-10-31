import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const mocks = vi.hoisted(() => ({ owner: vi.fn(), redirect: vi.fn(), rethrow: vi.fn() }));
vi.mock('@/server/auth/require-owner', () => ({ getCurrentOwner: mocks.owner }));
vi.mock('next/navigation', () => ({ redirect: mocks.redirect, unstable_rethrow: mocks.rethrow }));
vi.mock('@/components/owner/auth/OwnerLoginSection', () => ({
  OwnerLoginSection: ({ systemMessage }: { systemMessage: string | null }) =>
    React.createElement('form', null, systemMessage ?? 'login-form'),
}));

import OwnerLoginPage from '@/app/(owner)/login/page';
import { OwnerAccessError } from '@/server/auth/verify-owner';

const page = (reason?: string) => OwnerLoginPage({ searchParams: Promise.resolve({ reason }) });

beforeEach(() => {
  vi.stubGlobal('React', React);
  mocks.owner.mockReset().mockResolvedValue(null);
  mocks.rethrow.mockReset();
  mocks.redirect.mockReset().mockImplementation((path: string) => { throw new Error(`NEXT_REDIRECT:${path}`); });
});
afterEach(() => vi.unstubAllGlobals());

describe('login page session recovery', () => {
  it.each([undefined, 'access_denied', 'service_unavailable'])(
    'redirects a verified owner even with reason=%s, without swallowing the redirect', async (reason) => {
      mocks.owner.mockResolvedValue({ authUserId: 'owner', storeId: 'store' });
      await expect(page(reason)).rejects.toThrow('NEXT_REDIRECT:/dashboard');
      expect(mocks.redirect).toHaveBeenCalledExactlyOnceWith('/dashboard');
    },
  );

  it('persists refreshed credentials through the writable refresh route', async () => {
    mocks.owner.mockRejectedValue(new OwnerAccessError('refresh_required'));
    await expect(page()).rejects.toThrow('NEXT_REDIRECT:/api/owner/auth/refresh');
    expect(mocks.redirect).toHaveBeenCalledExactlyOnceWith('/api/owner/auth/refresh');
  });

  it('keeps the form for guests or invalid/expired sessions', async () => {
    expect(renderToStaticMarkup(await page())).toContain('login-form');
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it('keeps access-denied feedback without redirecting a non-owner', async () => {
    mocks.owner.mockRejectedValue(new OwnerAccessError('forbidden'));
    expect(renderToStaticMarkup(await page())).toContain('không có quyền quản lý');
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it('reports an auth outage safely without a redirect loop', async () => {
    mocks.owner.mockRejectedValue(new OwnerAccessError('unavailable'));
    expect(renderToStaticMarkup(await page())).toContain('Dịch vụ xác thực tạm thời không khả dụng');
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it('preserves Next render control flow', async () => {
    const interrupt = new Error('Next render control flow');
    mocks.owner.mockRejectedValue(interrupt);
    mocks.rethrow.mockImplementation((error) => { throw error; });
    await expect(page()).rejects.toBe(interrupt);
    expect(mocks.redirect).not.toHaveBeenCalled();
  });
});
