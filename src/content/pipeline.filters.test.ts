import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// What the Filters tab decides about a line, from the row on screen to the service's answer.
const { sendMock, memSet } = vi.hoisted(() => ({ sendMock: vi.fn(), memSet: vi.fn() }));
vi.mock('~/shared/messages', () => ({ send: sendMock }));
vi.mock('./injector', async (original) => ({ ...(await original<object>()), inject: vi.fn(), markSkipped: vi.fn(), showLangBlocked: vi.fn() }));
vi.mock('./localEngine', () => ({
  localEngine: { present: () => localPresent, noteSeen: vi.fn(), isReady: () => true, translate: vi.fn(async () => 'une traduction du modèle') },
}));
vi.mock('./memcache', () => ({ memCache: { get: () => remembered, set: memSet } }));

import { inject, markSkipped, showLangBlocked } from './injector';
import { confidentLanguage, detectLanguage } from './langDetect';
import { KeptLines } from './kept';
import { TranslationPipeline } from './pipeline';
import { CHAT_PANEL_SELECTOR, pickInjectionTarget } from './selectors';
import { defaultSettings } from '~/shared/settings';
import type { Settings } from '~/shared/settings';

let localPresent = false;
let remembered: { translatedText: string; detectedLang: string; provider: string } | undefined;
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const settings = (over: Partial<Settings>): Settings => ({
  ...defaultSettings(), enabled: true, targetLang: 'fr', pauseWhenHidden: false, minTextLength: 1, engineMode: 'cloud-first', ...over,
});

let n = 0;
/** A row both sites read: its text, its author, and the place a translation goes. */
function line(text: string, user = 'ana') {
  const row = document.createElement('div');
  row.className = 'chat-line__message';
  row.setAttribute('data-index', String(n));
  row.setAttribute('data-a-user', user);
  row.innerHTML =
    `<div class="w-full min-w-0 shrink-0"><button title="${user}">${user}</button>` +
    '<span class="font-normal" data-a-target="chat-message-text"></span></div>';
  row.querySelector('span')!.textContent = text;
  document.body.appendChild(row);
  return { rowElement: row, injectionTarget: row.firstElementChild!, id: `f${n++}`, text, channel: 'chan', username: user, isBot: false };
}
const shown = (m: { rowElement: Element }) => (m.rowElement as HTMLElement).style.display !== 'none';
const answer = (detectedLang: string, provider = 'google') =>
  sendMock.mockResolvedValue({ type: 'translate.result', payload: { ok: true, result: { translatedText: 'une traduction', detectedLang, provider } } });
const asked = () => sendMock.mock.calls.filter((c) => c[0]?.type === 'translate').length;
const reason = () => vi.mocked(markSkipped).mock.calls.at(-1)?.[1];

/** The browser's own detector, which answers where our tables do not. */
const browserSays = (language: string) =>
  vi.stubGlobal('chrome', { i18n: { detectLanguage: async () => ({ isReliable: true, languages: [{ language, percentage: 99 }] }), getMessage: () => '', getUILanguage: () => 'en' } });
afterEach(() => vi.unstubAllGlobals());

beforeEach(() => {
  document.body.innerHTML = '';
  localPresent = false;
  remembered = undefined;
  sendMock.mockReset();
  vi.mocked(inject).mockClear();
  vi.mocked(markSkipped).mockClear();
  vi.mocked(showLangBlocked).mockClear();
  memSet.mockClear();
  answer('es');
});

// The options page says so under the switch.
describe('"Skip messages already in target language", off', () => {
  it('still leaves a line clearly in the language read, and shows the answer for a doubtful one', async () => {
    const p = new TranslationPipeline(settings({ targetLang: 'ja', ignoreEnglish: false }));
    await p.onDomMessage(line('これはテストメッセージです'));
    expect(asked()).toBe(0);
    answer('ja');
    for (const ignoreEnglish of [false, true]) {
      vi.mocked(inject).mockClear();
      await new TranslationPipeline(settings({ targetLang: 'ja', ignoreEnglish })).onDomMessage(line('arigatou gozaimashita minna'));
      await flush();
      expect(vi.mocked(inject).mock.calls.length, String(ignoreEnglish)).toBe(ignoreEnglish ? 0 : 1);
    }
  });
});

