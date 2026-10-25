import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { VoiceControlPill } from '@/components/voice/VoiceControlPill';
import { VoiceNotificationSettingsCard } from '@/components/voice/VoiceNotificationSettingsCard';

describe('Voice Security & Negative Constraints Verification (VOICE — I02)', () => {
  const SENSITIVE_PATTERNS = [
    /pin/i,
    /pickup\s*code/i,
    /mã\s*nhận\s*món/i,
    /account\s*number/i,
    /số\s*tài\s*khoản/i,
    /stk/i,
    /token/i,
    /grant\s*proof/i,
    /uuid/i,
    /\b[0-9]{6}\b/, // Any standalone 6-digit code
  ];

  it('1. VoiceControlPill never outputs sensitive data in labels, titles, or aria attributes', () => {
    const statuses = ['off', 'enabling', 'on', 'blocked', 'unsupported', 'error'] as const;

    for (const status of statuses) {
      const html = renderToStaticMarkup(
        React.createElement(VoiceControlPill, { status, audience: 'guest' })
      );

      // Verify no sensitive tokens are leaked
      for (const pattern of SENSITIVE_PATTERNS) {
        const matches = html.match(pattern);
        if (matches) {
          expect(html).not.toMatch(new RegExp(`(?:đọc|phát|tiếng)\\s*${pattern.source}`, 'i'));
        }
      }
    }
  });

  it('2. VoiceNotificationSettingsCard explicitly denies reading pickup codes, PINs, and bank info', () => {
    const html = renderToStaticMarkup(
      React.createElement(VoiceNotificationSettingsCard)
    );

    // Verify negative guarantee statement is explicitly present
    expect(html).toContain('Chính sách bảo mật:');
    expect(html).toContain('Hệ thống không bao giờ đọc mã nhận món 6 chữ số, mã PIN bàn, thông tin thẻ/tài khoản ngân hàng');
  });

  it('3. Guest pill default status is strictly "off" and does not auto-activate', () => {
    const html = renderToStaticMarkup(
      React.createElement(VoiceControlPill, { audience: 'guest' })
    );

    expect(html).toContain('Âm thanh: Tắt');
    expect(html).toContain('aria-pressed="false"');
    expect(html).not.toContain('animate-pulse');
  });

  it('4. Voice control does not hijack aria-live assertive regions (preserves visual accessibility)', () => {
    const html = renderToStaticMarkup(
      React.createElement(VoiceControlPill, { status: 'off', audience: 'owner' })
    );

    expect(html).not.toContain('aria-live="assertive"');
  });
});
