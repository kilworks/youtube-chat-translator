import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { defaultSettings, type Settings } from '~/shared/settings';
import { findAllRows } from './selectors';
import { emoji, messageRow, youtubeChat } from './youtubeFixtures';

/** A filter changed in the options follows on the messages already on screen, both ways, with the real pipeline. */
let apply: (next: Settings) => void = () => undefined;
const base: Settings = { ...defaultSettings(), enabled: true, targetLang: 'fr', engineMode: 'cloud-first', minTextLength: 1 };
vi.mock('~/shared/settingsClient', () => ({
  fetchSettings: () => Promise.resolve(base),
  patchSettings: () => Promise.resolve(base),
  watchSettings: (cb: (next: Settings) => void) => {
    apply = cb;
    return () => undefined;
  },
}));

const { counted } = vi.hoisted(() => ({ counted: vi.fn() }));
vi.mock('./usage', () => ({ countUsage: counted, setUsageEnabled: () => undefined }));
vi.mock('./injector', async (orig) => ({ ...(await orig<object>()), incrementFloatingCount: counted }));

const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const LIVE = 'kt_filters1';
const row = (user: string, text: string): string => messageRow(text, `@${user}`);
const chat = (...rows: string[]): string => youtubeChat(rows.join(''));
const rowsOf = (): Element[] => findAllRows(document);

let asked = 0;
/** The translation each message shows, or nothing. */
const drawn = (): boolean[] => rowsOf().map((r) => r.querySelector('.kt-translation, .kt-translation-inline, .kt-translation-replace') !== null);
/** As the settings really come: read again from the storage, no list is the same object twice. */
const change = async (over: Partial<Settings>): Promise<void> => {
  apply(structuredClone({ ...base, ...over }));
  await wait(60);
};

beforeEach(async () => {
  vi.resetModules();
  asked = 0;
  vi.stubGlobal('chrome', {
    runtime: {
      id: 'kt',
      onMessage: { addListener: () => undefined },
      getURL: (p: string) => p,
      sendMessage: (m: { type: string; payload?: { text: string } }, reply?: (r: unknown) => void) => {
        if (m.type === 'translate') asked++;
        const r = m.type === 'translate'
          ? { type: 'translate.result', payload: { ok: true, result: { translatedText: `traduit ${m.payload!.text.length}`, detectedLang: 'es', provider: 'google' } } }
          : undefined;
        reply?.(r);
        return Promise.resolve(r);
      },
    },
  });
  history.replaceState(null, '', `/live_chat?is_popout=1&v=${LIVE}`);
  document.body.innerHTML = chat(row('ana', 'hola a todos mis amigos'), row('eve', 'mañana jugamos otra vez con ustedes'));
  await import('./index');
  await wait(80);
  expect(drawn()).toEqual([true, true]);
});

afterEach(async () => {
  vi.unstubAllGlobals();
  // Let the route poll see the copy is gone before the environment is torn down.
  await wait(600);
});

it.each<[string, Partial<Settings>, boolean[]]>([
  ['a blocked user', { blacklistUsers: ['eve'] }, [true, false]],
  ['another bot to ignore', { ignoreBots: true, extraBots: ['eve'] }, [true, false]],
  ['a blocked channel', { blacklistChannels: [LIVE] }, [false, false]],
  ['the only channels to translate', { whitelistChannels: ['kt_another1'] }, [false, false]],
  ['a language already read', { readLangs: ['es'] }, [false, false]],
  ['the only languages to translate', { sourceLangAllowlist: ['ja'] }, [false, false]],
  ['the minimum length', { minTextLength: 30 }, [false, true]],
])('follows on what is on screen, and back: %s', async (_name, over, expected) => {
  await change(over);
  expect(drawn()).toEqual(expected);
  await change({});
  expect(drawn()).toEqual([true, true]);
  // Known already: taking a translation off and putting it back costs no request.
  expect(asked).toBe(2);
});

it('writes the glossary into the translations on screen', async () => {
  await change({ glossary: ['traduit -> rendu'] });
  expect(rowsOf().map((r) => /rendu \d/.test(r.textContent ?? ''))).toEqual([true, true]);
  expect(asked).toBe(2);
});

it('leaves the lines alone when no list changed, though each is a new object', async () => {
  const before = rowsOf().map((r) => r.querySelector('[class^="kt-translation"]'));
  await change({});
  expect(rowsOf().map((r) => r.querySelector('[class^="kt-translation"]'))).toEqual(before);
  expect(rowsOf().every((r, i) => r.contains(before[i]!))).toBe(true);
});

it('follows on a tab that was hidden meanwhile, once it is shown', async () => {
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  document.dispatchEvent(new Event('visibilitychange'));
  await change({ blacklistUsers: ['eve'] });
  hidden.mockReturnValue(false);
  document.dispatchEvent(new Event('visibilitychange'));
  await wait(60);
  expect(drawn()).toEqual([true, false]);
  hidden.mockRestore();
});

// A paused channel is the same as the main switch here: what changed meanwhile counts once reading goes on.
it.each<[string, Partial<Settings>]>([
  ['translation off', { enabled: false }],
  ['the channel paused', { pausedChannels: [LIVE] }],
])('follows a filter changed with %s, once it is back on', async (_name, off) => {
  await change(off);
  await change({ ...off, blacklistUsers: ['eve'] });
  await change({ blacklistUsers: ['eve'] });
  expect(drawn()).toEqual([true, false]);
  await change({ ...off, blacklistUsers: ['eve'] });
  await change(off);
  await change({});
  expect(drawn()).toEqual([true, true]);
  // On again with nothing changed, the lines are left as they are.
  const before = rowsOf().map((r) => r.querySelector('[class^="kt-translation"]'));
  await change(off);
  await change({});
  expect(rowsOf().every((r, i) => r.contains(before[i]!))).toBe(true);
  expect(asked).toBe(2);
});

it('translates a line whose blocked word was taken off with translation off', async () => {
  await change({ blockedKeywords: ['hola'] });
  rowsOf()[1]!.insertAdjacentHTML('afterend', row('bea', 'hola que tal estan todos'));
  await wait(60);
  await change({ enabled: false, blockedKeywords: ['hola'] });
  await change({ enabled: false });
  await change({});
  expect(drawn().every(Boolean)).toBe(true);
});

it('hides a message whose blocked emote is drawn after its words', async () => {
  await change({ blockedKeywords: ['kekw'] });
  const display = (): string[] => rowsOf().map((r) => (r as HTMLElement).style.display);
  expect(display()).toEqual(['', '']);
  rowsOf()[0]!.querySelector('#message')!.insertAdjacentHTML('beforeend', emoji('KEKW'));
  await wait(20);
  expect(display()).toEqual(['none', '']);
});

it('does not count again the lines a filter runs again', async () => {
  const count = (): number => vi.mocked(counted).mock.calls.length;
  const before = count();
  await change({ glossary: ['traduit -> rendu'] });
  await change({ readLangs: ['es'] });
  expect(count()).toBe(before);
});

it('translates a line hidden for its emote once the row shows the same words without it', async () => {
  await change({ blockedKeywords: ['kekw'] });
  rowsOf()[1]!.insertAdjacentHTML('afterend', messageRow('que tal estan todos hoy', '@bea', emoji('KEKW')));
  await wait(60);
  const third = rowsOf()[2] as HTMLElement;
  expect(third.style.display).toBe('none');
  third.querySelector('img.emoji')!.remove();
  await wait(60);
  expect(third.style.display).toBe('');
  expect(drawn()[2]).toBe(true);
});