describe('hiding the messages of blocked users', () => {
  const off = settings({ blacklistUsers: ['eve'] });
  const on = { ...off, hideBlockedUsers: true };

  it('leaves them on screen until the option is on', async () => {
    const m = line('hola a todos', 'eve');
    await new TranslationPipeline(off).onDomMessage(m);
    expect(shown(m)).toBe(true);
    expect(asked()).toBe(0);
  });

  it('hides a new line, and shows the row again once it carries someone else', async () => {
    const p = new TranslationPipeline(on);
    const m = line('hola a todos', 'eve');
    await p.onDomMessage(m);
    expect(shown(m)).toBe(false);
    await p.onDomMessage({ ...m, username: 'ana' });
    expect(shown(m)).toBe(true);
  });

  it('hides what is on screen when turned on, and gives it all back when turned off or paused', () => {
    const p = new TranslationPipeline(off);
    const eve = line('hola a todos', 'eve');
    const ana = line('hola a todos', 'ana');
    document.body.insertAdjacentHTML('beforeend', '<div class="kt-kept" data-kt-kept="gone" data-kt-kept-by="eve"><span class="kt-kept-text">adios</span></div>');
    const kept = document.querySelector<HTMLElement>('.kt-kept')!;
    const seen = () => [shown(eve), shown(ana), kept.style.display !== 'none'];
    p.updateSettings(on);
    expect(seen()).toEqual([false, true, false]);
    p.updateSettings({ ...on, enabled: false });
    expect(seen()).toEqual([true, true, true]);
    p.updateSettings(on);
    p.updateSettings({ ...on, blacklistUsers: ['ana'] });
    expect(seen()).toEqual([true, false, true]);
    p.updateSettings(off);
    expect(seen()).toEqual([true, true, true]);
  });

  it('hides a row without words too, and leaves a deleted line as it was', () => {
    const p = new TranslationPipeline(on);
    const emote = line('', 'eve').rowElement as HTMLElement;
    p.onWordlessRow(emote, false);
    expect(emote.style.display).toBe('none');
    const recycled = line('', 'ana').rowElement as HTMLElement;
    recycled.style.display = 'none';
    p.onWordlessRow(recycled, false);
    expect(recycled.style.display).toBe('');
  });

  it('shows the deleted line of someone else on a row hidden before, not of the one it was hidden for', async () => {
    const p = new TranslationPipeline({ ...on, blockedKeywords: ['spam'] });
    const m = line('hola a todos', 'eve');
    const row = m.rowElement as HTMLElement;
    const carry = (user: string) => {
      row.setAttribute('data-a-user', user);
      row.querySelector('button')!.title = row.querySelector('button')!.textContent = user;
      row.querySelector('span')!.textContent = '';
      p.onWordlessRow(row, true);
    };
    await p.onDomMessage(m);
    expect(shown(m)).toBe(false);
    carry('ana');
    expect(shown(m)).toBe(true);
    // Hidden for a word, then deleted: the word can no longer be read, the line stays hidden.
    const spam = line('spam aqui', 'bea');
    await p.onDomMessage(spam);
    spam.rowElement.querySelector('span')!.textContent = '';
    p.onWordlessRow(spam.rowElement, true);
    expect(shown(spam)).toBe(false);
  });
});

describe('hiding a message for the name of an emote', () => {
  /** An emote as both sites draw one, inside the words of the message. */
  const withEmote = (text: string, name = 'KEKW', user = 'ana') => {
    const m = line(text, user);
    const words = m.rowElement.querySelector('span')!;
    const body = document.createElement('span');
    body.className = 'font-normal';
    body.setAttribute('data-a-target', 'chat-line-message-body');
    words.replaceWith(body);
    words.className = '';
    body.append(...(text ? [words] : []));
    body.insertAdjacentHTML('beforeend', `<img class="chat-image" alt="${name}">`);
    return m;
  };
  const on = settings({ blockedKeywords: ['kekw'] });

  it('hides a new message, with words around the emote or none', async () => {
    const p = new TranslationPipeline(on);
    const words = withEmote('hola a todos');
    await p.onDomMessage(words);
    expect(shown(words)).toBe(false);
    expect(asked()).toBe(0);
    const alone = withEmote('');
    p.onWordlessRow(alone.rowElement, false);
    expect(shown(alone)).toBe(false);
  });

  it('moves the deleted message kept under a line that an emote drawn later hides', () => {
    const above = line('buenas a todos');
    const m = withEmote('hola a todos');
    pickInjectionTarget(m.rowElement).insertAdjacentHTML('beforeend', '<div class="kt-kept" data-kt-kept="gone"><span class="kt-kept-text">adios</span></div>');
    new TranslationPipeline(on).onWordlessRow(m.rowElement, false);
    expect(shown(m)).toBe(false);
    expect(above.rowElement.querySelector('.kt-kept')).not.toBeNull();
  });

  it('hides those on screen when the name is added, and gives them back when it goes', () => {
    const p = new TranslationPipeline(settings({}));
    const rows = [withEmote('hola a todos'), withEmote(''), withEmote('hola', 'peepoKEKW'), line('hola a todos')];
    p.updateSettings(on);
    expect(rows.map(shown)).toEqual([false, false, true, true]);
    p.updateSettings({ ...on, blockedKeywords: ['kek*'] });
    expect(rows.map(shown)).toEqual([false, false, true, true]);
    p.updateSettings(settings({}));
    expect(rows.map(shown)).toEqual([true, true, true, true]);
  });

  it('does not take the picture of a badge for an emote', () => {
    const p = new TranslationPipeline(settings({}));
    const m = line('hola a todos');
    m.rowElement.querySelector('button')!.insertAdjacentHTML('afterbegin', '<img alt="Moderator">');
    p.updateSettings(settings({ blockedKeywords: ['moderator'] }));
    expect(shown(m)).toBe(true);
  });
});

