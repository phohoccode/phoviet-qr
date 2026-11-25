import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    back: vi.fn(),
    push: vi.fn(),
  }),
}));

vi.mock('next/link', () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: React.ReactNode;
    [key: string]: unknown;
  }) => React.createElement('a', { href, ...rest }, children),
}));

vi.mock('next/image', () => ({
  default: ({
    src,
    alt,
    priority: _priority,
    ...rest
  }: {
    src: string;
    alt: string;
    priority?: boolean;
    [key: string]: unknown;
  }) => {
    void _priority;
    return React.createElement('img', { src, alt, ...rest });
  },
}));

import NotFound, { metadata } from '@/app/not-found';

describe('Global Not Found Page (404 fallback)', () => {
  it('configures non-indexed Vietnamese metadata', () => {
    expect(metadata.title).toBe('Không tìm thấy trang | Phở Việt');
    expect(metadata.robots).toEqual({ index: false, follow: true });
  });

  it('renders clear Vietnamese 404 message, home CTA, back button, and QR guidance', () => {
    const html = renderToStaticMarkup(React.createElement(NotFound));

    expect(html).toContain('Phở Việt');
    expect(html).toContain('404 · Không tìm thấy trang');
    expect(html).toContain('Trang bạn tìm không tồn tại');
    expect(html).toContain('href="/"');
    expect(html).toContain('Về trang chủ');
    expect(html).toContain('Quay lại');
    expect(html).toContain('quét lại mã QR');
  });
});
