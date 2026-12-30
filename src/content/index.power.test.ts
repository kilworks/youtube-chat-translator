import { afterEach, describe, expect, it, vi } from 'vitest';
import { withPause, type ChannelPause } from '~/shared/channelLang';
import { defaultSettings, type Settings } from '~/shared/settings';
import { setStarted } from '~/shared/startedChannels';
import { youtubeChat, messageRow } from './youtubeFixtures';

/**
 * The bar's power button does what the bar then says. "Translating" over a chat nothing
 * reads was reachable two ways: translation switched off for every channel (popup,
 * shortcut), and a channel paused before "only after I switch it on" was turned on.
 */

let settings: Settings = defaultSettings();
let announce: (s: Settings) => void = () => undefined;
const read: string[] = [];
/** The worker refuses the write, as over the sync quota. */
let refused = false;

vi.mock('~/shared/settingsClient', () => ({
  fetchSettings: () => Promise.resolve(settings),
  // Like the worker: a change is announced, a write of the same values is not.
  patchSettings: (patch: Partial<Settings>, pause?: ChannelPause) => {
    if (refused) return Promise.reject(new Error('QUOTA_BYTES_PER_ITEM'));
    const next = { ...settings, ...patch };
    if (pause) next.pausedChannels = withPause(next.pausedChannels, pause);
    const changed = JSON.stringify(next) !== JSON.stringify(settings);
    settings = next;
    if (changed) announce(next);
    return Promise.resolve(next);
  },
  watchSettings: (cb: (s: Settings) => void) => {
    announce = cb;
    return () => undefined;
  },
}));
vi.mock('./pipeline', () => ({
  TranslationPipeline: class {
    setChannelLang(): void {}
    updateSettings(): void {}
    resetLangBlocked(): void {}
    reapplyBlocked(): void {}
    onWordlessRow(): boolean {
      return false;
    }
    dispose(): void {}
    recentDecisions(): unknown[] {
      return [];
    }
    onDomMessage(m: { text: string }): Promise<void> {
      read.push(m.text);
      return Promise.resolve();
    }
  },
}));

type Listener = (msg: { type: string }, sender: unknown, sendResponse: (r: unknown) => void) => boolean;
let listener: Listener;
/** What the popup is told about this tab's channel. */
function startState(): unknown {
  let answer: unknown;
  listener({ type: 'start.state' }, {}, (r) => (answer = r));
  return answer;
}

const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const row = (text: string, i: number): string => messageRow(text, `viewer${i}`);

async function open(slug: string): Promise<HTMLElement> {
  vi.stubGlobal('chrome', { runtime: { id: 'kt', onMessage: { addListener: (l: Listener) => (listener = l) }, getURL: (p: string) => p } });
  history.replaceState(null, '', `/live_chat?is_popout=1&v=${slug}`);
  document.body.innerHTML = youtubeChat(row('hola amigo que tal', 0));
  vi.resetModules();
  await import('./index');
  await wait(100);
  return document.querySelector<HTMLElement>('#kt-floating-bar')!;
}

async function press(bar: HTMLElement, i: number): Promise<void> {
  bar.querySelector<HTMLElement>('.kt-float-power')!.click();
  await wait(100);
  document.querySelector('yt-live-chat-item-list-renderer #items')!.insertAdjacentHTML('beforeend', row('otra linea despues', i));
  await wait(200);
}

afterEach(() => {
  vi.unstubAllGlobals();
  read.length = 0;
  refused = false;
  document.querySelector('.kt-toast')?.remove();
  sessionStorage.clear();
  history.replaceState(null, '', '/');
});

describe('the power button of the bar', () => {
  it('turns translation on when it is off for every channel', async () => {
    settings = { ...defaultSettings(), enabled: false };
    const bar = await open('kt_powr9201');
    await press(bar, 1);
    expect(bar.dataset.enabled).toBe('true');
    expect(read).toContain('otra linea despues');
    expect(settings.enabled).toBe(true);
  });

  it('turns on a channel that was paused before manual start was chosen', async () => {
    settings = { ...defaultSettings(), startMode: 'manual', pausedChannels: ['kt_powr9202', 'other'] };
    const bar = await open('kt_powr9202');
    await press(bar, 1);
    expect(bar.dataset.enabled).toBe('true');
    expect(read).toContain('otra linea despues');
    expect(settings.pausedChannels).toEqual(['other']);
  });

  it('still only pauses this channel', async () => {
    settings = defaultSettings();
    const bar = await open('kt_powr9203');
    await press(bar, 1);
    expect(bar.dataset.enabled).toBe('false');
    expect(settings.enabled).toBe(true);
    expect(settings.pausedChannels).toEqual(['kt_powr9203']);
  });

  it.each([true, false])('keeps what another tab paused or resumed at the same instant (pausing: %s)', async (pausing) => {
    settings = { ...defaultSettings(), pausedChannels: pausing ? ['resumed_there'] : ['resumed_there', 'kt_powr9213'] };
    const bar = await open('kt_powr9213');
    // Written by the other tab, and this one has not been told yet.
    settings = { ...settings, pausedChannels: pausing ? ['paused_there'] : ['paused_there', 'kt_powr9213'] };
    await press(bar, 1);
    expect(settings.pausedChannels).toEqual(pausing ? ['kt_powr9213', 'paused_there'] : ['paused_there']);
  });

  it('in manual start, switching off writes nothing', async () => {
    setStarted('kt_powr9204', true);
    settings = { ...defaultSettings(), startMode: 'manual' };
    const before = settings;
    const bar = await open('kt_powr9204');
    await press(bar, 1);
    expect(bar.dataset.enabled).toBe('false');
    expect(settings).toEqual(before);
  });
});

