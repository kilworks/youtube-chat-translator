import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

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
import { chatLength } from './filters';
import { setChatTable } from './msg';
import { inject, markSkipped, showError, showThrottleIndicator } from './injector';
import { defaultSettings, type Settings } from '~/shared/settings';
import { KeptLines } from './kept';
import { memCache } from './memcache';
import { detectLanguage, detectLanguageWithBrowser } from './langDetect';

const JP = 'これはテストメッセージです';
let lines = 0;
/** A chat line as the DOM observer hands it over: a row with Kick's and Twitch's markers, attached, its own author. */
const lineMsg = (text: string) => {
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
  lines += 1;
  return { rowElement, injectionTarget, id: `l${lines}`, text, channel: 'chan', username: `user${lines}`, isBot: false };
};
/** onDomMessage does not await the translate path, so let it settle before asserting. */
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('TranslationPipeline: effTarget (regression)', () => {
  beforeEach(() => {
    sendMock.mockReset();
    sendMock.mockResolvedValue({ type: 'translate.result', payload: { ok: false, error: { code: 'x', message: 'x' } } });
  });

  // Regression for the self-referential getter (`return this.effTarget === 'auto' ? … : this.effTarget`)
  // that infinite-recursed → threw in prepare() → every incoming message was dropped before reaching
  // the SW. With the bug this test throws RangeError and send is never called.
  it('resolves the auto target and dispatches to the SW without recursing', async () => {
    const pipeline = new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'auto', pauseWhenHidden: false });
    await pipeline.onDomMessage(lineMsg(JP));
    await flush();
    expect(sendMock).toHaveBeenCalledTimes(1);
    const target = sendMock.mock.calls[0]?.[0]?.payload?.targetLang as string | undefined;
    expect(target).toBeTruthy();
    expect(target).not.toBe('auto'); // resolved to a real language, not the raw sentinel
  });

  it('passes an explicit target through verbatim', async () => {
    const pipeline = new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'fr', pauseWhenHidden: false });
    await pipeline.onDomMessage(lineMsg(JP));
    await flush();
    expect(sendMock.mock.calls[0]?.[0]?.payload?.targetLang).toBe('fr');
  });
});

describe('TranslationPipeline: a line deleted while its answer is on the way', () => {
  it('gives the translation to what is kept of the line, and nothing to the row', async () => {
    vi.mocked(inject).mockClear();
    let answer: (v: unknown) => void = () => undefined;
    sendMock.mockReset();
    sendMock.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    const pipeline = new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'fr', pauseWhenHidden: false });
    const line = lineMsg(JP);
    const kept = new KeptLines();
    kept.setEnabled(true);
    kept.remember(line.rowElement, line.injectionTarget, JP, line.username);
    await pipeline.onDomMessage(line);
    await flush();
    expect(sendMock).toHaveBeenCalledTimes(1);
    line.injectionTarget.querySelector('span')!.remove();
    kept.keepHere(line.rowElement, line.injectionTarget);
    expect(line.injectionTarget.querySelector('.kt-kept-tr')).toBeNull();
    answer({ type: 'translate.result', payload: { ok: true, result: { messageId: line.id, translatedText: 'ceci est un message', detectedLang: 'ja', provider: 'google', cached: false } } });
    await flush();
    await flush();
    expect(line.injectionTarget.querySelector('.kt-kept-tr')?.textContent).toBe('ceci est un message');
    expect(inject).not.toHaveBeenCalled();
  });

  /** A deleted line whose answer, `translatedText` said to be in `detectedLang`, comes back after it went. */
  const keptWithAnswer = async (pipeline: TranslationPipeline, text: string, translatedText: string, detectedLang: string) => {
    let answer: (v: unknown) => void = () => undefined;
    sendMock.mockReset();
    sendMock.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    const line = lineMsg(text);
    const kept = new KeptLines();
    kept.setEnabled(true);
    kept.remember(line.rowElement, line.injectionTarget, text, line.username);
    await pipeline.onDomMessage(line);
    await flush();
    line.injectionTarget.querySelector('span')!.remove();
    kept.keepHere(line.rowElement, line.injectionTarget);
    answer({ type: 'translate.result', payload: { ok: true, result: { messageId: line.id, translatedText, detectedLang, provider: 'google', cached: false } } });
    await flush();
    await flush();
    return line.injectionTarget.querySelector<HTMLElement>('.kt-kept')!;
  };
  const reader = (over: Partial<Settings> = {}): Settings => ({ ...defaultSettings(), enabled: true, targetLang: 'fr', pauseWhenHidden: false, ...over });

  it('keeps the translation of a line the engine wrongly called English', async () => {
    const block = await keptWithAnswer(new TranslationPipeline(reader({ targetLang: 'en' })), JP, 'this is a test message', 'en');
    expect(block.querySelector('.kt-kept-tr')?.textContent).toBe('this is a test message');
  });

  it('hides what is kept while it holds a blocked word, and only that', async () => {
    const pipeline = new TranslationPipeline(reader());
    const block = await keptWithAnswer(pipeline, JP, 'ceci est un message', 'ja');
    const other = await keptWithAnswer(pipeline, 'こんにちは世界', 'bonjour le monde', 'ja');
    pipeline.updateSettings(reader({ blockedKeywords: ['テスト'] }));
    expect(block.style.display).toBe('none');
    expect(other.style.display).toBe('');
    pipeline.updateSettings(reader());
    expect(block.style.display).toBe('');
  });

  it('drops the translation kept in the language no longer read, not the message', async () => {
    const pipeline = new TranslationPipeline(reader());
    const block = await keptWithAnswer(pipeline, JP, 'ceci est un message', 'ja');
    pipeline.updateSettings(reader({ displayStyle: 'inline' }));
    expect(block.querySelector('.kt-kept-tr')).not.toBeNull();
    pipeline.updateSettings(reader({ targetLang: 'de' }));
    expect(block.querySelector('.kt-kept-tr')).toBeNull();
    expect(block.querySelector('.kt-kept-text')?.textContent).toBe(JP);
  });
});

