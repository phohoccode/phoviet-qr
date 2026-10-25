/** Unit browser doubles only: these assertions do not establish audible playback. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BrowserSpeech, isApprovedSpeechText, isVietnameseSpeechVoice } from '@/features/voice/speech';
import { acquireVoiceLeadership } from '@/features/voice/leader';

const TEST_TEXT = 'Hệ thống âm thanh Phở Việt đã sẵn sàng.';
class Utterance {
  voice: SpeechSynthesisVoice | null = null;
  lang = ''; rate = 1; pitch = 1;
  onstart: (() => void) | null = null;
  onend: (() => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  constructor(readonly text: string) {}
}
let voices: SpeechSynthesisVoice[], synth: EventTarget & { getVoices: () => SpeechSynthesisVoice[]; speak: ReturnType<typeof vi.fn>; cancel: ReturnType<typeof vi.fn>; speaking: boolean; pending: boolean };
let win: EventTarget, doc: EventTarget & { visibilityState: string };
const voice = (lang: string, name = 'Voice') => ({ lang, name } as SpeechSynthesisVoice);
beforeEach(() => {
  vi.useFakeTimers();
  voices = [voice('vi-VN')];
  synth = Object.assign(new EventTarget(), { getVoices: () => voices, speak: vi.fn(), cancel: vi.fn(), speaking: false, pending: false });
  win = Object.assign(new EventTarget(), { speechSynthesis: synth, SpeechSynthesisUtterance: Utterance });
  doc = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  vi.stubGlobal('window', win); vi.stubGlobal('document', doc);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('speech adapter unit boundary (not audible E2E)', () => {
  it('is SSR safe and refuses unsupported playback', async () => {
    vi.stubGlobal('window', undefined);
    const speech = new BrowserSpeech();
    expect(speech.supported).toBe(false); expect(await speech.loadVoice()).toBe(false);
    await expect(speech.speak(TEST_TEXT)).rejects.toThrow('VOICE_UNSUPPORTED');
  });
  it('accepts only actual vi/vi-VN language codes, regardless of voice names', async () => {
    expect(isVietnameseSpeechVoice(voice('en-US', 'Vietnamese HoaiMy'))).toBe(false);
    expect(isVietnameseSpeechVoice(voice('vi-VN'))).toBe(true);
    expect(isVietnameseSpeechVoice(voice('vi'))).toBe(true);
    expect(isVietnameseSpeechVoice(voice('vi-other'))).toBe(false);
    voices = [voice('en-US', 'Vietnamese HoaiMy')];
    const speech = new BrowserSpeech(); const loading = speech.loadVoice();
    await vi.advanceTimersByTimeAsync(1200); expect(await loading).toBe(false);
    await expect(speech.speak(TEST_TEXT)).rejects.toThrow('VOICE_NO_VIETNAMESE');
    expect(vi.getTimerCount()).toBe(0);
  });
  it('handles late voiceschanged and abort without listener/timer leaks', async () => {
    voices = []; const speech = new BrowserSpeech();
    const loading = speech.loadVoice(); voices = [voice('vi')]; synth.dispatchEvent(new Event('voiceschanged'));
    expect(await loading).toBe(true); expect(vi.getTimerCount()).toBe(0);
    voices = []; const controller = new AbortController();
    const aborted = expect(speech.loadVoice(controller.signal)).rejects.toThrow('VOICE_CANCELLED');
    controller.abort(); await aborted; expect(vi.getTimerCount()).toBe(0);
  });
  it('resolves only after onstart then onend and never overlaps adapters', async () => {
    const speech = new BrowserSpeech(), other = new BrowserSpeech();
    await speech.loadVoice(); await other.loadVoice();
    let completed = false; const done = speech.speak(TEST_TEXT).then(() => { completed = true; });
    const utterance = synth.speak.mock.calls[0][0] as Utterance;
    expect(utterance.lang).toBe('vi-VN');
    await expect(other.speak(TEST_TEXT)).rejects.toThrow('VOICE_BUSY');
    other.cancel(); expect(synth.cancel).not.toHaveBeenCalled();
    utterance.onstart?.(); await Promise.resolve(); expect(completed).toBe(false);
    utterance.onend?.(); await done; expect(completed).toBe(true); expect(vi.getTimerCount()).toBe(0);
  });
  it('reports autoplay errors as fixed codes without exposing raw errors', async () => {
    const speech = new BrowserSpeech(); await speech.loadVoice();
    const error = expect(speech.speak(TEST_TEXT)).rejects.toThrow('VOICE_BLOCKED');
    (synth.speak.mock.calls[0][0] as Utterance).onerror?.({ error: 'not-allowed' }); await error;
    const raw = expect(speech.speak(TEST_TEXT)).rejects.toThrow('VOICE_FAILED');
    (synth.speak.mock.calls[1][0] as Utterance).onerror?.({ error: 'secret raw failure' }); await raw;
  });
  it('times out missing start and stuck playback with bounded timers', async () => {
    const speech = new BrowserSpeech(); await speech.loadVoice();
    const timeout = expect(speech.speak(TEST_TEXT)).rejects.toThrow('VOICE_TIMEOUT');
    await vi.advanceTimersByTimeAsync(5000); await timeout; expect(synth.cancel).toHaveBeenCalledTimes(1);
    const stuck = expect(speech.speak(TEST_TEXT)).rejects.toThrow('VOICE_TIMEOUT');
    (synth.speak.mock.calls[1][0] as Utterance).onstart?.();
    await vi.advanceTimersByTimeAsync(20000); await stuck; expect(vi.getTimerCount()).toBe(0);
  });
  it('cancels owned playback and ignores late callbacks', async () => {
    const speech = new BrowserSpeech(); await speech.loadVoice();
    const error = expect(speech.speak(TEST_TEXT)).rejects.toThrow('VOICE_CANCELLED');
    const utterance = synth.speak.mock.calls[0][0] as Utterance;
    speech.cancel(); await error; speech.cancel();
    expect(synth.cancel).toHaveBeenCalledTimes(1); expect(utterance.onend).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });
  it('rejects hidden playback and non-template or credential-like text', async () => {
    for (const text of ['PIN 123456', 'raw server error', 'Có đơn mới tại bàn 123456, số phiếu 2.', 'Đơn số 123456 đã thanh toán thành công.']) expect(isApprovedSpeechText(text)).toBe(false);
    expect(isApprovedSpeechText('Có đơn mới tại bàn Bàn 2, số phiếu 42.')).toBe(true);
    const speech = new BrowserSpeech(); await speech.loadVoice(); doc.visibilityState = 'hidden';
    await expect(speech.speak(TEST_TEXT)).rejects.toThrow('VOICE_BLOCKED');
    await expect(speech.speak('arbitrary custom text')).rejects.toThrow('VOICE_UNSAFE_TEXT');
    expect(synth.speak).not.toHaveBeenCalled();
  });
});

describe('Web Locks leadership unit boundary (not multiple real tabs)', () => {
  it('fails silent when Web Locks are unavailable', async () => {
    vi.stubGlobal('navigator', {}); expect(await acquireVoiceLeadership('owner:A')).toBeNull();
  });
  it('uses one origin-wide lock for different scopes and releases idempotently', async () => {
    let held = false;
    const request = vi.fn(async (_name, _options, callback) => {
      if (held) return callback(null);
      held = true; try { await callback({ name: 'audio' }); } finally { held = false; }
    });
    vi.stubGlobal('navigator', { locks: { request } });
    const release = await acquireVoiceLeadership('owner:store:A'); expect(release).toBeTypeOf('function');
    expect(await acquireVoiceLeadership('guest:order:B')).toBeNull();
    expect(request.mock.calls[0][0]).toBe(request.mock.calls[1][0]);
    release?.(); release?.(); await Promise.resolve(); await Promise.resolve();
    const next = await acquireVoiceLeadership('owner:store:C'); expect(next).toBeTypeOf('function'); next?.();
    expect(vi.getTimerCount()).toBe(0);
  });
  it('releases hidden/pagehide owners and notifies once', async () => {
    const request = vi.fn(async (_name, _options, callback) => callback({}));
    vi.stubGlobal('navigator', { locks: { request } });
    const lost = vi.fn(); const release = await acquireVoiceLeadership('owner:A', lost);
    doc.visibilityState = 'hidden'; doc.dispatchEvent(new Event('visibilitychange')); win.dispatchEvent(new Event('pagehide'));
    release?.(); expect(lost).toHaveBeenCalledTimes(1);
  });
  it('fails silent for denied or stuck lock APIs without unbounded retries', async () => {
    vi.stubGlobal('navigator', { locks: { request: vi.fn(async () => { throw new Error('denied'); }) } });
    expect(await acquireVoiceLeadership('owner:A')).toBeNull();
    vi.stubGlobal('navigator', { locks: { request: vi.fn(() => new Promise(() => {})) } });
    const pending = acquireVoiceLeadership('owner:A'); await vi.advanceTimersByTimeAsync(1500);
    expect(await pending).toBeNull(); expect(vi.getTimerCount()).toBe(0);
  });
});