describe('manual start, what the popup is told', () => {
  const slug = 'kt_powr9220';

  it('a channel never started waits, and was not paused', async () => {
    settings = { ...defaultSettings(), startMode: 'manual' };
    await open(slug);
    expect(startState()).toEqual({ waiting: true });
  });

  it('a channel started, then paused from the bar, was paused, after a reload too', async () => {
    settings = { ...defaultSettings(), startMode: 'manual' };
    const bar = await open(slug);
    await press(bar, 1);
    expect(startState()).toEqual({ waiting: false });
    await press(bar, 2);
    expect(startState()).toEqual({ waiting: true, paused: true });
    await open(slug);
    expect(startState()).toEqual({ waiting: true, paused: true });
  });

  it('knows the pause of a page whose storage is blocked', async () => {
    settings = { ...defaultSettings(), startMode: 'manual' };
    const bar = await open(slug);
    const setItem = () => {
      throw new Error('QuotaExceededError');
    };
    vi.stubGlobal('sessionStorage', { getItem: () => null, setItem, clear: () => undefined });
    await press(bar, 1);
    await press(bar, 2);
    expect(startState()).toEqual({ waiting: true, paused: true });
  });

  it('a refused first start is no pause', async () => {
    settings = { ...defaultSettings(), startMode: 'manual', enabled: false };
    const bar = await open(slug);
    refused = true;
    await press(bar, 1);
    expect(startState()).toEqual({ waiting: true });
  });
});

describe('the bar says what the button will do, and what really happened', () => {
  const words = (bar: HTMLElement) => {
    const power = bar.querySelector<HTMLElement>('.kt-float-power')!;
    return { label: bar.querySelector('.kt-float-label')!.textContent, tip: power.title, name: power.getAttribute('aria-label') };
  };
  const everywhere = 'Turn on for all channels (other paused ones stay paused)';

  it.each(['auto', 'manual'] as const)('off for every channel, %s start: it says it turns all of them on', async (startMode) => {
    settings = { ...defaultSettings(), startMode, enabled: false, pausedChannels: ['paused_one'] };
    const bar = await open('kt_powr9205');
    expect(words(bar)).toEqual({ label: 'Off everywhere', tip: everywhere, name: everywhere });
    await press(bar, 1);
    expect(words(bar)).toMatchObject({ label: 'Translating', tip: 'Pause on this channel' });
    expect(settings).toMatchObject({ enabled: true, pausedChannels: ['paused_one'] });
  });

  it('off for every channel and this one paused: it says the others stay paused, and turns this one on', async () => {
    settings = { ...defaultSettings(), enabled: false, pausedChannels: ['kt_powr9206', 'paused_one'] };
    const bar = await open('kt_powr9206');
    expect(words(bar).tip).toBe(everywhere);
    await press(bar, 1);
    expect(settings).toMatchObject({ enabled: true, pausedChannels: ['paused_one'] });
  });

  it('only this channel paused: it speaks of this channel', async () => {
    settings = { ...defaultSettings(), pausedChannels: ['kt_powr9206'] };
    expect(words(await open('kt_powr9206'))).toMatchObject({ label: 'Translation off', tip: 'Resume on this channel' });
  });

  it.each<[string, Partial<Settings>, string]>([
    ['turning everything on', { enabled: false }, 'false'],
    ['pausing', {}, 'true'],
    ['turning on in manual start', { enabled: false, startMode: 'manual' }, 'false'],
  ])('a refused write shows the real state: %s', async (_name, extra, shown) => {
    settings = { ...defaultSettings(), ...extra };
    const bar = await open('kt_powr9207');
    const before = words(bar);
    refused = true;
    await press(bar, 1);
    expect(bar.dataset.enabled).toBe(shown);
    expect(words(bar)).toEqual(before);
  });

  it.each([50, 60])('with %i channels paused, one more is refused out loud and none is turned back on', async (n) => {
    const pausedChannels = Array.from({ length: n }, (_, i) => `c${i}`);
    settings = { ...defaultSettings(), pausedChannels };
    const bar = await open('kt_powr9208');
    await press(bar, 1);
    expect(settings.pausedChannels).toEqual(pausedChannels);
    expect(bar.dataset.enabled).toBe('true');
    expect(document.querySelector('.kt-toast')?.textContent).toBe(`Not paused: ${n} channels are already paused`);
  });

  it.each<[string, Partial<Settings>]>([
    ['manual start', { startMode: 'manual' }],
    ['this channel paused', { pausedChannels: ['kt_powr9209'] }],
  ])('one press is enough with the writing preview off too: %s', async (_name, extra) => {
    settings = { ...defaultSettings(), enabled: false, composeEnabled: false, ...extra };
    const bar = await open('kt_powr9209');
    await press(bar, 1);
    expect(bar.dataset.enabled).toBe('true');
    expect(read).toContain('otra linea despues');
  });

  it('a refused start is no start: turned on later from elsewhere, the channel still waits', async () => {
    settings = { ...defaultSettings(), startMode: 'manual', enabled: false };
    const bar = await open('kt_powr9210');
    refused = true;
    await press(bar, 1);
    settings = { ...settings, enabled: true };
    announce(settings);
    await wait(100);
    expect(bar.dataset.enabled).toBe('false');
  });
});