describe('a filter changed while an answer is on its way', () => {
  const pending = async (before: Partial<Settings>, after: Partial<Settings>, result: object) => {
    let land: (r: unknown) => void = () => undefined;
    sendMock.mockImplementation(() => new Promise((r) => (land = r)));
    const p = new TranslationPipeline(settings(before));
    const m = line('hola a todos amigos', 'eve');
    await p.onDomMessage(m);
    await flush();
    expect(asked()).toBe(1);
    p.updateSettings(settings(after));
    land({ type: 'translate.result', payload: result });
    await flush();
    return m;
  };
  const good = { ok: true, result: { translatedText: 'bonjour à tous', detectedLang: 'es', provider: 'google' } };

  it.each([
    ['a blocked user', { blacklistUsers: ['eve'] }],
    ['a blocked channel', { blacklistChannels: ['chan'] }],
    ['a longer minimum', { minTextLength: 50 }],
    ['the languages let through', { sourceLangAllowlist: ['ja'] }],
  ])('does not draw it: %s', async (_name, after) => {
    await pending({}, after, good);
    expect(inject).not.toHaveBeenCalled();
  });

  it('puts no error on the line either', async () => {
    const m = await pending({}, { blacklistUsers: ['eve'] }, { ok: false, error: { code: 'network', message: '' } });
    expect(m.injectionTarget.querySelector('.kt-error')).toBeNull();
  });

  it('sends nothing for a line whose language was still being looked up', async () => {
    let name: (r: unknown) => void = () => undefined;
    vi.stubGlobal('chrome', { i18n: { detectLanguage: () => new Promise((r) => (name = r)), getMessage: () => '', getUILanguage: () => 'en' } });
    const p = new TranslationPipeline(settings({}));
    const done = p.onDomMessage(line('Ele pediu desculpas por estar atrasado', 'eve'));
    p.updateSettings(settings({ blacklistUsers: ['eve'] }));
    vi.mocked(markSkipped).mockClear();
    await flush();
    name({ isReliable: true, languages: [{ language: 'pt', percentage: 99 }] });
    await done;
    await flush();
    expect(asked()).toBe(0);
    // Nor does it wipe the reason the line got when it was read again.
    expect(markSkipped).not.toHaveBeenCalled();
  });

  it('sends nothing either for a line the model on the device was working on', async () => {
    localPresent = true;
    const { localEngine } = await import('./localEngine');
    let fail: (e: Error) => void = () => undefined;
    const model = vi.spyOn(localEngine, 'translate').mockImplementationOnce(() => new Promise((_ok, no) => (fail = no)));
    const p = new TranslationPipeline(settings({ engineMode: 'local-first', localEnabled: true }));
    const done = p.onDomMessage(line('これはテストメッセージです', 'eve'));
    await flush();
    expect(model).toHaveBeenCalled();
    p.updateSettings(settings({ engineMode: 'local-first', localEnabled: true, blacklistUsers: ['eve'] }));
    fail(new Error('gone'));
    await done;
    await flush();
    expect(asked()).toBe(0);
  });

  it.each([
    ['the glossary', { glossary: ['bonjour -> salut'] }, 'salut à tous'],
    ['its author, now blocked', { blacklistUsers: ['eve'] }, undefined],
  ])('still translates a deleted line kept on screen, unless the filter is about it: %s', async (_name, after, expected) => {
    let land: (r: unknown) => void = () => undefined;
    sendMock.mockImplementation(() => new Promise((r) => (land = r)));
    const p = new TranslationPipeline(settings({}));
    const m = line('hola a todos amigos', 'eve');
    const kept = new KeptLines();
    kept.setEnabled(true);
    kept.remember(m.rowElement, m.injectionTarget, m.text, m.username);
    await p.onDomMessage(m);
    await flush();
    kept.keepHere(m.rowElement, m.injectionTarget, 'eve');
    m.rowElement.querySelector('span[data-a-target]')!.textContent = '';
    p.updateSettings(settings(after));
    land({ type: 'translate.result', payload: good });
    await flush();
    expect(m.injectionTarget.querySelector('.kt-kept-tr')?.textContent).toBe(expected);
  });

  it('draws it when only something else changed', async () => {
    await pending({ blacklistUsers: ['bob'] }, { blacklistUsers: ['bob'], showSourceBadge: false }, good);
    expect(inject).toHaveBeenCalledTimes(1);
  });
});

describe('a line asked a second time, then read again', () => {
  it('does not send the second question again', async () => {
    // The engine hands the line back: the flattened one is asked past every cache.
    sendMock.mockImplementation(async (m: { payload: { text: string } }) => ({
      type: 'translate.result',
      payload: { ok: true, result: { translatedText: m.payload.text, detectedLang: 'es', provider: 'google' } },
    }));
    const p = new TranslationPipeline(settings({}));
    const m = line('muuuuy biennnn amigo');
    const past = () => sendMock.mock.calls.filter((c) => c[0]?.payload?.noCache).length;
    await p.onDomMessage(m);
    await flush();
    await flush();
    expect(past()).toBe(1);
    p.updateSettings(settings({ glossary: ['a -> b'] }));
    await p.onDomMessage({ ...m });
    await flush();
    await flush();
    expect(past()).toBe(1);
  });

  it('asks no second question that would say the opposite', async () => {
    sendMock.mockImplementation(async (m: { payload: { text: string } }) => ({
      type: 'translate.result',
      payload: { ok: true, result: { translatedText: m.payload.text, detectedLang: 'es', provider: 'google' } },
    }));
    await new TranslationPipeline(settings({})).onDomMessage(line('nooo se me ha cortado el wifi'));
    await flush();
    await flush();
    expect(sendMock.mock.calls.map((c) => c[0]?.payload?.text).filter(Boolean)).toEqual(['nooo se me ha cortado el wifi']);
    expect(inject).not.toHaveBeenCalled();
  });
});

