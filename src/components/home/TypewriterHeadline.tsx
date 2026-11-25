'use client';

import React, { useState, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';

type TypewriterPhase = 'typing' | 'deleting';

interface TypewriterState {
  phase: TypewriterPhase;
  charIndex: number;
}

const LINE_1_TEXT = 'Quét QR.';
const LINE_2_TEXT = 'Gọi món dễ dàng.';

const TYPING_CHAR_SPEED = 70;
const TYPING_SPACE_SPEED = 80;
const PAUSE_BETWEEN_LINES = 500;
const HOLDING_DURATION = 2000;
const DELETING_CHAR_SPEED = 60;
const PAUSE_AFTER_DELETED = 700;

function subscribeReducedMotion(callback: () => void) {
  if (typeof window === 'undefined') return () => {};
  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  media.addEventListener('change', callback);
  return () => media.removeEventListener('change', callback);
}

function getReducedMotionSnapshot(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const emptySubscribe = () => () => {};

/**
 * Tách chuỗi Unicode tiếng Việt thành các grapheme clusters chuẩn xác bằng Intl.Segmenter.
 * Bảo đảm giữ trọn vẹn các ký tự tổ hợp có dấu thanh (như 'ễ', 'ậ', 'ọ', 'à').
 */
function getGraphemes(text: string): string[] {
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const segmenter = new Intl.Segmenter('vi', { granularity: 'grapheme' });
    return Array.from(segmenter.segment(text), (s) => s.segment);
  }
  return Array.from(text);
}

export const TypewriterHeadline: React.FC = () => {
  const line1Graphemes = useMemo(() => getGraphemes(LINE_1_TEXT), []);
  const line2Graphemes = useMemo(() => getGraphemes(LINE_2_TEXT), []);
  const line1Count = line1Graphemes.length; // 8
  const totalCount = line1Count + line2Graphemes.length; // 29

  const headingRef = useRef<HTMLHeadingElement>(null);
  const [isInViewport, setIsInViewport] = useState(true);

  // Quản lý trạng thái bằng 1 object duy nhất để tránh cascading re-renders
  const [status, setStatus] = useState<TypewriterState>({
    phase: 'typing',
    charIndex: 0,
  });

  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const isReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    () => false
  );

  useEffect(() => {
    const node = headingRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        setIsInViewport(entries[0]?.isIntersecting ?? true);
      },
      { threshold: 0.05 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (isReducedMotion || !isClient || !isInViewport) return;

    const { phase, charIndex } = status;
    let next: TypewriterState;
    let delay: number;
    if (phase === 'typing' && charIndex < totalCount) {
      const nextGrapheme = charIndex < line1Count
        ? line1Graphemes[charIndex]
        : line2Graphemes[charIndex - line1Count];
      delay = charIndex === line1Count
        ? PAUSE_BETWEEN_LINES
        : nextGrapheme === ' ' ? TYPING_SPACE_SPEED : TYPING_CHAR_SPEED;
      next = { phase: 'typing', charIndex: charIndex + 1 };
    } else if (charIndex > 0) {
      delay = charIndex === totalCount
        ? HOLDING_DURATION
        : DELETING_CHAR_SPEED + (charIndex === line1Count ? 80 : 0);
      next = { phase: 'deleting', charIndex: charIndex - 1 };
    } else {
      delay = PAUSE_AFTER_DELETED;
      next = { phase: 'typing', charIndex: 1 };
    }

    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      clearTimeout(timer);
      if (!document.hidden) timer = setTimeout(() => setStatus(next), delay);
    };
    document.addEventListener('visibilitychange', schedule);
    schedule();
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', schedule);
    };
  }, [status, line1Count, line1Graphemes, line2Graphemes, totalCount, isReducedMotion, isClient, isInViewport]);

  // Text hiển thị
  const displayedLine1 = useMemo(() => {
    if (isReducedMotion || !isClient) return LINE_1_TEXT;
    const count = Math.min(status.charIndex, line1Count);
    return line1Graphemes.slice(0, count).join('');
  }, [status.charIndex, line1Count, line1Graphemes, isReducedMotion, isClient]);

  const displayedLine2 = useMemo(() => {
    if (isReducedMotion || !isClient) return LINE_2_TEXT;
    if (status.charIndex <= line1Count) return '';
    const count = status.charIndex - line1Count;
    return line2Graphemes.slice(0, count).join('');
  }, [status.charIndex, line1Count, line2Graphemes, isReducedMotion, isClient]);

  const isCursorOnLine1 = status.charIndex <= line1Count;

  return (
    <h1 ref={headingRef} className="relative text-3xl sm:text-4xl lg:text-5xl xl:text-6xl font-black tracking-tight leading-[1.12]">
      {/* 1. Semantic thuần cho Screen Readers (đọc 1 lần đầy đủ) */}
      <span className="sr-only">
        {LINE_1_TEXT} {LINE_2_TEXT}
      </span>

      {/* 2. Ghost/Placeholder Layer: Khóa cố định 100% kích thước H1 để zero layout shift */}
      <span
        className="invisible select-none pointer-events-none block"
        aria-hidden="true"
      >
        {LINE_1_TEXT} <br />
        <span className="text-[#136653]">{LINE_2_TEXT}</span>
      </span>

      {/* 3. Visible Animated Typewriter Overlay */}
      <span
        className="absolute inset-0 block text-[#0F2D24]"
        aria-hidden="true"
      >
        {/* Dòng 1: Quét QR. */}
        <span>{displayedLine1}</span>
        {isCursorOnLine1 && !isReducedMotion && isClient && (
          <span
            className="inline-block ml-0.5 text-[#1D725E] font-normal"
            style={{
              animation: 'cursorBlink 800ms steps(2, start) infinite',
            }}
          >
            |
          </span>
        )}
        <br />

        {/* Dòng 2: Gọi món thật dễ dàng. */}
        <span className="text-[#136653]">
          {displayedLine2}
          {!isCursorOnLine1 && !isReducedMotion && isClient && (
            <span
              className="inline-block ml-0.5 text-[#1D725E] font-normal"
              style={{
                animation: 'cursorBlink 800ms steps(2, start) infinite',
              }}
            >
              |
            </span>
          )}
        </span>
      </span>
    </h1>
  );
};
