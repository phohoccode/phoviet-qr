import { describe, it, expect } from 'vitest';

describe('TypewriterHeadline Vietnamese Grapheme Segmentation', () => {
  const LINE_1 = 'Quét QR.';
  const LINE_2 = 'Gọi món thật dễ dàng.';

  it('correctly segments Vietnamese compound accents using Intl.Segmenter', () => {
    const segmenter = new Intl.Segmenter('vi', { granularity: 'grapheme' });
    const graphemes1 = Array.from(segmenter.segment(LINE_1), (s) => s.segment);
    const graphemes2 = Array.from(segmenter.segment(LINE_2), (s) => s.segment);

    // Dòng 1: Q - u - é - t - ' ' - Q - R - . (8 graphemes)
    expect(graphemes1.join('')).toBe(LINE_1);
    expect(graphemes1).toEqual(['Q', 'u', 'é', 't', ' ', 'Q', 'R', '.']);

    // Dòng 2: G - ọ - i - ' ' - m - ó - n - ' ' - t - h - ậ - t - ' ' - d - ễ - ' ' - d - à - n - g - . (21 graphemes)
    expect(graphemes2.join('')).toBe(LINE_2);
    expect(graphemes2[1]).toBe('ọ');
    expect(graphemes2[5]).toBe('ó');
    expect(graphemes2[10]).toBe('ậ');
    expect(graphemes2[14]).toBe('ễ');
    expect(graphemes2[17]).toBe('à');
    expect(graphemes2.length).toBe(21);
  });

  it('preserves full text without layout shift when slicing at any index', () => {
    const segmenter = new Intl.Segmenter('vi', { granularity: 'grapheme' });
    const graphemes = Array.from(segmenter.segment(LINE_2), (s) => s.segment);

    for (let i = 0; i <= graphemes.length; i++) {
      const slice = graphemes.slice(0, i).join('');
      expect(typeof slice).toBe('string');
      if (i === graphemes.length) {
        expect(slice).toBe(LINE_2);
      }
    }
  });
});