describe('languages already read', () => {
  it('leaves a line it is sure of before any request', async () => {
    await new TranslationPipeline(settings({ readLangs: ['ja'] })).onDomMessage(line('これはテストメッセージです'));
    await flush();
    expect(asked()).toBe(0);
    expect(reason()).toBe('you already read its language');
  });

  it('asks the service about a line whose language is only guessed, and follows its answer', async () => {
    const text = 'Ele pediu desculpas por estar atrasado';
    expect([detectLanguage(text), confidentLanguage(text)]).toEqual(['pt', undefined]);
    const p = new TranslationPipeline(settings({ readLangs: ['pt'] }));
    answer('pt');
    await p.onDomMessage(line(text));
    await flush();
    expect(asked()).toBe(1);
    expect(inject).not.toHaveBeenCalled();
    expect(reason()).toBe('you already read its language');
    // The guess was wrong: the reader cannot read this one.
    answer('gl');
    await p.onDomMessage(line(text, 'bea'));
    await flush();
    expect(inject).toHaveBeenCalledTimes(1);
  });

  it('asks the service rather than the model on the device, which cannot say what language it was', async () => {
    // Our tables do not name this line, the browser calls it English: a guess the model is told.
    browserSays('en');
    localPresent = true;
    answer('en');
    const onDevice = (readLangs: string[]) => new TranslationPipeline(settings({ readLangs, engineMode: 'local-first', localEnabled: true }));
    await onDevice(['en']).onDomMessage(line('insane aim'));
    await flush();
    expect(asked()).toBe(1);
    expect(inject).not.toHaveBeenCalled();
    // Nothing ticked: the model takes it, as before.
    await onDevice([]).onDomMessage(line('insane aim'));
    await flush();
    expect(asked()).toBe(1);
    expect(inject).toHaveBeenCalledTimes(1);
  });

  it('does not fall back on the model for such a guess when the service fails', async () => {
    browserSays('en');
    localPresent = true;
    sendMock.mockResolvedValue({ type: 'translate.result', payload: { ok: false, error: { code: 'x', message: 'x' } } });
    await new TranslationPipeline(settings({ readLangs: ['en'], localEnabled: true })).onDomMessage(line('insane aim'));
    await flush();
    expect(inject).not.toHaveBeenCalled();
    await new TranslationPipeline(settings({ localEnabled: true })).onDomMessage(line('insane aim'));
    await flush();
    expect(inject).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['zh-tw', '這個遊戲真的很好玩，謝謝大家'],
    ['yue', '今天去邊度食飯呀唔該晒你哋'],
  ])('knows a line in %s from the Chinese that is ticked, when the service only says zh', async (sure, text) => {
    expect(confidentLanguage(text)).toBe(sure);
    answer('zh', 'deepl');
    await new TranslationPipeline(settings({ readLangs: ['zh'] })).onDomMessage(line(text));
    await flush();
    expect(inject).toHaveBeenCalledTimes(1);
  });

  it.each(['yue', 'zh'])('does not take a line for Traditional on a Cantonese stream, when the service says %s', async (verdict) => {
    const p = new TranslationPipeline(settings({ readLangs: ['zh-tw'] }));
    answer('yue');
    for (let i = 0; i < 30; i++) await p.onDomMessage(line(`今天去邊度食飯呀唔該晒你哋${i}`, `u${i}`));
    await flush();
    vi.mocked(inject).mockClear();
    const text = '這個遊戲真的很好玩';
    expect(confidentLanguage(text)).toBe('zh-tw');
    answer(verdict, 'deepl');
    await p.onDomMessage(line(text));
    await flush();
    expect(inject).toHaveBeenCalledTimes(1);
  });

  it.each(['local-first', 'cloud-first'] as const)('does not hand the model a language only the stream suggests (%s)', async (engineMode) => {
    localPresent = true;
    const p = new TranslationPipeline(settings({ readLangs: ['ja'], engineMode, localEnabled: true }));
    for (let i = 0; i < 30; i++) await p.onDomMessage(line(`これはテストメッセージです${'ね'.repeat(i % 7)}${i}`));
    const han = '全員集合';
    expect(confidentLanguage(han)).toBeUndefined();
    if (engineMode === 'local-first') answer('ja');
    else sendMock.mockResolvedValue({ type: 'translate.result', payload: { ok: false, error: { code: 'x', message: 'x' } } });
    await p.onDomMessage(line(han));
    await flush();
    expect(asked()).toBe(1);
    expect(inject).not.toHaveBeenCalled();
  });

  it('translates everything else, and everything when nothing is ticked', async () => {
    await new TranslationPipeline(settings({ readLangs: ['ja'] })).onDomMessage(line('hola que tal estan todos'));
    await new TranslationPipeline(settings({})).onDomMessage(line('これはテストメッセージです'));
    await flush();
    expect(inject).toHaveBeenCalledTimes(2);
  });

  it('wins over the allowlist when a language is ticked in both', async () => {
    await new TranslationPipeline(settings({ readLangs: ['ja'], sourceLangAllowlist: ['ja'] })).onDomMessage(line('これはテストメッセージです'));
    expect(asked()).toBe(0);
  });
});

