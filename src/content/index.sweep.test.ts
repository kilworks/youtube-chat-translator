import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultSettings, type Settings } from '~/shared/settings';
import { youtubeChat, messageRow } from './youtubeFixtures';

/** The real pipeline under the sweeps of index.ts, with a worker that answers after `answerMs`. */
const ANSWER_MS = 900;
let answerMs = ANSWER_MS;
/** How long the worker takes to name a language: long when it wakes up and loads its model. */
let lidMs = 0;
/** What the service answers instead of a translation, at once. */
let refused: Record<string, string> = {};
/** Lines the service hands back as they are. */
let echoed: string[] = [];
let asked: string[] = [];
let targets: string[] = [];
let lidAsked: string[] = [];
let announce: (s: Settings) => void = () => undefined;
const settings = (): Settings => ({ ...defaultSettings(), enabled: true, targetLang: 'fr' });

vi.mock('~/shared/messages', async (orig) => ({
  ...(await orig<object>()),
  send: (m: { type: string; text?: string; payload?: { text: string; targetLang: string } }) => {
    if (m.type === 'lid.detect') {
      lidAsked.push(m.text!);
      return new Promise((ok) => setTimeout(() => ok({ type: 'lid.result', payload: undefined }), lidMs));
    }
    if (m.type !== 'translate') return Promise.resolve({ type: 'ack' });
    const text = m.payload!.text;
    asked.push(text);
    targets.push(m.payload!.targetLang);
    if (refused[text]) return Promise.resolve({ type: 'translate.result', payload: { ok: false, error: { code: refused[text], message: '' } } });
    return new Promise((ok) =>
      setTimeout(() => ok({ type: 'translate.result', payload: { ok: true, result: { messageId: 'dom', translatedText: echoed.includes(text) ? text : `T:${text}`, detectedLang: 'es', provider: 'google', cached: false } } }), answerMs),
    );
  },
}));
vi.mock('~/shared/settingsClient', () => ({
  fetchSettings: () => Promise.resolve(settings()),
  patchSettings: () => Promise.resolve(defaultSettings()),
  watchSettings: (cb: (s: Settings) => void) => {
    announce = cb;
    return () => undefined;
  },
}));

const row = (text: string, i: number): string => messageRow(text, `viewer${i}`);
const list = (): Element => document.querySelector('yt-live-chat-item-list-renderer #items')!;
const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

async function open(slug: string, ...lines: string[]): Promise<void> {
  vi.stubGlobal('chrome', { runtime: { id: 'kt', sendMessage: () => undefined, onMessage: { addListener: () => undefined }, getURL: (p: string) => p } });
  history.replaceState(null, '', `/live_chat?is_popout=1&v=${slug}`);
  document.body.innerHTML = youtubeChat(lines.map(row).join(''));
  vi.resetModules();
  await import('./index');
  await wait(50);
}

afterEach(() => {
  // The next copy of the script takes the page from this one.
  document.documentElement.removeAttribute('data-kt-instance');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  asked = [];
  targets = [];
  lidAsked = [];
  answerMs = ANSWER_MS;
  lidMs = 0;
  refused = {};
  echoed = [];
  history.replaceState(null, '', '/');
});

describe('the scroll-stop sweep on a chat that follows its newest line', () => {
  // The site's own scroll to a new line is a scroll like any other, and the sweep that follows it
  // took a line still waiting for its answer (no "…" before a second) for one left alone.
  it('asks once for a line whose answer is slow', async () => {
    await open('kt_swep9301', 'hola amigo que tal estas');
    list().dispatchEvent(new Event('scroll'));
    await wait(2000);
    expect(asked).toEqual(['hola amigo que tal estas']);
  });

  it('asks once for a line whose language is slow to come', async () => {
    lidMs = 1500;
    await open('kt_swep9302', 'zorblax vendo karmitsa plonk');
    list().dispatchEvent(new Event('scroll'));
    await wait(1800);
    expect(asked).toEqual(['zorblax vendo karmitsa plonk']);
  });

  it('asks once for a stretched line while its flat form is read', async () => {
    echoed = ['zorblax vendooooo karmitsa plonk'];
    await open('kt_swep9303', 'zorblax vendooooo karmitsa plonk');
    lidMs = 900;
    await wait(250);
    list().dispatchEvent(new Event('scroll'));
    await vi.waitFor(() => expect(asked).toContain('zorblax vendo karmitsa plonk'), 5000);
    expect(asked).toEqual(['zorblax vendooooo karmitsa plonk', 'zorblax vendo karmitsa plonk']);
  });

  it('does not ask the flat form in a language left meanwhile', async () => {
    echoed = ['zorblax vendooooo karmitsa plonk'];
    await open('kt_swep9304', 'zorblax vendooooo karmitsa plonk');
    lidMs = 900;
    await vi.waitFor(() => expect(lidAsked).toContain('zorblax vendo karmitsa plonk'), 5000);
    announce({ ...settings(), targetLang: 'de' });
    await vi.waitFor(() => expect(asked).toContain('zorblax vendo karmitsa plonk'), 5000);
    await wait(100);
    expect(targets).toEqual(['fr', 'de', 'de']);
  });
});

describe('a line asked again and refused while its first question is still out', () => {
  // The first answer is thrown away when it comes: it must not keep the line from the sweep until then.
  it.each([
    ['the reading language changed', () => announce({ ...settings(), targetLang: 'de' }), 'hola amigo que tal estas'],
    [
      'the row holds another message',
      () => {
        const words = [...list().querySelectorAll('*')].find((el) => el.children.length === 0 && el.textContent === 'hola amigo que tal estas')!;
        words.textContent = 'buenas noches a todos los amigos';
      },
      'buenas noches a todos los amigos',
    ],
  ])('is asked by the next sweep when %s', async (_, change, line) => {
    answerMs = 5000;
    await open('kt_swep9305', 'hola amigo que tal estas');
    refused = { [line]: 'saturated' };
    change();
    await vi.waitFor(() => expect(asked).toEqual(['hola amigo que tal estas', line]));
    await wait(50);
    refused = {};
    list().dispatchEvent(new Event('scroll'));
    // Before the first answer.
    await vi.waitFor(() => expect(asked).toEqual(['hola amigo que tal estas', line, line]), 3000);
  });
});

describe('"pause when hidden" turned off while the tab is hidden', () => {
  it('translates from then on, without waiting for the tab to be shown', async () => {
    await open('kt_swep9306', 'hola amigo que tal estas');
    await wait(1000);
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    announce({ ...settings(), pauseWhenHidden: false });
    await wait(50);
    list().insertAdjacentHTML('beforeend', row('buenas noches a todos los amigos', 1));
    await vi.waitFor(() => expect(asked).toContain('buenas noches a todos los amigos'));
  });

  it('translates the lines that were read and left alone meanwhile', async () => {
    await open('kt_swep9307', 'hola amigo que tal estas');
    announce({ ...settings(), pauseWhenHidden: false });
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    // Turned on in a tab already hidden: its lines are still read, and none is asked.
    announce(settings());
    list().insertAdjacentHTML('beforeend', row('buenas noches a todos los amigos', 1));
    await wait(100);
    expect(asked).toEqual(['hola amigo que tal estas']);
    announce({ ...settings(), pauseWhenHidden: false });
    await vi.waitFor(() => expect(asked).toContain('buenas noches a todos los amigos'));
  });
});
