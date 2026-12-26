import { describe, it, expect, vi, beforeEach } from 'vitest';

// Headless the pipeline: stub the DOM/runtime side-effecting modules so we can drive
// the message path and assert on what gets dispatched to the service worker.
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

import { TranslationPipeline } from './pipeline';
import { inject } from './injector';
import { defaultSettings } from '~/shared/settings';
import { confidentLanguage } from './langDetect';

/** onDomMessage does not await the translate path, so let it settle before asserting. */
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

// Rule R1b, frozen before its sample: 13 lines changed of 577, penalty 8.38 to 2.85,
// 10 better, 2 worse. Written lines, captured chat stays out of git.
describe('TranslationPipeline, a line the engine hands back in another language', () => {
  const LINE = 'abi naber';
  const domMsg = (text: string, channel = 'chan') => {
    const rowElement = document.createElement('div');
    rowElement.className = 'chat-line__message';
    const injectionTarget = document.createElement('span');
    injectionTarget.className = 'font-normal';
    injectionTarget.setAttribute('data-a-target', 'chat-message-text');
    injectionTarget.textContent = text;
    rowElement.appendChild(injectionTarget);
    document.body.appendChild(rowElement);
    return { rowElement, injectionTarget, id: 'r1', text, channel, username: 'user', isBot: false };
  };
  const reader = () =>
    new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'fr', pauseWhenHidden: false, localEnabled: false });
  const answer = (translatedText: string, detectedLang: string) => ({
    type: 'translate.result',
    payload: { ok: true, result: { translatedText, detectedLang, provider: 'google', cached: false } },
  });
  const asked = () => sendMock.mock.calls.map((c) => c[0]).filter((m) => m?.type === 'translate');

  beforeEach(() => {
    sendMock.mockReset();
    vi.mocked(inject).mockClear();
    sendMock.mockImplementation(async (m: { type: string; payload: { sourceLangHint?: string; text: string } }) =>
      m.payload?.sourceLangHint === 'tr' ? answer('tu viendras frere je pense', 'tr') : answer(m.payload?.text, 'id'),
    );
  });

  it('asks once more in the language of the channel', async () => {
    const p = reader();
    p.setChannelLang('chan', 'tr');
    await p.onDomMessage(domMsg(LINE));
    await flush();
    expect(asked().map((m) => m.payload.sourceLangHint)).toEqual([undefined, 'tr']);
    expect(inject).toHaveBeenCalledTimes(1);
  });

  // Google was asked in kana: asking again with the channel's language sent the line as typed.
  it('keeps the answer to Japanese typed in Latin letters', async () => {
    sendMock.mockImplementation(async (m: { payload: { sourceLangHint?: string } }) =>
      m.payload?.sourceLangHint ? answer('nani kore yabai', 'es') : answer('dangereux', 'ja'),
    );
    const p = reader();
    p.setChannelLang('chan', 'es');
    await p.onDomMessage(domMsg('nani kore yabai'));
    await flush();
    expect(asked().map((m) => m.payload.sourceLangHint)).toEqual([undefined]);
    expect(vi.mocked(inject).mock.calls[0]![1].translatedText).toBe('dangereux');
  });

  it('asks only once, when the channel language hands it back too', async () => {
    sendMock.mockImplementation(async (m: { payload: { text: string } }) => answer(m.payload?.text, 'id'));
    const p = reader();
    p.setChannelLang('chan', 'tr');
    await p.onDomMessage(domMsg(LINE));
    await flush();
    expect(asked()).toHaveLength(2);
    expect(inject).not.toHaveBeenCalled();
  });

  it.each([
    ['one word', 'gelirsin', 'chan', 'tr'],
    ['the channel is in the language the engine named', LINE, 'chan', 'id'],
    ['the channel is in the language of the reader', LINE, 'chan', 'fr'],
    ['the language belongs to another channel', LINE, 'other', 'tr'],
  ])('does not ask again: %s', async (_why, line, channel, lang) => {
    const p = reader();
    p.setChannelLang('chan', lang);
    await p.onDomMessage(domMsg(line, channel));
    await flush();
    expect(asked()).toHaveLength(1);
  });

  it('does not ask again on a line the detector named', async () => {
    const named = 'jestem tutaj dzisiaj';
    expect(confidentLanguage(named)).toBeDefined();
    const p = reader();
    p.setChannelLang('chan', 'tr');
    await p.onDomMessage(domMsg(named));
    await flush();
    expect(asked()).toHaveLength(1);
  });

  it('is not asked on a line the detector leaves open', () => {
    expect(confidentLanguage(LINE)).toBeUndefined();
  });
});