describe('the allowlist and a line no detector names', () => {
  const UNNAMED = 'wacho re piola';
  it('is translated when the service names an allowed language, or none', async () => {
    expect(detectLanguage(UNNAMED)).toBeUndefined();
    const p = new TranslationPipeline(settings({ sourceLangAllowlist: ['es'] }));
    await p.onDomMessage(line(UNNAMED, 'a'));
    answer('auto');
    await p.onDomMessage(line(UNNAMED, 'b'));
    await flush();
    expect(asked()).toBe(2);
    expect(inject).toHaveBeenCalledTimes(2);
  });

  it('is left when the service names a language outside the list, and the bar counts it', async () => {
    const p = new TranslationPipeline(settings({ sourceLangAllowlist: ['ja'] }));
    for (const user of ['a', 'b', 'c']) {
      await p.onDomMessage(line(UNNAMED, user));
      await flush();
    }
    expect(inject).not.toHaveBeenCalled();
    expect(reason()).toBe('its language is not on your allowed list');
    expect(p.langBlockedCount()).toBe(3);
  });

  it('keeps a line already found to be in the list, whatever neighbour the service takes it for', async () => {
    browserSays('es');
    answer('pt');
    await new TranslationPipeline(settings({ sourceLangAllowlist: ['es'] })).onDomMessage(line('wacho re copado'));
    await flush();
    expect(inject).toHaveBeenCalledTimes(1);
  });

  it('still judges the second answer of a line the chat moved to another row', async () => {
    const text = 'wachooooo re piolaaaaa';
    expect(detectLanguage(text)).toBeUndefined();
    const panel = document.createElement('div');
    panel.id = 'channel-chatroom';
    panel.className = 'chat-room__content';
    document.body.appendChild(panel);
    const p = new TranslationPipeline(settings({ sourceLangAllowlist: ['ja'] }));
    const pending: ((v: unknown) => void)[] = [];
    sendMock.mockImplementation(() => new Promise((r) => pending.push(r)));
    const says = (translatedText: string, detectedLang: string) =>
      pending.shift()!({ type: 'translate.result', payload: { ok: true, result: { translatedText, detectedLang, provider: 'google' } } });
    const first = line(text);
    await p.onDomMessage(first);
    first.rowElement.remove();
    panel.appendChild(line(text).rowElement);
    // Handed back as it was, so asked again flattened, from the row it moved to.
    says(text, 'auto');
    await flush();
    says('une traduction', 'es');
    await flush();
    expect(asked()).toBe(2);
    expect(inject).not.toHaveBeenCalled();
    expect(reason()).toBe('its language is not on your allowed list');
  });

  it('counts nothing for an answer that lands on another channel', async () => {
    const p = new TranslationPipeline(settings({ sourceLangAllowlist: ['ja'] }));
    const pending: ((v: unknown) => void)[] = [];
    sendMock.mockImplementation(() => new Promise((r) => pending.push(r)));
    for (const user of ['a', 'b', 'c']) await p.onDomMessage(line(UNNAMED, user));
    p.resetLangBlocked('other');
    for (const r of pending) r({ type: 'translate.result', payload: { ok: true, result: { translatedText: 'x', detectedLang: 'es', provider: 'google' } } });
    await flush();
    expect(p.langBlockedCount()).toBe(0);
  });

  it('is shown all the same when the reader asks for it by hand', async () => {
    const p = new TranslationPipeline(settings({ sourceLangAllowlist: ['es'] }));
    await p.onDomMessage(line(UNNAMED));
    await flush();
    const retry = vi.mocked(inject).mock.calls[0]![3];
    answer('it');
    retry!();
    await flush();
    expect(inject).toHaveBeenCalledTimes(2);
  });
});

// The service hands an imposed source back as its own answer, and the caches keep that echo.
describe('a language that was only suggested', () => {
  const HAN = '全員集合';
  type Asked = { type: string; payload: { sourceLangHint?: string; noCache?: boolean } };
  const service = (itself: string, cached = itself) =>
    sendMock.mockImplementation(async ({ payload }: Asked) => ({
      type: 'translate.result',
      payload: { ok: true, result: { translatedText: 'une traduction', detectedLang: payload.sourceLangHint ?? (payload.noCache ? itself : cached), provider: 'google' } },
    }));
  const japanese = async (p: TranslationPipeline) => {
    for (let i = 0; i < 30; i++) await p.onDomMessage(line(`これはテストメッセージです${i}`, `j${i}`));
    await flush();
    sendMock.mockClear();
    vi.mocked(inject).mockClear();
  };

  it('does not leave a Chinese line of a Japanese stream as Japanese already read', async () => {
    expect(confidentLanguage(HAN)).toBeUndefined();
    service('zh', 'ja');
    const p = new TranslationPipeline(settings({ readLangs: ['ja'] }));
    await japanese(p);
    await p.onDomMessage(line(HAN));
    await flush();
    expect(inject).toHaveBeenCalledTimes(1);
  });

  it('nor drops a Chinese line for an echo the caches kept from another channel', async () => {
    service('zh', 'ja');
    remembered = { translatedText: 'une traduction', detectedLang: 'ja', provider: 'google' };
    await new TranslationPipeline(settings({ sourceLangAllowlist: ['zh'] })).onDomMessage(line('集合'));
    await flush();
    expect(inject).toHaveBeenCalledTimes(1);
  });

  it.each([
    [{ readLangs: ['es'] }, 1],
    [{ sourceLangAllowlist: ['gl'] }, 1],
    [{ sourceLangAllowlist: ['es'] }, 1],
    [{ sourceLangAllowlist: ['ja'] }, 0],
  ])('judges a line asked again in the language of the channel on the first answer: %j', async (over, shownTimes) => {
    service('gl');
    const p = new TranslationPipeline(settings(over));
    p.setChannelLang('chan', 'es');
    await p.onDomMessage(line('wacho re piola'));
    await flush();
    expect(asked()).toBe(2);
    expect(inject).toHaveBeenCalledTimes(shownTimes);
  });

  it.each(['local-first', 'cloud-first', 'local-only'] as const)('is not given to the model when it is outside the allowlist (%s)', async (engineMode) => {
    localPresent = true;
    const p = new TranslationPipeline(settings({ sourceLangAllowlist: ['zh'], engineMode, localEnabled: true }));
    await japanese(p);
    sendMock.mockResolvedValue({ type: 'translate.result', payload: { ok: false, error: { code: 'x', message: 'x' } } });
    expect(detectLanguage('集合')).toBeUndefined();
    await p.onDomMessage(line('集合'));
    await flush();
    expect(asked()).toBe(engineMode === 'local-only' ? 0 : 1);
    expect(inject).not.toHaveBeenCalled();
  });

  it.each([{ readLangs: ['en'] }, { sourceLangAllowlist: ['es'] }])('does not bring back the answer a model gave before the lists changed: %j', async (over) => {
    remembered = { translatedText: 'vieille traduction', detectedLang: 'en', provider: 'local' };
    service('en');
    await new TranslationPipeline(settings(over)).onDomMessage(line('insane aim'));
    await flush();
    expect(asked()).toBe(1);
    expect(inject).not.toHaveBeenCalled();
  });
});