describe('TranslationPipeline: minTextLength', () => {
  const SHORT_JP = 'おはよう';

  beforeEach(() => {
    sendMock.mockReset();
    sendMock.mockResolvedValue({ type: 'translate.result', payload: { ok: false, error: { code: 'x', message: 'x' } } });
  });

  it('translates a short message at the default floor', async () => {
    const pipeline = new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'fr', pauseWhenHidden: false });
    await pipeline.onDomMessage(lineMsg(SHORT_JP));
    await flush();
    expect(sendMock).toHaveBeenCalledTimes(1);
  });

  it('drops it once the configured floor is raised above its length', async () => {
    const pipeline = new TranslationPipeline({
      ...defaultSettings(),
      enabled: true,
      targetLang: 'fr',
      pauseWhenHidden: false,
      // The floor counts a kana as two since 2026-11-03 (chatLength), so a
      // one-character answer like 好 passes the default of 2.
      minTextLength: chatLength(SHORT_JP) + 1,
    });
    await pipeline.onDomMessage(lineMsg(SHORT_JP));
    await flush();
    expect(sendMock).not.toHaveBeenCalled();
  });

  it('gives that reason in the language of the chat, with the floor in it', async () => {
    vi.mocked(markSkipped).mockClear();
    setChatTable({ skipTooShort: 'trop court ($COUNT$)' });
    try {
      const pipeline = new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'fr', pauseWhenHidden: false, minTextLength: 30 });
      await pipeline.onDomMessage(lineMsg(SHORT_JP));
      await flush();
      expect(markSkipped).toHaveBeenCalledWith(expect.anything(), 'trop court (30)');
    } finally {
      setChatTable(undefined);
    }
  });
});

describe('TranslationPipeline: a user repeating a line', () => {
  const makePipeline = () =>
    new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'fr', pauseWhenHidden: false });
  const from = (username: string) => ({ ...lineMsg(JP), username });
  const asked = () => sendMock.mock.calls.filter((c) => c[0]?.type === 'translate').length;

  beforeEach(() => {
    document.body.innerHTML = '';
    sendMock.mockReset();
    sendMock.mockResolvedValue({ type: 'translate.result', payload: { ok: false, error: { code: 'saturated', message: 'x' } } });
  });

  it('skips a message the same user just repeated', async () => {
    const pipeline = makePipeline();
    await pipeline.onDomMessage(from('ana'));
    await pipeline.onDomMessage(from('ana'));
    await flush();
    expect(asked()).toBe(1);
  });

  // The sweep at a scroll stop hands back the lines a cooldown left bare. The last line of each
  // author came back as its own repeat and was never asked again.
  it('asks again for the same row', async () => {
    const pipeline = makePipeline();
    const line = from('ana');
    await pipeline.onDomMessage(line);
    await pipeline.onDomMessage(line);
    await flush();
    expect(asked()).toBe(2);
  });

  it('asks again for a message drawn in a new row after a scroll', async () => {
    const pipeline = makePipeline();
    const line = from('ana');
    await pipeline.onDomMessage(line);
    line.rowElement.remove();
    await pipeline.onDomMessage(from('ana'));
    await flush();
    expect(asked()).toBe(2);
  });

  // Every line on screen is read again after a change of language, and an old one after a scroll up.
  it('does not take a line for the repeat of one that came after it', async () => {
    const pipeline = makePipeline();
    const lines = [from('ana'), { ...lineMsg('今日はとても寒いですね'), username: 'ana' }, from('ana')];
    for (const line of lines) await pipeline.onDomMessage(line);
    await flush();
    expect(asked()).toBe(3);
    for (const line of lines) await pipeline.onDomMessage(line);
    await flush();
    expect(asked()).toBe(6);
  });

  it('still skips the repeats when every line is read again', async () => {
    const pipeline = makePipeline();
    const lines = [from('ana'), from('ana'), from('ana'), { ...lineMsg('今日はとても寒いですね'), username: 'ana' }];
    for (const line of [...lines, ...lines]) await pipeline.onDomMessage(line);
    await flush();
    expect(asked()).toBe(4);
  });

  it('keeps translating different users sending the same text', async () => {
    const pipeline = makePipeline();
    await pipeline.onDomMessage(from('alice'));
    await pipeline.onDomMessage(from('bob'));
    await flush();
    expect(asked()).toBe(2);
  });
});

// The per-channel budget is the only worker gate that still throws a message
// away, and it goes down the failure path. On a fast chat that painted a red
// marker on every message over the cap, all of them saying the same thing about
// the channel rather than about the line.
// Nineteen rounds went into working out why a given line was left alone. A user
// has none of that, so every line the pipeline drops now says why in its tooltip.
describe('TranslationPipeline, a dropped line says why', () => {
  const domMsg = (text: string) => {
    const rowElement = document.createElement('div');
    rowElement.className = 'chat-line__message';
    const injectionTarget = document.createElement('div');
    rowElement.appendChild(injectionTarget);
    return { rowElement, injectionTarget, id: 'd1', text, channel: 'chan', username: 'user', isBot: false };
  };
  const reasonsGiven = () => vi.mocked(markSkipped).mock.calls.map((c) => c[1]);

  beforeEach(() => {
    sendMock.mockReset();
    sendMock.mockResolvedValue({ type: 'translate.result', payload: { ok: true, result: { translatedText: 'x', detectedLang: 'ja', provider: 'google' } } });
    vi.mocked(markSkipped).mockClear();
  });

  // The catalogue arrives after the module is imported, so the reason has to be
  // looked up when a line is dropped, not when the file loads.
  it('speaks the chat language for a filter reason once the catalogue is installed', async () => {
    const { setChatTable } = await import('./msg');
    setChatTable({ dropUserBlocked: 'BLOQUE' });
    try {
      const p = new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'en', pauseWhenHidden: false, blacklistUsers: ['user'] });
      await p.onDomMessage(domMsg(JP));
      expect(reasonsGiven()).toContain('BLOQUE');
    } finally {
      setChatTable(undefined);
    }
  });

  it('names the minimum length when the message is under it', async () => {
    const p = new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'en', pauseWhenHidden: false, minTextLength: 5 });
    await p.onDomMessage(domMsg('abcd'));
    expect(reasonsGiven().join(' ')).toMatch(/shorter/i);
  });

  it('says so when the message is already in the reading language', async () => {
    const p = new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'ja', pauseWhenHidden: false });
    await p.onDomMessage(domMsg(JP));
    expect(reasonsGiven().join(' ')).toMatch(/already/i);
  });

  // This guard deletes the line, so it only ever gets an answer that was looked
  // up. franc calls this Spanish sentence Portuguese, and on the old input a
  // Portuguese reader lost it without a word. Measured across 42 languages, that
  // mistake cost 1217 deleted lines against 90 on the looked-up answer.
  it('does not delete a line on a language franc only guessed at', async () => {
    const p = new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'pt', pauseWhenHidden: false });
    await p.onDomMessage(domMsg('Ese que te dijo eso es ateo'));
    expect(reasonsGiven().join(' ')).not.toMatch(/already/i);
  });

  // The counterweight: a language the script check read off the text is a fact,
  // and a Japanese reader must still not be shown Japanese translated to
  // Japanese. Without this, "never delete" would pass the test above too.
  it('still deletes a line whose language was read off the script', async () => {
    const p = new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'ja', pauseWhenHidden: false });
    await p.onDomMessage(domMsg(JP));
    expect(reasonsGiven().join(' ')).toMatch(/already/i);
  });

  // The chat recycles its rows. A row that carried a reason and is reused for a
  // message that DOES translate has to lose it, or it explains another message.
  it('clears the reason on a line it is going to translate', async () => {
    const p = new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'en', pauseWhenHidden: false });
    await p.onDomMessage(domMsg(JP));
    await flush();
    expect(reasonsGiven()).toContain('');
  });
});

