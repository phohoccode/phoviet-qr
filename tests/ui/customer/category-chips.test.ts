import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CategoryChips } from '../../../src/components/customer/CategoryChips';
import type { MenuCategory } from '../../../docs/contracts/types';

describe('CategoryChips — Tùy chọn "Tất cả" và danh mục thực đơn khách hàng', () => {
  const sampleCategories: MenuCategory[] = [
    { id: 'cat-coffee', name: 'Cà phê', sortOrder: 1 },
    { id: 'cat-tea', name: 'Trà và bánh', sortOrder: 2 },
  ];

  it('renders "Tất cả" chip at the beginning of category list', () => {
    const html = renderToStaticMarkup(
      React.createElement(CategoryChips, {
        categories: sampleCategories,
        activeCategoryId: 'cat-all',
        onSelectCategory: () => {},
      })
    );

    expect(html).toContain('Tất cả');
    expect(html).toContain('Cà phê');
    expect(html).toContain('Trà và bánh');
  });

  it('marks "Tất cả" chip active when activeCategoryId is "cat-all"', () => {
    const html = renderToStaticMarkup(
      React.createElement(CategoryChips, {
        categories: sampleCategories,
        activeCategoryId: 'cat-all',
        onSelectCategory: () => {},
      })
    );

    // Active pill has emerald background `#35977D`
    expect(html).toMatch(/bg-\[#35977D\][^>]*>Tất cả<\/button>/);
    // Inactive pills have neutral styling
    expect(html).toMatch(/bg-\[#F7F8F7\][^>]*>Cà phê<\/button>/);
    expect(html).toMatch(/bg-\[#F7F8F7\][^>]*>Trà và bánh<\/button>/);
  });

  it('marks specific category chip active when its id is selected', () => {
    const html = renderToStaticMarkup(
      React.createElement(CategoryChips, {
        categories: sampleCategories,
        activeCategoryId: 'cat-coffee',
        onSelectCategory: () => {},
      })
    );

    // Inactive "Tất cả"
    expect(html).toMatch(/bg-\[#F7F8F7\][^>]*>Tất cả<\/button>/);
    // Active "Cà phê"
    expect(html).toMatch(/bg-\[#35977D\][^>]*>Cà phê<\/button>/);
    // Inactive "Trà và bánh"
    expect(html).toMatch(/bg-\[#F7F8F7\][^>]*>Trà và bánh<\/button>/);
  });

  it('filters out any duplicate "cat-all" if present in categories array', () => {
    const categoriesWithAll: MenuCategory[] = [
      { id: 'cat-all', name: 'Tất cả (duplicate)', sortOrder: 0 },
      ...sampleCategories,
    ];

    const html = renderToStaticMarkup(
      React.createElement(CategoryChips, {
        categories: categoriesWithAll,
        activeCategoryId: 'cat-all',
        onSelectCategory: () => {},
      })
    );

    // Only one "Tất cả" rendered
    const matches = html.match(/Tất cả/g);
    expect(matches).toHaveLength(1);
  });

  it('hides "Tất cả" when showAllOption is false', () => {
    const html = renderToStaticMarkup(
      React.createElement(CategoryChips, {
        categories: sampleCategories,
        activeCategoryId: 'cat-coffee',
        onSelectCategory: () => {},
        showAllOption: false,
      })
    );

    expect(html).not.toContain('Tất cả');
    expect(html).toContain('Cà phê');
    expect(html).toContain('Trà và bánh');
  });

  it('returns null when categories is empty', () => {
    const html = renderToStaticMarkup(
      React.createElement(CategoryChips, {
        categories: [],
        activeCategoryId: 'cat-all',
        onSelectCategory: () => {},
      })
    );

    expect(html).toBe('');
  });
});