// A Chinese line no character names is asked past the caches only where an echo kept there could change what happens to it.
describe('a Chinese line and the tab memory', () => {
  const HAN = '集合';
  const google = (detectedLang: string, ownVerdict?: true) => ({ translatedText: 'une traduction', detectedLang, provider: 'google', ...(ownVerdict ? { ownVerdict } : {}) });
  const japanese = async (p: TranslationPipeline) => {
    for (let i = 0; i < 30; i++) await p.onDomMessage(line(`これはテストメッセージです${i}`, `j${i}`));
    await flush();
    sendMock.mockClear();
    vi.mocked(inject).mockClear();
    memSet.mockClear();
  };

  it.each([{ readLangs: ['en'] }, { sourceLangAllowlist: ['en', 'es'] }, { readLangs: ['ko'], sourceLangAllowlist: ['ko'] }])(
    'takes the answer it holds when the lists cannot act on Chinese or Japanese: %j',
    async (over) => {
      expect(confidentLanguage(HAN)).toBeUndefined();
      remembered = google('zh');
      await new TranslationPipeline(settings(over)).onDomMessage(line(HAN));
      await flush();
      expect(asked()).toBe(0);
    },
  );

  it.each([{ readLangs: ['ja'] }, { sourceLangAllowlist: ['zh'] }, { readLangs: ['yue'] }])('takes an answer the service gave with no language supposed: %j', async (over) => {
    remembered = google('zh', true);
    await new TranslationPipeline(settings(over)).onDomMessage(line(HAN));
    await flush();
    expect(asked()).toBe(0);
    expect(inject).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['an answer asked in a supposed language, or read from the worker\'s cache', google('ja')],
    ['a model\'s answer', { translatedText: 'une traduction', detectedLang: 'ja', provider: 'local' }],
  ])('asks again past %s where the lists act on Chinese or Japanese', async (_, held) => {
    remembered = held;
    await new TranslationPipeline(settings({ readLangs: ['ja'] })).onDomMessage(line(HAN));
    await flush();
    expect(asked()).toBe(1);
  });

  // Each repeat of 最高 went back to the service, and the channel's budget with it.
  describe('said again and again', () => {
    beforeEach(() => memSet.mockImplementation((_text: string, _target: string, entry: typeof remembered) => void (remembered = entry)));
    afterEach(() => void memSet.mockReset());
    const say = async (p: TranslationPipeline, times: number) => {
      for (let i = 0; i < times; i++) {
        await p.onDomMessage(line(HAN, `u${i}`));
        await flush();
      }
    };

    it('is asked once with the language the stream supposes', async () => {
      const p = new TranslationPipeline(settings({ sourceLangAllowlist: ['ja'] }));
      await japanese(p);
      remembered = undefined;
      answer('ja');
      await say(p, 4);
      expect(asked()).toBe(1);
      expect(sendMock.mock.calls[0]?.[0].payload.sourceLangHint).toBe('ja');
      expect(inject).toHaveBeenCalledTimes(4);
    });

    it.each([{ readLangs: ['ja'] }, { sourceLangAllowlist: ['zh'] }])('is asked once when the verdict leaves it: %j', async (over) => {
      const p = new TranslationPipeline(settings(over));
      await japanese(p);
      remembered = undefined;
      answer('ja');
      await say(p, 4);
      expect(asked()).toBe(1);
      expect(inject).not.toHaveBeenCalled();
    });

    it('is asked again once another language is supposed', async () => {
      remembered = { ...google('ja'), hint: 'ja' } as typeof remembered;
      await say(new TranslationPipeline(settings({ sourceLangAllowlist: ['ja'] })), 1);
      expect(asked()).toBe(1);
    });
  });

  it('marks only an answer the service gave with no source language and not from its cache', async () => {
    answer('zh');
    await new TranslationPipeline(settings({ readLangs: ['ko'] })).onDomMessage(line(HAN));
    await flush();
    expect(sendMock.mock.calls.at(-1)?.[0].payload).not.toHaveProperty('sourceLangHint');
    expect(memSet.mock.calls.at(-1)?.[2]).toMatchObject({ ownVerdict: true });
    sendMock.mockResolvedValue({ type: 'translate.result', payload: { ok: true, result: { ...google('zh'), cached: true } } });
    await new TranslationPipeline(settings({ readLangs: ['ko'] })).onDomMessage(line(HAN));
    await flush();
    expect(memSet.mock.calls.at(-1)?.[2]).not.toHaveProperty('ownVerdict');
    answer('ja');
    const p = new TranslationPipeline(settings({ readLangs: ['ko'] }));
    await japanese(p);
    await p.onDomMessage(line(HAN));
    await flush();
    expect(sendMock.mock.calls.at(-1)?.[0].payload.sourceLangHint).toBe('ja');
    expect(memSet.mock.calls.at(-1)?.[2]).not.toHaveProperty('ownVerdict');
    await p.onDomMessage(line('hola a todos amigos'));
    await flush();
    expect(memSet.mock.calls.at(-1)?.[2]).not.toHaveProperty('ownVerdict');
  });
});