// The Debug tab reads this. Nineteen rounds of hand written instrumentation
// answered the same question; the ring makes it available without any.
describe('TranslationPipeline, the last decisions are kept for the Debug tab', () => {
  /** Connected, and shaped so extractMessageText finds the text: otherwise the
   *  recycled-row guard bails out before a translation is ever recorded. */
  const liveMsg = (text: string) => {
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
    return { rowElement, injectionTarget, id: 'd1', text, channel: 'chan', username: 'user', isBot: false };
  };
  const build = () =>
    new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'en', pauseWhenHidden: false, minTextLength: 5 });

  beforeEach(() => {
    document.body.innerHTML = '';
    sendMock.mockReset();
    sendMock.mockResolvedValue({ type: 'translate.result', payload: { ok: true, result: { translatedText: 'a translation', detectedLang: 'ja', provider: 'google' } } });
  });

  it('records both what it skipped and what it translated, newest first', async () => {
    const p = build();
    await p.onDomMessage(liveMsg('abcd'));
    await p.onDomMessage(liveMsg(JP));
    await flush();
    const seen = p.recentDecisions();
    expect(seen[0]?.outcome).toBe('translated');
    expect(seen[1]?.outcome).toMatch(/shorter/i);
  });

  it('never grows past fifty', async () => {
    const p = build();
    for (let i = 0; i < 60; i++) await p.onDomMessage(liveMsg(`ab${i}`));
    expect(p.recentDecisions()).toHaveLength(50);
  });

  it('says nothing at all before any message has been seen', () => {
    expect(build().recentDecisions()).toEqual([]);
  });

  // Three exits can end a line for "already readable". Two decide here without
  // asking anyone; the third is the service answering after the call was paid
  // for. They used to share a wording, so the Debug tab showed two verdicts for
  // what looked like one case.
  it('tells what it decided itself apart from what the service decided', async () => {
    // Our detector reads this as Spanish, so it goes out to the service, which
    // then reports the source was English, which is the reading language.
    sendMock.mockResolvedValue({ type: 'translate.result', payload: { ok: true, result: { translatedText: 'x', detectedLang: 'en', provider: 'google' } } });
    const p = new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'en', pauseWhenHidden: false, ignoreEnglish: true, minTextLength: 5 });
    await p.onDomMessage(liveMsg('hola amigos'));
    await flush();
    const outcome = p.recentDecisions()[0]?.outcome ?? '';
    expect(outcome).toMatch(/translation service/i);
    expect(outcome).not.toBe('it is already in your language');
  });

  // The service answers `en` for much short traditional Chinese. A line with a letter
  // English does not write is not English, whoever says so, so it is still shown.
  it('does not delete a Japanese or Chinese line because the service called it English', async () => {
    sendMock.mockResolvedValue({ type: 'translate.result', payload: { ok: true, result: { translatedText: 'x', detectedLang: 'en', provider: 'google' } } });
    const p = new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'en', pauseWhenHidden: false, ignoreEnglish: true, minTextLength: 2 });
    await p.onDomMessage(liveMsg(JP));
    await p.onDomMessage(liveMsg('這個問題很難'));
    await flush();
    const outcomes = p.recentDecisions().map((d) => d.outcome);
    expect(outcomes).toHaveLength(2);
    for (const o of outcomes) expect(o).not.toMatch(/translation service|already in your language/i);
  });

  // Seen live: a browser set to French, and the service called traditional Chinese lines French.
  it('does not delete a traditional Chinese line because the service called it the reading language', async () => {
    sendMock.mockResolvedValue({ type: 'translate.result', payload: { ok: true, result: { translatedText: 'x', detectedLang: 'fr', provider: 'google' } } });
    const p = new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'fr', pauseWhenHidden: false, minTextLength: 2 });
    await p.onDomMessage(liveMsg('這個問題很難'));
    await flush();
    expect(p.recentDecisions().map((d) => d.outcome)).toEqual(['translated']);
  });

  // A Han-only line that no character rule names has only the service verdict and the stream to go on:
  // the service mixes Japanese and Chinese up on such lines, so the stream settles it.
  const verdict = (lang: string) =>
    sendMock.mockResolvedValue({ type: 'translate.result', payload: { ok: true, result: { translatedText: 'x', detectedLang: lang, provider: 'google' } } });
  const warm = async (p: TranslationPipeline, make: (i: number) => string, lang: string) => {
    verdict(lang);
    for (let i = 0; i < 40; i++) await p.onDomMessage(liveMsg(make(i)));
    await flush();
  };
  const outcomeOf = async (p: TranslationPipeline, text: string, lang: string) => {
    verdict(lang);
    await p.onDomMessage(liveMsg(text));
    await flush();
    return p.recentDecisions()[0]?.outcome ?? '';
  };
  const AMBIGUOUS = '今日'; // two Han characters shared by Chinese and Japanese

  it('keeps a Han-only line for a Japanese reader in a Chinese stream when the service says Japanese', async () => {
    const p = new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'ja', pauseWhenHidden: false, ignoreEnglish: true, minTextLength: 2 });
    await warm(p, (i) => `這個問題很難${i}`, 'zh-tw');
    expect(await outcomeOf(p, AMBIGUOUS, 'ja')).not.toMatch(/already in your language/i);
  });

  it('keeps a Han-only line for a Chinese reader in a Japanese stream when the service says Chinese', async () => {
    const p = new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'zh', pauseWhenHidden: false, ignoreEnglish: true, minTextLength: 2 });
    await warm(p, (i) => `${JP}${i}`, 'ja');
    expect(await outcomeOf(p, AMBIGUOUS, 'zh')).not.toMatch(/already in your language/i);
  });

  it('still skips a Han-only line for a Japanese reader in a Japanese stream when the service says Japanese', async () => {
    const p = new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'ja', pauseWhenHidden: false, ignoreEnglish: true, minTextLength: 2 });
    await warm(p, (i) => `${JP}${i}`, 'ja');
    expect(await outcomeOf(p, AMBIGUOUS, 'ja')).toMatch(/already in your language/i);
  });

  it('translates a Chinese greeting for a Japanese reader in a Japanese stream', async () => {
    const p = new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'ja', pauseWhenHidden: false, ignoreEnglish: true, minTextLength: 2 });
    await warm(p, (i) => `${JP}${i}`, 'ja');
    // As Google answers: asked as Japanese, it hands the line back as Japanese.
    sendMock.mockImplementation(async (m: { payload: { text: string; sourceLangHint?: string } }) => ({
      type: 'translate.result',
      payload: { ok: true, result: { provider: 'google', ...(m.payload.sourceLangHint === 'ja' ? { translatedText: m.payload.text, detectedLang: 'ja' } : { translatedText: 'おめでとう', detectedLang: 'zh-CN' }) } },
    }));
    await p.onDomMessage(liveMsg('恭喜'));
    await flush();
    expect(p.recentDecisions()[0]?.outcome).toBe('translated');
  });

  it('sends a Han-only line the lists name Traditional to the service in a Japanese stream, for a Traditional reader', async () => {
    const p = new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'zh-tw', pauseWhenHidden: false, ignoreEnglish: true, minTextLength: 2 });
    await warm(p, (i) => `${JP}${i}`, 'ja');
    expect(await outcomeOf(p, '這個問題', 'ja')).not.toMatch(/already in your language/i);
  });

  it('still skips that line for a Traditional reader in a Chinese stream', async () => {
    const p = new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'zh-tw', pauseWhenHidden: false, ignoreEnglish: true, minTextLength: 2 });
    await warm(p, (i) => `這個問題很難${i}`, 'zh-tw');
    expect(await outcomeOf(p, '這個問題', 'zh-tw')).toMatch(/already in your language/i);
  });

  // The table shows one line and hangs the rest on the hover, so the ring has to
  // still be holding the rest.
  it('keeps enough of a long message to show it whole on hover', async () => {
    const p = build();
    await p.onDomMessage(liveMsg('あ'.repeat(150)));
    await flush();
    expect(p.recentDecisions()[0]?.text.length).toBeGreaterThan(80);
  });
});

