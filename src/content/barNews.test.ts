import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The bar read "Translating" on a first visit where nothing was ever translated: a chat already in the
// reader's language, or every translation service down. The pipeline now tells the bar which of the two it is.
const { sendMock } = vi.hoisted(() => ({ sendMock: vi.fn() }));
vi.mock('~/shared/messages', () => ({ send: sendMock }));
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
vi.mock('./localEngine', () => ({
  localEngine: { present: () => false, noteSeen: vi.fn(), isReady: () => false, translate: vi.fn() },
}));
vi.mock('./memcache', () => ({ memCache: { get: () => undefined, set: vi.fn() } }));

import { barNews, onBarNews, sayOnBar } from './barNews';
import { showToast } from './injector';
import { TranslationPipeline } from './pipeline';
import { defaultSettings, type Settings } from '~/shared/settings';

const OWN = ['bonsoir tout le monde comment allez vous', 'ce joueur est vraiment incroyable ce soir', 'je ne comprends pas ce qui se passe ici'];
const answer = { type: 'translate.result', payload: { ok: true, result: { translatedText: 'le jeu est amusant', detectedLang: 'de', provider: 'google', cached: false } } };
const refusal = (code: string) => ({ type: 'translate.result', payload: { ok: false, error: { code, message: code } } });
const settings = (over: Partial<Settings> = {}): Settings => ({ ...defaultSettings(), enabled: true, targetLang: 'fr', pauseWhenHidden: false, localEnabled: false, ...over });

let n = 0;
/** Shaped like a row of either site. */
function line(text: string, channel = 'chan') {
  const rowElement = document.createElement('div');
  rowElement.className = 'chat-line__message';
  const injectionTarget = rowElement.appendChild(document.createElement('span'));
  injectionTarget.className = 'font-normal';
  injectionTarget.setAttribute('data-a-target', 'chat-message-text');
  injectionTarget.textContent = text;
  document.body.appendChild(rowElement);
  n++;
  return { rowElement, injectionTarget, id: `n${n}`, text, channel, username: `user${n}`, isBot: false };
}
const foreign = (i: number) => line(`das spiel macht heute wirklich viel spass nummer ${'abcdefgh'[i]}`);

let p: TranslationPipeline;
const read = async (...lines: ReturnType<typeof line>[]) => {
  for (const l of lines) await p.onDomMessage(l);
  await vi.advanceTimersByTimeAsync(0);
};