// The phrase table answers without a service, so nothing named the language of a line no detector names
// ("hello", "sorry", "por favor"): the row says which one it is.
describe('a line the phrase table answers', () => {
  const table = (translatedText: string, detectedLang: string) =>
    sendMock.mockResolvedValue({ type: 'translate.result', payload: { ok: true, result: { translatedText, detectedLang, provider: 'local' } } });

  it.each(['en', 'auto'])('leaves "hello" for a reader of English, the row saying so when the worker says %s', async (said) => {
    expect(confidentLanguage('hello')).toBeUndefined();
    table('こんにちは', said);
    await new TranslationPipeline(settings({ targetLang: 'ja', readLangs: ['en'] })).onDomMessage(line('hello'));
    await flush();
    expect(asked()).toBe(1);
    expect(inject).not.toHaveBeenCalled();
    expect(reason()).toMatch(/already read/);
  });

  it('leaves "sorry" and "tchau" outside the languages let through', async () => {
    const p = new TranslationPipeline(settings({ targetLang: 'ja', sourceLangAllowlist: ['fr'] }));
    table('ごめんなさい', 'en');
    await p.onDomMessage(line('sorry'));
    table('さようなら', 'pt');
    await p.onDomMessage(line('tchau'));
    await flush();
    expect(asked()).toBe(2);
    expect(inject).not.toHaveBeenCalled();
  });

  it('shows them where the lists allow their language', async () => {
    table('こんにちは', 'en');
    await new TranslationPipeline(settings({ targetLang: 'ja', readLangs: ['fr'], sourceLangAllowlist: ['en'] })).onDomMessage(line('hello'));
    await flush();
    expect(inject).toHaveBeenCalledTimes(1);
  });

  it('does not doubt the row and ask the channel again in its language', async () => {
    table('さようなら', 'pt');
    const p = new TranslationPipeline(settings({ targetLang: 'ja', readLangs: ['pt'] }));
    p.setChannelLang('chan', 'es');
    await p.onDomMessage(line('tchau'));
    await flush();
    expect(asked()).toBe(1);
    expect(inject).not.toHaveBeenCalled();
    expect(reason()).toMatch(/already read/);
  });

  // The classifier alone called it Turkish, which let it through a list of Turkish only.
  it('drops by the allowlist a lone word whose row is in another language', async () => {
    expect(detectLanguage('yatta')).toBeUndefined();
    table('やった', 'ja');
    await new TranslationPipeline(settings({ targetLang: 'ko', sourceLangAllowlist: ['tr'] })).onDomMessage(line('yatta'));
    await flush();
    expect(inject).not.toHaveBeenCalled();
  });

  it('shows the kana of a Japanese word typed in Latin letters to a reader of Japanese', async () => {
    table('ありがとう', 'auto');
    await new TranslationPipeline(settings({ targetLang: 'ja', readLangs: ['ja'] })).onDomMessage(line('arigatou'));
    await flush();
    expect(inject).toHaveBeenCalledTimes(1);
  });

  it('leaves that word where the allowlist does not let Japanese through', async () => {
    table('ありがとう', 'auto');
    await new TranslationPipeline(settings({ targetLang: 'ja', sourceLangAllowlist: ['en'] })).onDomMessage(line('sugoi'));
    await flush();
    expect(asked()).toBe(1);
    expect(inject).not.toHaveBeenCalled();
  });

  it('shows a row shared by several languages as before', async () => {
    table('やあ', 'auto');
    await new TranslationPipeline(settings({ targetLang: 'ja', readLangs: ['fr'] })).onDomMessage(line('salut'));
    await flush();
    expect(inject).toHaveBeenCalledTimes(1);
  });
});

describe('a line armed for hover', () => {
  const hover = (over: Partial<Settings> = {}) => settings({ displayStyle: 'hover', ...over });
  const rest = async (m: { injectionTarget: Element }) => {
    m.injectionTarget.dispatchEvent(new Event('mouseenter'));
    await new Promise((r) => setTimeout(r, 250));
  };

  it('asks nothing while translation is off, and is still armed once it is back on', async () => {
    const p = new TranslationPipeline(hover());
    const m = line('mañana jugamos otra vez');
    await p.onDomMessage(m);
    p.updateSettings(hover({ enabled: false }));
    await rest(m);
    expect(asked()).toBe(0);
    p.updateSettings(hover());
    await rest(m);
    expect(asked()).toBe(1);
  });
});