describe('TranslationPipeline, a spent channel budget is reported once', () => {
  const pipeline = () =>
    new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'en', pauseWhenHidden: false });
  const failWith = (code: string) => {
    sendMock.mockResolvedValue({ type: 'translate.result', payload: { ok: false, error: { code, message: code } } });
  };

  beforeEach(() => {
    sendMock.mockReset();
    vi.mocked(showError).mockClear();
    vi.mocked(showThrottleIndicator).mockClear();
  });

  it('shows it on the bar and leaves the line bare', async () => {
    failWith('channel_budget');
    await pipeline().onDomMessage(lineMsg(JP));
    await flush();
    expect(vi.mocked(showThrottleIndicator)).toHaveBeenCalledWith(true);
    expect(vi.mocked(showError)).not.toHaveBeenCalled();
  });

  it('still marks the line for every other reason', async () => {
    failWith('quota');
    await pipeline().onDomMessage(lineMsg(JP));
    await flush();
    expect(vi.mocked(showError)).toHaveBeenCalled();
    expect(vi.mocked(showThrottleIndicator)).not.toHaveBeenCalled();
  });
});

// Measured on saved chat with kilworks's settings and an English target: the funnel
// dropped almost nothing (51 of 52 Turkish lines survived every gate), but 21 of
// 76 surviving Spanish lines and 11 of 51 Turkish ones reached the engine carrying
// a source language franc had guessed wrong. Forcing that `sl` made Google hand
// back the original text for 4 of the 11 Turkish lines probed, which the injector
// then dropped in silence, and mistranslated most of the rest.
describe('TranslationPipeline: source language handed to the engine', () => {
  const domMsg = (text: string) => {
    const rowElement = document.createElement('div');
    rowElement.className = 'chat-line__message';
    const injectionTarget = document.createElement('div');
    rowElement.appendChild(injectionTarget);
    return { rowElement, injectionTarget, id: 'd1', text, channel: 'chan', username: 'user', isBot: false };
  };
  const pipeline = () =>
    new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'en', pauseWhenHidden: false });
  const hintOf = () => sendMock.mock.calls[0]?.[0]?.payload?.sourceLangHint as string | undefined;

  beforeEach(() => {
    sendMock.mockReset();
    sendMock.mockResolvedValue({ type: 'translate.result', payload: { ok: false, error: { code: 'x', message: 'x' } } });
  });

  // With the on-device linear classifier (st3all-lin, 0.9 threshold), lines the
  // model places with high confidence carry their real source language, while
  // uncertain lines (< 0.9) still leave sourceLangHint empty for the engine.
  it('sends no source language when the detector is uncertain', async () => {
    await pipeline().onDomMessage(domMsg('que onda wacho'));
    expect(sendMock).toHaveBeenCalled();
    expect(hintOf()).toBeUndefined();
  });

  // Previously franc mislabelled these Spanish/Turkish lines as pt/id; st3all-lin
  // names their real language at >= 0.9.
  it('sends the real source language when the classifier is confident', async () => {
    await pipeline().onDomMessage(domMsg('Ese que te dijo eso es ateo'));
    expect(hintOf()).toBe('es');
    sendMock.mockClear();
    await pipeline().onDomMessage(domMsg('vay vay vay merhabalar'));
    expect(hintOf()).toBe('tr');
  });

  // The other half of the fix: a language read off the script is a fact, so it
  // must still be sent. Japanese and Korean were right on every saved line.
  it('still sends a language the script check read off the text', async () => {
    await pipeline().onDomMessage(domMsg(JP));
    expect(hintOf()).toBe('ja');
  });

  it('still sends Korean', async () => {
    await pipeline().onDomMessage(domMsg('진짜 최소한 바로바로 이런 드립은 처줘야 방송하는구나'));
    expect(hintOf()).toBe('ko');
  });
});

