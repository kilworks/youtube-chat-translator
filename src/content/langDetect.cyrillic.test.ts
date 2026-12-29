import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Everyday Russian words that a neighbour writes too. Invented lines.
const { sendMock } = vi.hoisted(() => ({ sendMock: vi.fn() }));
vi.mock('~/shared/messages', () => ({ send: sendMock }));
vi.mock('./injector', async (original) => ({ ...(await original<object>()), inject: vi.fn(), markSkipped: vi.fn(), showLangBlocked: vi.fn() }));
vi.mock('./memcache', () => ({ memCache: { get: () => undefined, set: vi.fn() } }));

import { inject } from './injector';
import { confidentLanguage, detectLanguage } from './langDetect';
import { shouldDropBySourceLang } from './filters';
import { TranslationPipeline } from './pipeline';
import { defaultSettings } from '~/shared/settings';

const SHARED = ['да', 'Да!', 'да да', 'ок', 'топ', 'топ 😂', 'го', 'чо', 'ясно', 'прив', 'да топ', 'ок ясно', 'да не', 'че', 'но', 'точно', 'мид', 'клатч', 'слив', 'катку', 'да, да, да', '@viewer ок'];
const only = (lang: string) => ({ ...defaultSettings(), sourceLangAllowlist: [lang] });

describe('a shared Cyrillic word the classifier takes for Bulgarian or Ukrainian', () => {
  it.each(SHARED)('is not named: "%s"', (text) => {
    expect(confidentLanguage(text)).toBeUndefined();
    expect(detectLanguage(text)).toBeUndefined();
    expect(shouldDropBySourceLang(detectLanguage(text), only('ru'))).toBeUndefined();
  });

  it('is still named when its words or letters prove the language', () => {
    expect(confidentLanguage('много добре')).toBe('bg');
    expect(confidentLanguage('къде си')).toBe('bg');
    expect(confidentLanguage('привіт')).toBe('uk');
    expect(confidentLanguage('дуже круто')).toBe('uk');
  });

  it('is still Russian when the classifier says so', () => {
    for (const text of ['спс', 'круто', 'ну да', 'привет']) expect(confidentLanguage(text), text).toBe('ru');
  });
});

describe('a shared Cyrillic word the service takes for a neighbour', () => {
  let n = 0;
  function line(text: string) {
    const row = document.createElement('div');
    row.className = 'chat-line__message';
    row.setAttribute('data-index', String(n));
    row.setAttribute('data-a-user', `u${n}`);
    row.innerHTML = '<div class="w-full min-w-0 shrink-0"><span class="font-normal" data-a-target="chat-message-text"></span></div>';
    row.querySelector('span')!.textContent = text;
    document.body.appendChild(row);
    return { rowElement: row, injectionTarget: row.firstElementChild!, id: `c${n}`, text, channel: 'chan', username: `u${n++}`, isBot: false };
  }
  const read = async (lang: string, text: string, said: string) => {
    sendMock.mockResolvedValue({ type: 'translate.result', payload: { ok: true, result: { translatedText: 'oui', detectedLang: said, provider: 'google' } } });
    const p = new TranslationPipeline({ ...only(lang), enabled: true, targetLang: 'fr', pauseWhenHidden: false, minTextLength: 1, engineMode: 'cloud-first' });
    await p.onDomMessage(line(text));
    await new Promise((resolve) => setTimeout(resolve, 0));
    return vi.mocked(inject).mock.calls.length;
  };
  beforeEach(() => {
    document.body.innerHTML = '';
    vi.mocked(inject).mockClear();
    sendMock.mockReset();
  });
  afterEach(() => vi.mocked(inject).mockClear());

  // What Google answered for these words on their own.
  it.each([['да', 'mk'], ['ок', 'ky'], ['топ', 'kk'], ['чо', 'tg'], ['прив', 'uk']])('is shown to a reader who allows Russian: "%s" read as %s', async (text, said) => {
    expect(await read('ru', text, said)).toBe(1);
  });

  it('is still left out by a list without a Cyrillic language', async () => {
    expect(await read('es', 'топ', 'kk')).toBe(0);
  });

  it('leaves a line with any other word to the verdict', async () => {
    expect(await read('ru', 'топ стрим', 'kk')).toBe(0);
  });
});