beforeEach(() => {
  vi.useFakeTimers();
  sendMock.mockReset();
  sendMock.mockResolvedValue(answer);
  sayOnBar(undefined);
  p = new TranslationPipeline(settings());
  p.resetLangBlocked('chan');
});
afterEach(() => {
  p.dispose();
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('a chat already in the reader\'s language', () => {
  it('is said after three lines, not on the first', async () => {
    await read(line(OWN[0]!), line(OWN[1]!));
    expect(barNews()).toBeUndefined();
    await read(line(OWN[2]!));
    expect(barNews()).toBe('own');
    expect(sendMock).not.toHaveBeenCalled();
  });

  it('gives way to the first translation, and does not come back on that channel', async () => {
    await read(...OWN.map((t) => line(t)), foreign(0));
    expect(barNews()).toBeUndefined();
    await read(...OWN.map((t) => line(t)));
    expect(barNews()).toBeUndefined();
  });

  it('is forgotten on another channel, and when the reader changes language', async () => {
    await read(...OWN.map((t) => line(t)));
    p.resetLangBlocked('other');
    expect(barNews()).toBeUndefined();
    await read(...OWN.map((t) => line(t, 'other')));
    expect(barNews()).toBe('own');
    p.updateSettings(settings({ targetLang: 'es' }));
    expect(barNews()).toBeUndefined();
  });

  it('is said to an English reader too, whose lines are left by the English filter', async () => {
    p.updateSettings(settings({ targetLang: 'en' }));
    await read(line('good evening everyone how are you doing'), line('this player is really incredible tonight'), line('does anyone know when the next match starts'));
    expect(barNews()).toBe('own');
  });

  it('is not said of a chat mostly in another language, whose lines wait for the pointer', async () => {
    p.updateSettings(settings({ displayStyle: 'hover' }));
    await read(foreign(0), foreign(1), foreign(2), ...OWN.map((t) => line(t)));
    expect(barNews()).toBeUndefined();
  });

  it('is not said once the lines waiting for the pointer are sent again', async () => {
    p.updateSettings(settings({ displayStyle: 'hover' }));
    const german = [foreign(0), foreign(1), foreign(2)];
    await read(...german, ...OWN.map((t) => line(t)));
    await read(...german.map((l) => ({ ...line(l.text), username: l.username })));
    expect(barNews()).toBeUndefined();
  });

  it('is not taken away by a late answer for the last channel', async () => {
    let late!: (v: unknown) => void;
    sendMock.mockReturnValueOnce(new Promise((r) => (late = r)));
    await read(foreign(0));
    p.resetLangBlocked('other');
    await read(...OWN.map((t) => line(t, 'other')));
    late(answer);
    await vi.advanceTimersByTimeAsync(0);
    expect(barNews()).toBe('own');
  });

  it('counts a line read again once', async () => {
    const one = line(OWN[0]!);
    await read(one, one, one);
    expect(barNews()).toBeUndefined();
  });
});

describe('every translation service down', () => {
  it.each(['saturated', 'no_provider', 'network'])('is said until one answers (%s)', async (code) => {
    sendMock.mockResolvedValue(refusal(code));
    await read(foreign(0));
    expect(barNews()).toBe('down');
    sendMock.mockResolvedValue(answer);
    await read(foreign(1));
    expect(barNews()).toBeUndefined();
  });

  it('is not said when the channel only spent its own budget', async () => {
    sendMock.mockResolvedValue(refusal('channel_budget'));
    await read(foreign(0));
    expect(barNews()).toBeUndefined();
  });

  // The notice says "Retrying shortly", and on a quiet chat nothing did: it took another message.
  it('tries again on its own when no other line comes', async () => {
    sendMock.mockResolvedValueOnce(refusal('network')).mockResolvedValueOnce(refusal('saturated')).mockResolvedValue(answer);
    await read(foreign(0), foreign(1));
    expect(sendMock).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(45_000);
    expect(sendMock).toHaveBeenCalledTimes(4);
    expect(barNews()).toBeUndefined();
  });

  it('keeps one line asking, every 40 seconds, and says nothing more once it has left the screen', async () => {
    sendMock.mockResolvedValue(refusal('network'));
    const only = foreign(0);
    await read(only);
    await vi.advanceTimersByTimeAsync(200_500);
    expect(sendMock).toHaveBeenCalledTimes(6);
    expect(barNews()).toBe('down');
    only.rowElement.remove();
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(sendMock).toHaveBeenCalledTimes(6);
    expect(barNews()).toBeUndefined();
  });

  // Each failed try used to throw one of the waiting lines away.
  it('keeps every line for the day a service answers, however long the outage', async () => {
    sendMock.mockResolvedValue(refusal('network'));
    const lines = [foreign(0), foreign(1), foreign(2), foreign(3)];
    await read(...lines);
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    // One request every 40 seconds, however many lines wait.
    expect(sendMock.mock.calls.length).toBeLessThanOrEqual(4 + 15);
    sendMock.mockClear();
    sendMock.mockResolvedValue(answer);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(sendMock).toHaveBeenCalledTimes(4);
    expect(barNews()).toBeUndefined();
  });

  it('does not lose the retry while the tab is hidden', async () => {
    p.updateSettings(settings({ pauseWhenHidden: true }));
    sendMock.mockResolvedValueOnce(refusal('network')).mockResolvedValue(answer);
    await read(foreign(0));
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(sendMock).toHaveBeenCalledTimes(1);
    hidden.mockRestore();
    await vi.advanceTimersByTimeAsync(45_000);
    expect(barNews()).toBeUndefined();
    expect(sendMock).toHaveBeenCalledTimes(2);
  });

  it('goes on after a retry answered from a cache', async () => {
    const cached = { ...answer, payload: { ok: true, result: { ...answer.payload.result, cached: true } } };
    sendMock.mockResolvedValueOnce(refusal('network')).mockResolvedValueOnce(refusal('network')).mockResolvedValueOnce(cached).mockResolvedValue(answer);
    await read(foreign(0), foreign(1));
    await vi.advanceTimersByTimeAsync(41_000);
    expect(barNews()).toBe('down');
    await vi.advanceTimersByTimeAsync(41_000);
    expect(sendMock).toHaveBeenCalledTimes(4);
    expect(barNews()).toBeUndefined();
  });

  it('is not said for ever when the last line to retry was answered from a cache', async () => {
    const cached = { ...answer, payload: { ok: true, result: { ...answer.payload.result, cached: true } } };
    sendMock.mockResolvedValueOnce(refusal('network')).mockResolvedValue(cached);
    await read(foreign(0));
    await vi.advanceTimersByTimeAsync(41_000);
    expect(barNews()).toBeUndefined();
  });

  it.each(['unsupported', 'empty', 'bad_request', 'rate_limit'])('is not said for one line refused, nor is that line asked for ever (%s)', async (code) => {
    sendMock.mockResolvedValue(refusal(code));
    await read(foreign(0));
    expect(barNews()).toBeUndefined();
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(sendMock.mock.calls.length).toBeLessThanOrEqual(2);
  });

  // A newcomer on a shared address: every service answers "too many requests", every line said "Translation failed"
  // and the bar still said "Translating".
  it.each(['unsupported', 'empty', 'bad_request'])('does not go on for a lone line refused for itself after an outage (%s)', async (code) => {
    sendMock.mockResolvedValueOnce(refusal('network')).mockResolvedValue(refusal(code));
    await read(foreign(0));
    expect(barNews()).toBe('down');
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(sendMock).toHaveBeenCalledTimes(2);
    expect(barNews()).toBeUndefined();
  });

  it('is said once three lines in a row are throttled, until a service answers', async () => {
    sendMock.mockResolvedValue(refusal('rate_limit'));
    await read(foreign(0), foreign(1));
    expect(barNews()).toBeUndefined();
    await read(foreign(2));
    expect(barNews()).toBe('down');
    // On a quiet chat too: one of them asks again, and its answer clears the bar.
    sendMock.mockResolvedValue(answer);
    await vi.advanceTimersByTimeAsync(41_000);
    expect(barNews()).toBeUndefined();
  });

  it('counts a line asked again by itself once, and starts over at a translation from a cache', async () => {
    sendMock.mockResolvedValue(refusal('rate_limit'));
    await read(foreign(0));
    await vi.advanceTimersByTimeAsync(41_000);
    expect(sendMock).toHaveBeenCalledTimes(2);
    await read(foreign(1));
    expect(barNews()).toBeUndefined();
    sendMock.mockResolvedValueOnce({ ...answer, payload: { ok: true, result: { ...answer.payload.result, cached: true } } });
    await read(foreign(2), foreign(3));
    expect(barNews()).toBeUndefined();
  });

  // More than a minute between lines: each one was asked again alone and refused before the next came, and the count went back to zero.
  it('is said of throttled lines far apart, and again after they left the screen', async () => {
    sendMock.mockResolvedValue(refusal('rate_limit'));
    const lines = [foreign(0), foreign(1), foreign(2)];
    for (const l of lines) {
      expect(barNews()).toBeUndefined();
      await read(l);
      if (l !== lines[2]) await vi.advanceTimersByTimeAsync(90_000);
    }
    expect(barNews()).toBe('down');
    for (const l of lines) l.rowElement.remove();
    await vi.advanceTimersByTimeAsync(41_000);
    expect(barNews()).toBeUndefined();
    await read(foreign(3));
    expect(barNews()).toBe('down');
  });

  it('is not said of a throttle a service answers through, nor carried to another channel', async () => {
    sendMock.mockResolvedValueOnce(refusal('rate_limit')).mockResolvedValueOnce(refusal('rate_limit')).mockResolvedValueOnce(answer).mockResolvedValue(refusal('rate_limit'));
    await read(foreign(0), foreign(1), foreign(2), foreign(3), foreign(4));
    expect(barNews()).toBeUndefined();
    p.resetLangBlocked('other');
    await read({ ...foreign(5), channel: 'other' }, { ...foreign(6), channel: 'other' });
    expect(barNews()).toBeUndefined();
  });

  it('shows its notice once, not again at each retry of its own', async () => {
    vi.mocked(showToast).mockClear();
    sendMock.mockResolvedValue(refusal('saturated'));
    await read(foreign(0));
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(sendMock.mock.calls.length).toBeGreaterThan(5);
    expect(showToast).toHaveBeenCalledTimes(1);
  });

  it('starts nothing for an answer that comes after a newer copy took the page', async () => {
    let late!: (v: unknown) => void;
    sendMock.mockReturnValue(new Promise((r) => (late = r)));
    await read(foreign(0));
    p.dispose();
    late(refusal('network'));
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(sendMock).toHaveBeenCalledTimes(1);
    expect(barNews()).toBeUndefined();
  });

  it('is left behind with the channel it was seen on', async () => {
    sendMock.mockResolvedValue(refusal('saturated'));
    await read(foreign(0));
    p.resetLangBlocked('other');
    expect(barNews()).toBeUndefined();
  });
});

it('tells the bar only when the news changes', () => {
  const heard = vi.fn();
  onBarNews(heard);
  sayOnBar('down');
  sayOnBar('down');
  sayOnBar(undefined);
  expect(heard).toHaveBeenCalledTimes(2);
});