describe('a line the site draws again while its answer is on the way', () => {
  it('gets it, though its first word holds a character nobody sees', async () => {
    document.body.innerHTML = '<div id="channel-chatroom" class="chat-room__content"></div>';
    const panel = document.querySelector(CHAT_PANEL_SELECTOR)!;
    const first = line('ma\u200Bñana jugamos otra vez');
    panel.append(first.rowElement);
    let give!: (v: unknown) => void;
    sendMock.mockReturnValue(new Promise((r) => (give = r)));
    await new TranslationPipeline(settings({})).onDomMessage({ ...first, text: 'mañana jugamos otra vez' });
    first.rowElement.remove();
    const again = line('ma\u200Bñana jugamos otra vez');
    panel.append(again.rowElement);
    give({ type: 'translate.result', payload: { ok: true, result: { translatedText: 'demain on rejoue', detectedLang: 'es', provider: 'google' } } });
    await flush();
    expect(vi.mocked(inject).mock.calls.map((c) => c[0])).toEqual([pickInjectionTarget(again.rowElement)]);
  });
});

describe('"jaja" at the edge of a line', () => {
  const read = async (text: string, channel: string | undefined, targetLang: string) => {
    const p = new TranslationPipeline(settings({ targetLang }));
    if (channel) p.setChannelLang('chan', channel);
    await p.onDomMessage(line(text));
    await flush();
    return sendMock.mock.calls.map((c) => c[0]).filter((m) => m?.type === 'translate').map((m) => m.payload);
  };

  it.each([['niezłe jaja', 'pl', 'pl'], ['jaja schon gut', 'de', 'de'], ['ale jaja', 'pl', undefined]])('goes out in "%s", under the language of the line', async (text, channel, hint) =>
    expect((await read(text, channel, 'fr'))[0]).toMatchObject({ text, ...(hint && { sourceLangHint: hint }) }));
  it('is cut in Spanish, where it is a laugh', async () => expect((await read('buena jaja', 'es', 'fr'))[0].text).toBe('buena'));
  it.each([['gg jaja', 'es'], ['jaja genau', 'de'], ['niezłe jaja', 'pl']])('costs no request to a reader of the language: %s', async (text, lang) => expect(await read(text, lang, lang)).toHaveLength(0));
});

describe('the retry button', () => {
  it('leaves the translation in place when translation was turned off', async () => {
    const m = line('mañana jugamos otra vez');
    await new TranslationPipeline(settings({})).onDomMessage(m);
    await flush();
    const kept = document.createElement('div');
    kept.className = 'kt-translation';
    m.injectionTarget.appendChild(kept);
    sendMock.mockResolvedValue({ type: 'translate.result', payload: { ok: false, error: { code: 'disabled', message: 'Extension disabled' } } });
    vi.mocked(inject).mock.calls.at(-1)![3]!();
    await flush();
    expect(kept.isConnected).toBe(true);
    expect(m.injectionTarget.querySelector('.kt-error, .kt-loading')).toBeNull();
  });
});

describe('a row hidden for a blocked word', () => {
  it('does not keep the reason of the message it held before', async () => {
    const m = line('hola a todos');
    m.injectionTarget.setAttribute('title', 'of the message before');
    vi.mocked(markSkipped).mockImplementation((el, why) => (why ? el.setAttribute('title', why) : el.removeAttribute('title')));
    await new TranslationPipeline(settings({ blockedKeywords: ['hola'] })).onDomMessage(m);
    expect(shown(m)).toBe(false);
    expect(m.injectionTarget.hasAttribute('title')).toBe(false);
  });
});

describe('a lone word the classifier only guesses', () => {
  const read = async (word: string, channel: string | undefined, over: Partial<Settings>) => {
    const p = new TranslationPipeline(settings(over));
    if (channel) p.setChannelLang('chan', channel);
    await p.onDomMessage(line(word));
    await flush();
    return asked();
  };

  it.each([['dommage', 'fr'], ['incroyable', 'fr'], ['dobrze', 'pl'], ['dobranoc', 'pl'], ['harika', 'tr'], ['gezellig', 'nl'], ['Vamos!!', 'pt-br']])(
    'asks nothing for "%s" when the channel and the reader are in the guessed language too',
    async (word, lang) => {
      expect(await read(word, lang, { targetLang: lang })).toBe(0);
      expect(reason()).toMatch(/already in your language/);
    },
  );
  it('asks nothing either when it is a language the reader already reads', async () => {
    expect(await read('dommage', 'fr', { targetLang: 'en', readLangs: ['fr'] })).toBe(0);
    expect(reason()).toMatch(/already read/);
  });
  it.each([
    ['another reader', 'dommage', 'fr', 'en'],
    ['another channel', 'dommage', 'en', 'fr'],
    ['a channel nobody named', 'dommage', undefined, 'fr'],
    ['another guess', 'hola', 'es', 'es'],
  ])('still asks for %s', async (_, word, channel, target) => expect(await read(word, channel, { targetLang: target })).toBeGreaterThan(0));
});