/**
 * franc calls some short foreign lines English, and the English skip deleted
 * them for English readers: 10 of 1085 foreign lines of the chat corpora.
 * A letter English does not write vetoes the skip.
 */
describe('TranslationPipeline: the English skip', () => {
  beforeEach(() => {
    sendMock.mockReset();
    sendMock.mockResolvedValue({ type: 'translate.result', payload: { ok: false, error: { code: 'x', message: 'x' } } });
  });
  const enReader = () => new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'en', pauseWhenHidden: false });

  it('sends an Italian line that franc used to call English', async () => {
    expect(detectLanguage('è troppo forte')).toBe('it');
    await enReader().onDomMessage(lineMsg('è troppo forte'));
    await flush();
    expect(sendMock).toHaveBeenCalledTimes(1);
  });

  it('still skips English', async () => {
    expect(detectLanguage('i cant believe he did that again')).toBe('en');
    await enReader().onDomMessage(lineMsg('i cant believe he did that again'));
    await flush();
    expect(sendMock).not.toHaveBeenCalled();
  });
});


/**
 * Google leaves "ngl" and "lmk" as they are and reads "idc" as "I don't know".
 * An English line going to a reader in another language is spelled out first.
 */
describe('TranslationPipeline: English chat abbreviations', () => {
  beforeEach(() => {
    sendMock.mockReset();
    sendMock.mockResolvedValue({ type: 'translate.result', payload: { ok: false, error: { code: 'x', message: 'x' } } });
  });
  const reader = (targetLang: string) =>
    new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang, pauseWhenHidden: false });
  const sentText = () => (sendMock.mock.calls[0]?.[0] as { payload: { text: string } }).payload.text;

  it('spells them out for a French reader', async () => {
    await reader('fr').onDomMessage(lineMsg('idc about the score ngl'));
    await flush();
    expect(sentText()).toBe("I don't care about the score, honestly");
  });

  // Alone, Google read "wdym" as Polish ("fumée"), "idgaf" as Welsh ("je vais"), "idgaf bro" as Dutch.
  it('spells them out alone too', async () => {
    const pipeline = reader('fr');
    for (const line of ['idgaf', 'wdym?', 'idgaf bro']) await pipeline.onDomMessage(lineMsg(line));
    await flush();
    const sent = sendMock.mock.calls.map((c) => (c[0] as { payload: { text: string; sourceLangHint?: string } }).payload);
    expect(sent.map((p) => [p.text, p.sourceLangHint])).toEqual([["I don't give a fuck", 'en'], ['what do you mean?', 'en'], ["I don't give a fuck bro", 'en']]);
  });

  it('changes nothing for a reader in English', async () => {
    const pipeline = reader('en');
    for (const line of ['idgaf', 'wdym bro', 'idgaf what he says']) await pipeline.onDomMessage(lineMsg(line));
    await flush();
    for (const call of sendMock.mock.calls) expect(['idgaf', 'wdym bro', 'idgaf what he says']).toContain((call[0] as { payload: { text: string } }).payload.text);
  });

  // Each of these holds the letters of an English abbreviation, as another language uses them.
  it.each([
    'doslova jsi hrál tu hru ty blázne', 'co to je za hru', 'gdzie ty idziesz teraz', 'można też go np nie wypuszczać z domu', 'giv mig et kys nu', 'hvor er det ong det er en bi',
    'pasame tu wsp para jugar mañana', 'ya le meti tmr por favor', 'kaç oldu np bilmiyorum', 'la famille va bien fr je te jure', 'non mais imo il est trop fort celui là', 'ich gehe jetzt schlafen gn leute',
    'ela mora em rn com a familia', 'il treno ffs parte adesso da qui', 'saya mau rq lagu dong kak', 'det er en god dag og jeg er glad ty', 'jag vill sova nu gn allihopa', 'con ong bay qua day roi em',
    'mama kys mig godnat',
  ])('leaves a line of another language alone: %s', async (line) => {
    await reader('en').onDomMessage(lineMsg(line));
    await reader('ja').onDomMessage(lineMsg(line));
    await flush();
    const sent = sendMock.mock.calls.map((c) => (c[0] as { payload?: { text?: string } }).payload?.text).filter(Boolean);
    expect(new Set(sent)).toEqual(new Set([line]));
  });

  it('says chat slang plainly', async () => {
    await reader('fr').onDomMessage(lineMsg('he is so cooked bro he got clapped'));
    await flush();
    expect(sentText()).toBe('he is so doomed bro he got destroyed');
  });

  it('says it plainly beside a phrase that opens the line', async () => {
    await reader('fr').onDomMessage(lineMsg('no cap this game is mid'));
    await flush();
    expect(sentText()).toBe('seriously this game is mediocre');
  });

  it('leaves a Polish line alone', async () => {
    await reader('fr').onDomMessage(lineMsg('był w domu cały dzień'));
    await flush();
    expect(sentText()).toBe('był w domu cały dzień');
  });

  it('spells out Portuguese shorthand on a line it is sure is Portuguese', async () => {
    await reader('fr').onDomMessage(lineMsg('ta um calor da porra e eles com ese macacão slk'));
    await flush();
    expect(sentText()).toBe('ta um calor da porra e eles com ese macacão você é louco');
  });

  it('leaves the shorthand alone when no language is sure of the line', async () => {
    await reader('fr').onDomMessage(lineMsg('pqp lag'));
    await flush();
    expect(sentText()).toBe('pqp lag');
  });

  // Measured on Google (2026-12-24): "oh la vache" came back as "oh the cow", "sem som" as "I'm here", read as Slovak.
  it('says a line of slang plainly, in any language, and tells the engine which', async () => {
    const pipeline = reader('en');
    for (const line of ['Oh la vache !', 'Boa mano']) await pipeline.onDomMessage(lineMsg(line));
    await flush();
    const sent = sendMock.mock.calls.map((c) => (c[0] as { payload: { text: string; sourceLangHint?: string } }).payload);
    expect(sent.map((p) => [p.text, p.sourceLangHint])).toEqual([['oh mon Dieu !', 'fr'], ['muito bem, mano', 'pt']]);
  });

  it('sends slang as typed to a reader of its language, or beside a link', async () => {
    await reader('fr').onDomMessage(lineMsg('oh la vache'));
    await reader('en').onDomMessage(lineMsg('oh la vache https://example.com/a'));
    await flush();
    const sent = sendMock.mock.calls.map((c) => (c[0] as { payload: { text: string } }).payload.text);
    expect(sent.filter((t) => /Dieu/.test(t))).toEqual([]);
  });

  /** A Portuguese channel, whose service answers `text` to everything. */
  const slangAnswered = (text: string): TranslationPipeline => {
    vi.mocked(inject).mockClear();
    sendMock.mockResolvedValue({ type: 'translate.result', payload: { ok: true, result: { translatedText: text, detectedLang: 'pt', provider: 'google', cached: false } } });
    const pipeline = reader('en');
    pipeline.setChannelLang('chan', 'pt');
    return pipeline;
  };

  it('compares the answer with the line as typed, not with the plain words sent for it', async () => {
    // "eita" goes out as "uau", which may be the right word for the reader too.
    await slangAnswered('uau').onDomMessage(lineMsg('eita'));
    await flush();
    expect(inject).toHaveBeenCalledTimes(1);
    await slangAnswered('eita').onDomMessage(lineMsg('eita'));
    await flush();
    expect(inject).not.toHaveBeenCalled();
  });

  it('asks once for a line of slang said with many signs, never again without its language', async () => {
    for (const answer of ['uau!!!!', 'eita!!!!']) {
      sendMock.mockClear();
      await slangAnswered(answer).onDomMessage(lineMsg('eita!!!!'));
      await flush();
      expect(sendMock.mock.calls.map((c) => (c[0] as { payload: { text: string; sourceLangHint?: string } }).payload).map((q) => [q.text, q.sourceLangHint])).toEqual([['uau!!!!', 'pt']]);
    }
  });

  it('does not keep the answer for the plain words, which others type in another language', async () => {
    const pipeline = slangAnswered('wow');
    await pipeline.onDomMessage(lineMsg('eita'));
    await flush();
    await pipeline.onDomMessage(lineMsg('uau'));
    await flush();
    expect(sendMock).toHaveBeenCalledTimes(2);
    expect((sendMock.mock.calls[0]![0] as { payload: { skipCacheWrite?: boolean } }).payload.skipCacheWrite).toBe(true);
    const kept = vi.mocked(memCache).set.mock.calls.slice(-2).map((c) => c[0]);
    expect(kept).toEqual(['pt\nuau', 'uau']);
  });

  it('asks again in the language of the slang when the reader retries', async () => {
    vi.mocked(showError).mockClear();
    const pipeline = reader('en');
    pipeline.setChannelLang('chan', 'pt');
    await pipeline.onDomMessage(lineMsg('eita'));
    await flush();
    vi.mocked(showError).mock.calls[0]![2]!();
    await flush();
    const sent = sendMock.mock.calls.map((c) => (c[0] as { payload: { text: string; sourceLangHint?: string } }).payload);
    expect(sent.map((p) => [p.text, p.sourceLangHint])).toEqual([['uau', 'pt'], ['uau', 'pt']]);
  });

  it('sends slang as typed on a channel of another language', async () => {
    const pipeline = slangAnswered('wow');
    pipeline.setChannelLang('chan', 'es');
    await pipeline.onDomMessage(lineMsg('que mito'));
    await flush();
    expect(sentText()).toBe('que mito');
  });

  it('leaves slang as typed in a language the reader reads', async () => {
    const pipeline = new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'en', readLangs: ['pt'], pauseWhenHidden: false });
    await pipeline.onDomMessage(lineMsg('vlw'));
    await flush();
    expect(sentText()).toBe('vlw');
  });

  it('spells out French shorthand inside a sentence it is sure is French', async () => {
    await reader('en').onDomMessage(lineMsg('mais tkt pas je suis là demain pour la suite'));
    await flush();
    expect(sentText()).toBe("mais ne t'inquiète pas je suis là demain pour la suite");
  });

  it.each(['ㅈㅅ', 'ㅈㅅ함', '늦어서 ㅈㅅ'])('does not make an apology of %s beside an emote drawn as an image', async (line) => {
    for (const sides of [['prepend'], ['append'], ['prepend', 'append']] as const) {
      const msg = lineMsg(line);
      const text = msg.injectionTarget.firstElementChild!;
      text.setAttribute('data-a-target', 'chat-line-message-body');
      for (const side of sides) text[side](Object.assign(document.createElement('img'), { alt: 'skull' }));
      await reader('en').onDomMessage(msg);
      await flush();
      expect(sentText()).toBe(line);
    }
  });

  // ㅈㅅ is "sorry" and "suicide": judged on the line as typed, before a name, an emoji or a mark is trimmed off it.
  it.each([
    ['ㅈㅅ합니다', '죄송합니다'],
    ['@user1 ㅈㅅ', 'ㅈㅅ'],
    ['ㅈㅅ 💀', 'ㅈㅅ'],
    ['한강에서 ㅈㅅ', '한강에서 ㅈㅅ'],
    ['ㅈㅅ함?', 'ㅈㅅ함?'],
  ])('sends %s as %s', async (line, sent) => {
    await reader('en').onDomMessage(lineMsg(line));
    await flush();
    expect(sentText()).toContain(sent);
    expect(sentText()).not.toContain(sent.startsWith('죄송') ? 'ㅈㅅ' : '죄송');
  });
});

