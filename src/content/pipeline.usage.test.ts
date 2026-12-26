import { describe, it, expect, vi, beforeEach } from 'vitest';

// What the opt-in statistics count for a line left alone. Until 2026-12-03 every line about
// to be translated counted as skipped too (the empty reason that clears a recycled row), so
// the daily report said 83 to 87 percent of chat was skipped.
const { sendMock, countMock } = vi.hoisted(() => ({ sendMock: vi.fn(), countMock: vi.fn() }));
vi.mock('~/shared/messages', () => ({ send: sendMock }));
vi.mock('./usage', () => ({ countUsage: countMock }));
vi.mock('./injector', () => ({
  inject: vi.fn(),
  incrementFloatingCount: vi.fn(),
  armHoverTranslate: vi.fn(),
  markSkipped: vi.fn(),
  removeAllArtifacts: vi.fn(),
  showError: vi.fn(),
  showLoading: vi.fn(),
  showThrottleIndicator: vi.fn(),
  showLangBlocked: vi.fn(),
  showToast: vi.fn(),
  updateActiveProvider: vi.fn(),
}));
vi.mock('./memcache', () => ({ memCache: { get: () => undefined, set: vi.fn() } }));

import { TranslationPipeline } from './pipeline';
import { incrementFloatingCount } from './injector';
import { defaultSettings, type Settings } from '~/shared/settings';

const domMsg = (text: string) => {
  const rowElement = document.createElement('div');
  const injectionTarget = document.createElement('span');
  // Kick's and Twitch's text markers both: the same test file runs in both extensions.
  injectionTarget.className = 'font-normal';
  injectionTarget.setAttribute('data-a-target', 'chat-message-text');
  injectionTarget.textContent = text;
  rowElement.appendChild(injectionTarget);
  document.body.replaceChildren(rowElement);
  return { rowElement, injectionTarget, id: 'd1', text, channel: 'chan', username: 'user', isBot: false };
};
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const cloud = (translatedText: string) => ({
  type: 'translate.result',
  payload: { ok: true, result: { translatedText, detectedLang: 'ja', provider: 'google', cached: false } },
});

async function counted(text: string, settings: Partial<Settings>, answer = 'traduit'): Promise<unknown[]> {
  sendMock.mockImplementation(async (m: { type: string }) => (m.type === 'translate' ? cloud(answer) : undefined));
  const p = new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'fr', pauseWhenHidden: false, localEnabled: false, ...settings });
  await p.onDomMessage(domMsg(text));
  // Sends are mocked, so the ticks are fixed; Twitch's answer lands one later than Kick's.
  for (let i = 0; i < 4; i++) await flush();
  return countMock.mock.calls.map((c) => c[0]);
}

beforeEach(() => {
  sendMock.mockReset();
  countMock.mockClear();
});

describe('skip counters', () => {
  it('a translated line is not a skipped one', async () => {
    expect(await counted('これはテストメッセージです', {})).toEqual([]);
  });

  it('a paused tab counts nothing: no line of it was left alone by a rule', async () => {
    expect(await counted('これはテストメッセージです', { enabled: false })).toEqual([]);
  });

  it('a line under the minimum length is filtered', async () => {
    expect(await counted('ok', { minTextLength: 5 })).toEqual(['skipped', 'skip_filter']);
  });

  it('a command for a chat bot is filtered, not sent to the engine', async () => {
    expect(await counted('!gamble all', {})).toEqual(['skipped', 'skip_filter']);
  });

  it('English a reader asked to skip is already readable', async () => {
    expect(await counted('this is a simple test message for everyone here', { targetLang: 'en', ignoreEnglish: true })).toEqual([
      'skipped',
      'skip_lang',
    ]);
  });

  it('an engine answer equal to the line is a wasted call', async () => {
    expect(await counted('これはテストメッセージです', {}, 'これはテストメッセージです')).toEqual(['skipped', 'skip_engine_same']);
  });
});

describe('the count on the bar', () => {
  it('takes a line left alone, then translated once a setting changed', async () => {
    sendMock.mockImplementation(async (m: { type: string }) => (m.type === 'translate' ? cloud('traduit') : undefined));
    vi.mocked(incrementFloatingCount).mockClear();
    const base = { ...defaultSettings(), enabled: true, targetLang: 'fr', pauseWhenHidden: false, localEnabled: false };
    const p = new TranslationPipeline({ ...base, minTextLength: 50 });
    const msg = domMsg('これはテストメッセージです');
    await p.onDomMessage(msg);
    for (let i = 0; i < 4; i++) await flush();
    expect(countMock.mock.calls.map((c) => c[0])).toEqual(['skipped', 'skip_filter']);
    expect(incrementFloatingCount).not.toHaveBeenCalled();
    p.updateSettings(base);
    await p.onDomMessage(msg);
    for (let i = 0; i < 4; i++) await flush();
    expect(incrementFloatingCount).toHaveBeenCalledTimes(1);
    await p.onDomMessage(msg);
    for (let i = 0; i < 4; i++) await flush();
    expect(incrementFloatingCount).toHaveBeenCalledTimes(1);
  });
});