// Google read "banida" as Hausa and answered "Je ne peux pas", "wsh" as Hausa too and
// answered "se laver". Of 4065 real Twitch lines no detector could name, 244 got such a verdict.
describe('TranslationPipeline, a few words the engine takes for another language than the channel', () => {
  let n = 0;
  const line = (text: string) => {
    const rowElement = document.createElement('div');
    rowElement.className = 'chat-line__message';
    const injectionTarget = document.createElement('span');
    injectionTarget.className = 'font-normal';
    injectionTarget.setAttribute('data-a-target', 'chat-message-text');
    injectionTarget.textContent = text;
    rowElement.appendChild(injectionTarget);
    document.body.appendChild(rowElement);
    n += 1;
    return { rowElement, injectionTarget, id: `g${n}`, text, channel: 'chan', username: `user${n}`, isBot: false };
  };
  const answer = (translatedText: string, detectedLang: string) => ({
    type: 'translate.result',
    payload: { ok: true, result: { translatedText, detectedLang, provider: 'google', cached: false } },
  });
  const asked = () => sendMock.mock.calls.map((c) => c[0]).filter((m) => m?.type === 'translate').map((m) => m.payload.sourceLangHint);
  const shown = () => vi.mocked(inject).mock.calls.map((c) => c[1].translatedText);
  const read = async (text: string, channelLang: string | undefined, first: [string, string], then?: [string, string]) => {
    sendMock.mockReset();
    vi.mocked(inject).mockClear();
    sendMock.mockImplementation(async (m: { payload: { sourceLangHint?: string } }) =>
      !m.payload?.sourceLangHint ? answer(...first) : then ? answer(...then) : { type: 'translate.result', payload: { ok: false, error: { code: 'channel_budget', message: '' } } },
    );
    const p = new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'fr', pauseWhenHidden: false, localEnabled: false });
    p.setChannelLang('chan', channelLang);
    await p.onDomMessage(line(text));
    await flush();
    await flush();
  };

  it('asks in the language of the channel, one word included', async () => {
    await read('banida', 'pt', ['Je ne peux pas', 'ha'], ['interdit', 'pt']);
    expect(asked()).toEqual([undefined, 'pt']);
    expect(shown()).toEqual(['interdit']);
  });

  it('leaves the line alone on a channel in the language of the reader', async () => {
    await read('wsh', 'fr', ['se laver', 'ha']);
    expect(shown()).toEqual([]);
    await read('splendide', 'fr', ['magnifique', 'it']);
    expect(asked()).toEqual([undefined]);
    expect(shown()).toEqual([]);
  });

  it('keeps the first answer when the second request is refused', async () => {
    await read('banida', 'pt', ['Je ne peux pas', 'ha']);
    expect(shown()).toEqual(['Je ne peux pas']);
  });

  it.each([
    ['an English channel, which holds every language', 'zaga', 'en', 'pt'],
    ['English, whatever the channel', 'clutch', 'fr', 'en'],
    ['a whole sentence', 'gde si ti danas brate moj', 'fr', 'sr'],
    ['a script the channel does not write', '\u0c2c\u0c3e\u0c17\u0c41\u0c02\u0c26\u0c3f', 'fr', 'te'],
    ['a channel whose language is unknown', 'wsh', undefined, 'ha'],
  ])('shows the answer as it came: %s', async (_why, text, channelLang, detected) => {
    await read(text, channelLang, ['une traduction', detected]);
    expect(asked()).toEqual([undefined]);
    expect(shown()).toEqual(['une traduction']);
  });

  it('does not show a blank answer', async () => {
    await read('togli sta canzone', 'fr', ['  ', 'it']);
    expect(shown()).toEqual([]);
  });

  it.each([
    ['BOSTONNNN wow', 'BOSTONNNNNN wow'],
    ['CINEMA', 'cin\u00e9ma'],
    ['DOPA DOWN', 'DOPA-DOWN'],
    ['samajwadi party', '...'],
  ])('says nothing when the answer is the same words: %s', async (text, tr) => {
    await read(text, undefined, [tr, 'en']);
    expect(shown()).toEqual([]);
  });
});