describe('TranslationPipeline, the browser detector behind the raw answer', () => {
  const detect = vi.fn();
  const line = 'que onda wacho';

  beforeEach(() => {
    sendMock.mockReset();
    sendMock.mockResolvedValue({ type: 'translate.result', payload: { ok: false, error: { code: 'x', message: 'x' } } });
    detect.mockReset();
    vi.stubGlobal('chrome', { i18n: { detectLanguage: detect, getMessage: () => '', getUILanguage: () => 'en' } });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });
  const reader = (sourceLangAllowlist: string[]) =>
    new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'fr', pauseWhenHidden: false, sourceLangAllowlist });
  const asked = () => sendMock.mock.calls.filter((c) => c[0]?.type === 'translate').length;

  it('lets a reliable browser answer decide the source allowlist', async () => {
    detect.mockResolvedValue({ isReliable: true, languages: [{ language: 'pl', percentage: 99 }] });
    await reader(['pl']).onDomMessage(lineMsg(line));
    await flush();
    expect(asked()).toBe(1);
    await reader(['ru']).onDomMessage(lineMsg(line));
    await flush();
    expect(asked()).toBe(1);
  });

  it('keeps the old answer when the browser has no detector', async () => {
    vi.unstubAllGlobals();
    const withoutBrowser = await detectLanguageWithBrowser(line);
    expect(withoutBrowser).toBe(detectLanguage(line));
  });

  it('does not put a reason on a row the scroller gave to another message', async () => {
    // Its own text: the browser's answer is remembered per line.
    const line = 'vaya tela';
    const rowElement = document.createElement('div');
    rowElement.className = 'chat-line__message';
    const injectionTarget = document.createElement('div');
    const body = document.createElement('span');
    body.className = 'font-normal';
    body.setAttribute('data-a-target', 'chat-message-text');
    body.textContent = line;
    rowElement.append(body, injectionTarget);
    document.body.appendChild(rowElement);
    vi.mocked(markSkipped).mockClear();
    detect.mockImplementation(async () => {
      body.textContent = 'another message';
      return { isReliable: true, languages: [{ language: 'ru', percentage: 99 }] };
    });
    await reader(['pl']).onDomMessage({ rowElement, injectionTarget, id: 'r1', text: line, channel: 'c', username: 'u', isBot: false });
    expect(vi.mocked(markSkipped)).not.toHaveBeenCalled();
  });
});

