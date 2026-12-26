import { describe, it, expect, vi, beforeEach } from 'vitest';

// Same headless setup as pipeline.test.ts, except the in-tab cache is the real
// one: what is under test is what a cache replay shows.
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

import { TranslationPipeline } from './pipeline';
import { inject } from './injector';
import { KeptLines } from './kept';
import { memCache } from './memcache';
import { defaultSettings } from '~/shared/settings';

let seq = 0;
const domMsg = (text: string) => {
  const rowElement = document.createElement('div');
  rowElement.className = 'chat-line__message';
  const injectionTarget = document.createElement('div');
  const span = document.createElement('span');
  span.className = 'font-normal';
  span.setAttribute('data-a-target', 'chat-message-text');
  span.textContent = text;
  injectionTarget.appendChild(span);
  rowElement.appendChild(injectionTarget);
  document.body.appendChild(rowElement);
  return { rowElement, injectionTarget, id: `g${++seq}`, text, channel: 'glossary', username: 'user', isBot: false };
};
const shownTexts = () => vi.mocked(inject).mock.calls.map((c) => c[1]?.translatedText as string);

beforeEach(() => {
  document.body.textContent = '';
  sendMock.mockReset();
  vi.mocked(inject).mockClear();
  sendMock.mockResolvedValue({
    type: 'translate.result',
    payload: { ok: true, result: { translatedText: 'thanks bro for the stream', detectedLang: 'es', provider: 'google' } },
  });
});

describe('user glossary on a repeated line', () => {
  // The in-tab cache stored the text after the glossary, and the replay ran
  // the glossary again: the second copy of a line read "bro (brother) (brother)".
  it('applies the glossary once, on the first line and on the cached replay', async () => {
    // Two pipelines, as in two tabs: one pipeline drops a repeat as a duplicate,
    // and the in-tab cache is shared by the module either way.
    const build = () =>
      new TranslationPipeline({
        ...defaultSettings(),
        enabled: true,
        targetLang: 'en',
        pauseWhenHidden: false,
        localEnabled: false,
        glossary: ['bro -> bro (brother)'],
      });
    const line = 'gracias hermano por el directo de hoy';
    await build().onDomMessage(domMsg(line));
    await vi.waitFor(() => expect(shownTexts()).toHaveLength(1));
    await build().onDomMessage(domMsg(line));
    await vi.waitFor(() => expect(shownTexts()).toHaveLength(2));
    expect(shownTexts()).toEqual(['thanks bro (brother) for the stream', 'thanks bro (brother) for the stream']);
  });
});

// The links are back in the text the glossary and the in-tab cache work on.
describe('links under the user glossary and the in-tab cache', () => {
  beforeEach(() => memCache.clear());
  const read = async (line: string, glossary: string[] = []) => {
    const before = shownTexts().length;
    await new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'fr', pauseWhenHidden: false, localEnabled: false, glossary }).onDomMessage(domMsg(line));
    await new Promise((resolve) => setTimeout(resolve, 0));
    return shownTexts().slice(before);
  };
  const answer = (swap: (text: string) => string) =>
    sendMock.mockImplementation(async (m: { payload: { text: string } }) => ({
      type: 'translate.result',
      payload: { ok: true, result: { translatedText: swap(m.payload.text), detectedLang: 'en', provider: 'google' } },
    }));

  it('changes the words of a translation, never its link', async () => {
    answer((t) => t.replace('the drop is on', 'le drop est sur'));
    expect(await read('the drop is on www.example.com/drop', ['drop -> butin'])).toEqual(['le butin est sur www.example.com/drop']);
  });

  it('shows nothing when the glossary empties every word around a link', async () => {
    answer((t) => t.replace('free money', 'argent gratuit'));
    expect(await read('free money x.com/spam', ['argent gratuit ->'])).toEqual([]);
  });

  it('gives each reader the link of their own line, when two differ by their capitals alone', async () => {
    answer((t) => t.replace('watch my new video', 'regarde ma nouvelle video'));
    expect(await read('watch my new video youtu.be/AbCdEf')).toEqual(['regarde ma nouvelle video youtu.be/AbCdEf']);
    expect(await read('watch my new video youtu.be/abcdef')).toEqual(['regarde ma nouvelle video youtu.be/abcdef']);
  });

  it('leaves the link alone in the translation kept under a deleted line too', async () => {
    let reply: (v: unknown) => void = () => undefined;
    sendMock.mockImplementation(() => new Promise((resolve) => (reply = resolve)));
    const line = domMsg('the drop is on www.example.com/drop');
    const kept = new KeptLines();
    kept.setEnabled(true);
    kept.remember(line.rowElement, line.injectionTarget, line.text, line.username);
    await new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'fr', pauseWhenHidden: false, localEnabled: false, glossary: ['drop -> butin'] }).onDomMessage(line);
    expect(kept.keepHere(line.rowElement, line.injectionTarget)).toBe(true);
    line.rowElement.remove();
    reply({ type: 'translate.result', payload: { ok: true, result: { translatedText: 'le drop est sur \u27e62\u27e7', detectedLang: 'en', provider: 'google' } } });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(line.rowElement.querySelector('.kt-kept-tr')?.textContent).toBe('le butin est sur www.example.com/drop');
  });
});
