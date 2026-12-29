import { beforeEach, describe, expect, it, vi } from 'vitest';

// "Translate slang": what leaves for the engine with the switch on and off, in every language that has a table.
const { sendMock } = vi.hoisted(() => ({ sendMock: vi.fn() }));
vi.mock('~/shared/messages', () => ({ send: sendMock }));
vi.mock('./injector', async (original) => ({ ...(await original<object>()), inject: vi.fn(), markSkipped: vi.fn() }));
vi.mock('./localEngine', () => ({ localEngine: { present: () => false, noteSeen: vi.fn(), isReady: () => false, translate: vi.fn() } }));

import { inject } from './injector';
import { memCache } from './memcache';
import { TranslationPipeline } from './pipeline';
import { defaultSettings, SettingsSchema, type Settings } from '~/shared/settings';

const flush = () => new Promise((done) => setTimeout(done, 0));
const settings = (translateSlang: boolean, targetLang = 'fr'): Settings => ({
  ...defaultSettings(), enabled: true, targetLang, pauseWhenHidden: false, minTextLength: 1, engineMode: 'cloud-first', translateSlang,
});

let n = 0;
/** A row both sites read. */
function line(text: string) {
  const row = document.createElement('div');
  row.className = 'chat-line__message';
  row.setAttribute('data-index', String(n));
  row.innerHTML = '<div class="w-full min-w-0 shrink-0"><button title="ana">ana</button><span class="font-normal" data-a-target="chat-message-text"></span></div>';
  row.querySelector('span')!.textContent = text;
  document.body.appendChild(row);
  return { rowElement: row, injectionTarget: row.firstElementChild!, id: `s${n++}`, text, channel: 'chan', username: `ana${n}`, isBot: false };
}
const sent = (): string[] => sendMock.mock.calls.filter(([m]) => m.type === 'translate').map(([m]) => m.payload.text);
const shown = (): string[] => vi.mocked(inject).mock.calls.map((c) => (c[1] as { translatedText: string }).translatedText);

beforeEach(() => {
  document.body.replaceChildren();
  memCache.clear();
  vi.mocked(inject).mockClear();
  sendMock.mockReset();
  sendMock.mockImplementation(async (m: { payload: { text: string } }) => ({
    type: 'translate.result',
    payload: { ok: true, result: { translatedText: `réponse à ${m.payload.text}`, detectedLang: 'auto', provider: 'google' } },
  }));
});

/** One line for each place that puts slang in plain words. */
const LINES: [language: string, typed: string, plain: string, target?: string][] = [
  ['English abbreviations', 'tysm for the sub', 'thank you so much for the subscription'],
  ['English slang', 'he is so cooked bro he got cooked', 'he is so doomed bro he got destroyed'],
  ['English alone', 'idgaf', "I don't give a fuck"],
  ['a French line', 'oh la vache', 'oh mon Dieu', 'en'],
  ['a Portuguese table', 'pqp você viu isso não acredito', 'puta que pariu você viu isso não acredito'],
  ['a Japanese line', 'おつです', 'お疲れ様です'],
  ['a Korean line', '킹받네', '열받네'],
  ['Korean initials', '다들 ㅎㅇ', '다들 안녕하세요'],
];

describe('"Translate slang"', () => {
  it.each(LINES)('%s: "%s" leaves as "%s" when on, as typed when off', async (_, typed, plain, target) => {
    await new TranslationPipeline(settings(true, target)).onDomMessage(line(typed));
    await flush();
    expect(sent()).toEqual([plain]);
    sendMock.mockClear();
    memCache.clear();
    await new TranslationPipeline(settings(false, target)).onDomMessage(line(typed));
    await flush();
    expect(sent()).toEqual([typed]);
  });

  it('off, still names the language, lowers capitals and keeps a link', async () => {
    const off = new TranslationPipeline(settings(false));
    await off.onDomMessage(line('idgaf'));
    expect(sendMock.mock.calls.find(([m]) => m.type === 'translate')![0].payload.sourceLangHint).toBe('en');
    sendMock.mockClear();
    await off.onDomMessage(line('WHAT ARE YOU DOING TONIGHT'));
    await off.onDomMessage(line('look at this https://example.com/a my friend'));
    await flush();
    expect(sent()).toEqual(['what are you doing tonight', expect.stringMatching(/^look at this ⟦\d+⟧ my friend$/u)]);
  });

  it('applies at once, and what was remembered in one state is never shown in the other', async () => {
    const p = new TranslationPipeline(settings(true));
    const ask = async (): Promise<string | undefined> => {
      vi.mocked(inject).mockClear();
      await p.onDomMessage(line('tysm for the sub'));
      await flush();
      return shown()[0];
    };
    const plain = 'réponse à thank you so much for the subscription';
    expect(await ask()).toBe(plain);
    p.updateSettings(settings(false));
    expect(await ask()).toBe('réponse à tysm for the sub');
    p.updateSettings(settings(true));
    expect(await ask()).toBe(plain);
    // Each was asked once: the third came from the memory of its own state.
    expect(sent()).toHaveLength(2);
  });

  it('drops an answer that was on its way when the switch moved', async () => {
    let reply!: () => void;
    const real = sendMock.getMockImplementation()!;
    sendMock.mockImplementation((m: { type: string }) => (m.type === 'translate' ? new Promise((done) => (reply = () => done(real(m)))) : real(m)));
    const p = new TranslationPipeline(settings(true));
    await p.onDomMessage(line('tysm for the sub'));
    p.updateSettings(settings(false));
    reply();
    await flush();
    expect(shown()).toEqual([]);
  });

  it('is on for a new install and for settings saved before it existed', () => {
    const { translateSlang, ...before } = defaultSettings();
    expect(translateSlang).toBe(true);
    expect(SettingsSchema.parse(before).translateSlang).toBe(true);
    expect(SettingsSchema.parse({ ...before, translateSlang: false }).translateSlang).toBe(false);
  });
});