// On device has no auto-detect, so a line it was told the wrong source for comes
// back unchanged. local-first used to stop there and drop it as "the same as the
// original"; the cloud, which detects per line, was never asked.
describe('TranslationPipeline, an on-device line handed back unchanged', () => {
  const domMsg = (text: string) => {
    const rowElement = document.createElement('div');
    rowElement.className = 'chat-line__message';
    const injectionTarget = document.createElement('div');
    rowElement.appendChild(injectionTarget);
    return { rowElement, injectionTarget, id: 'd1', text, channel: 'chan', username: 'user', isBot: false };
  };
  const reader = (engineMode: 'local-first' | 'local-only') =>
    new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'fr', pauseWhenHidden: false, engineMode });
  const sentToCloud = () => sendMock.mock.calls.some((c) => c[0]?.type === 'translate');

  beforeEach(async () => {
    const { localEngine } = await import('./localEngine');
    Object.assign(localEngine, { present: () => true, isReady: () => true, translate: vi.fn(async (_s: string, _t: string, text: string) => text) });
    sendMock.mockReset();
    sendMock.mockResolvedValue({ type: 'translate.result', payload: { ok: false, error: { code: 'x', message: 'x' } } });
  });

  it('asks the cloud in local-first', async () => {
    await reader('local-first').onDomMessage(domMsg(JP));
    await flush();
    expect(sentToCloud()).toBe(true);
  });

  it('never reaches the cloud in local-only', async () => {
    await reader('local-only').onDomMessage(domMsg(JP));
    await flush();
    expect(sentToCloud()).toBe(false);
  });

  it('keeps a real on-device translation without asking the cloud', async () => {
    const { localEngine } = await import('./localEngine');
    Object.assign(localEngine, { translate: vi.fn(async () => 'ceci est un message de test') });
    await reader('local-first').onDomMessage(domMsg(JP));
    await flush();
    expect(sentToCloud()).toBe(false);
  });
});

describe('TranslationPipeline: only the part worth translating is sent', () => {
  beforeEach(() => {
    sendMock.mockReset();
    sendMock.mockResolvedValue({ type: 'translate.result', payload: { ok: false, error: { code: 'x', message: 'x' } } });
  });
  const run = async (text: string) => {
    const pipeline = new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'fr', pauseWhenHidden: false });
    await pipeline.onDomMessage(lineMsg(text));
    await flush();
    return (sendMock.mock.calls[0]?.[0] as { payload: { text: string } } | undefined)?.payload.text;
  };

  it('sends a pasted phrase once', async () => {
    expect(await run('TAPA NA CARA PELOS TP TAPA NA CARA PELOS TP TAPA NA CARA PELOS TP')).toBe('tapa na cara pelos tp');
  });

  it('sends the sentence without the laughter around it', async () => {
    expect(await run('jajajaja como te explico que es Roblox')).toBe('como te explico que es Roblox');
  });

  it('sends nothing for a bare bot command', async () => {
    expect(await run('!slots 332')).toBeUndefined();
  });
});

// A name the engines translate when they should not goes out as a placeholder
// and comes back as itself. Measured on the real bench (2026-11-04): Google
// gave `faceit` as Portuguese "encarar". The placeholder form was chosen on a
// round trip of 100 bench lines through Google (98 of 100 kept, one short of
// the best form) and because a chat never types it.
describe('TranslationPipeline: names kept as they are', () => {
  let seq = 0;
  const domMsg = (text: string) => {
    const rowElement = document.createElement('div');
    rowElement.className = 'chat-line__message';
    const injectionTarget = document.createElement('div');
    // Attached and shaped like a chat row, or the recycled-row guard paints nothing.
    const span = document.createElement('span');
    span.className = 'font-normal';
    span.setAttribute('data-a-target', 'chat-message-text');
    span.textContent = text;
    injectionTarget.appendChild(span);
    rowElement.appendChild(injectionTarget);
    document.body.appendChild(rowElement);
    return { rowElement, injectionTarget, id: `k${++seq}`, text, channel: `names${seq}`, username: 'user', isBot: false };
  };
  // Cloud only: an earlier block leaves the shared on-device mock answering.
  const build = () =>
    new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'pt-br', pauseWhenHidden: false, localEnabled: false });
  const answer = (translatedText: string) =>
    sendMock.mockResolvedValue({ type: 'translate.result', payload: { ok: true, result: { translatedText, detectedLang: 'pl', provider: 'google' } } });
  const sentText = async () => {
    const asks = () => sendMock.mock.calls.filter((c) => c[0]?.type === 'translate');
    await vi.waitFor(() => expect(asks().length).toBeGreaterThan(0));
    return asks().at(-1)?.[0]?.payload?.text as string;
  };
  const shown = async () => {
    await vi.waitFor(() => expect(vi.mocked(inject)).toHaveBeenCalled());
    return vi.mocked(inject).mock.calls.at(-1)?.[1]?.translatedText;
  };

  beforeEach(() => {
    document.body.innerHTML = '';
    sendMock.mockReset();
    vi.mocked(inject).mockClear();
  });

  it('sends the name as a placeholder and shows it back in the translation', async () => {
    answer('eu odeio ⟦1⟧ de 2200 elo');
    await build().onDomMessage(domMsg('nienawidzę faceit z 2200 elo'));
    await flush();
    expect(await sentText()).toBe('nienawidzę ⟦1⟧ z 2200 elo');
    expect(await shown()).toBe('eu odeio FACEIT de 2200 elo');
  });

  it('shows the translation without the name rather than a placeholder the engine dropped', async () => {
    answer('eu odeio de 2200 elo');
    await build().onDomMessage(domMsg('nienawidzę faceit z 2200 elo'));
    await flush();
    expect(await shown()).toBe('eu odeio de 2200 elo');
  });

  it('leaves a line without such a name exactly as it was', async () => {
    answer('eu odeio isso');
    await build().onDomMessage(domMsg('nienawidzę tego [1] bardzo'));
    await flush();
    expect(await sentText()).toBe('nienawidzę tego [1] bardzo');
    expect(await shown()).toBe('eu odeio isso');
  });
});

// Each line the table could not name was a trip to the browser's detector, again
// for every copy of the same line.
describe('the browser detector, asked once per line', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('does not ask again for a line it already answered', async () => {
    const ask = vi.fn(async () => ({ isReliable: true, languages: [{ language: 'pl', percentage: 100 }] }));
    vi.stubGlobal('chrome', { i18n: { detectLanguage: ask } });
    const line = 'qwlk zdrt pmnb vgyh xcsd ujik';
    const first = await detectLanguageWithBrowser(line);
    const again = await detectLanguageWithBrowser(line);
    expect(again).toBe(first);
    expect(ask).toHaveBeenCalledTimes(1);
  });
});

describe('TranslationPipeline: the stream as the source language of a Han-only line', () => {
  const JA_LINE = (i: number) => `\u3053\u308c\u306f\u30c6\u30b9\u30c8\u30e1\u30c3\u30bb\u30fc\u30b8\u3067\u3059${i}`; // invented Japanese chat
  const ZH_LINE = (i: number) => `\u9019\u500b\u554f\u984c\u5f88\u96e3${i}`; // invented Traditional Chinese chat
  const AMBIGUOUS = '\u4eca\u65e5'; // two Han characters shared by Chinese and Japanese
  const dom = (text: string, i: number) => {
    const rowElement = document.createElement('div');
    rowElement.className = 'chat-line__message';
    const injectionTarget = document.createElement('div');
    rowElement.appendChild(injectionTarget);
    return { rowElement, injectionTarget, id: `s${i}`, text, channel: 'chan', username: `user${i}`, isBot: false };
  };
  const make = () => new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'en', pauseWhenHidden: false, minTextLength: 2 });
  const lastHint = () => sendMock.mock.calls.filter((c) => c[0]?.type === 'translate').at(-1)?.[0]?.payload?.sourceLangHint as string | undefined;

  beforeEach(() => {
    sendMock.mockReset();
    sendMock.mockResolvedValue({ type: 'translate.result', payload: { ok: false, error: { code: 'x', message: 'x' } } });
  });

  it('sends Japanese as the source of a Han-only line in a Japanese channel', async () => {
    const p = make();
    for (let i = 0; i < 40; i++) await p.onDomMessage(dom(JA_LINE(i), i));
    sendMock.mockClear();
    await p.onDomMessage(dom(AMBIGUOUS, 100));
    expect(lastHint()).toBe('ja');
  });

  it('sends Chinese as the source of a Han-only line in a Chinese channel', async () => {
    const p = make();
    for (let i = 0; i < 40; i++) await p.onDomMessage(dom(ZH_LINE(i), i));
    sendMock.mockClear();
    await p.onDomMessage(dom(AMBIGUOUS, 100));
    expect(lastHint()).toBe('zh');
  });

  // Asked as Japanese, 加油 came back as "Added oil", and for a Japanese reader as itself: it was left as already read.
  it.each(['加油', '恭喜', '你好', '主播加油!'])('sends Chinese as the source of %s, which no Japanese writes, in a Japanese channel', async (line) => {
    const p = make();
    for (let i = 0; i < 40; i++) await p.onDomMessage(dom(JA_LINE(i), i));
    sendMock.mockClear();
    await p.onDomMessage(dom(line, 100));
    expect(lastHint()).toBe('zh');
  });

  it('sends no source for the same line in a channel with no prior', async () => {
    const p = make();
    await p.onDomMessage(dom(AMBIGUOUS, 100));
    expect(lastHint()).toBeUndefined();
  });

  // Cantonese stream counter: a Traditional reader keeps a Han-only Traditional line there, read as Cantonese.
  const YUE_LINE = (i: number) => `我唔知佢去咬邊度${i}`; // invented Cantonese chat (marker characters)
  const makeTraditional = () => new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'zh-tw', pauseWhenHidden: false, minTextLength: 2 });

  it('translates a Traditional Han-only line for a Traditional reader in a Cantonese stream, as Cantonese', async () => {
    const p = makeTraditional();
    for (let i = 0; i < 40; i++) await p.onDomMessage(dom(YUE_LINE(i), i));
    sendMock.mockClear();
    await p.onDomMessage(dom(ZH_LINE(100), 100));
    expect(sendMock).toHaveBeenCalled();
    expect(lastHint()).toBe('yue');
  });

  it('still skips that line for a Traditional reader in a Taiwan stream', async () => {
    const p = makeTraditional();
    for (let i = 0; i < 40; i++) await p.onDomMessage(dom(ZH_LINE(i), i));
    sendMock.mockClear();
    await p.onDomMessage(dom(ZH_LINE(100), 100));
    expect(sendMock).not.toHaveBeenCalled();
  });
});
