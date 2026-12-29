/** The options page before and while it learns the settings, and when it closes with a field still being typed in. */
import { render } from 'preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEY_SETTINGS } from '~/shared/constants';
import { defaultSettings, type Settings } from '~/shared/settings';

let settings: Settings;
let sent: Partial<Settings>[];
/** The worker's answer to settings.get, held until called. */
let answer: () => void;
let asked: number;
/** How many of the first questions the worker leaves without an answer, as when it is still starting. */
let deaf: number;
/** How many times the state of the engines was asked. */
let engines = 0;
vi.mock('~/shared/messages', () => ({
  send: vi.fn((m: { type: string; payload?: Partial<Settings> }) => {
    if (m.type === 'settings.get') {
      if (asked++ < deaf) return Promise.reject(new Error('no answer'));
      return new Promise((ok) => (answer = () => ok({ type: 'settings', payload: settings })));
    }
    if (m.type === 'settings.set') {
      sent.push(m.payload!);
      settings = { ...settings, ...m.payload };
      return Promise.resolve({ type: 'settings', payload: settings });
    }
    if (m.type === 'providers.status') engines++;
    if (deaf > 0 && asked <= deaf) return Promise.reject(new Error('no answer'));
    return Promise.resolve(m.type === 'providers.status' ? { type: 'providers', payload: [] } : { type: 'none' });
  }),
}));
const { App } = await import('./App');

let root: HTMLDivElement;
const wait = (ms = 20): Promise<void> => new Promise((r) => setTimeout(r, ms));
const open = async (hash: string): Promise<void> => {
  history.replaceState(null, '', `/${hash}`);
  render(<App />, root);
  // Asked before it is answered: the answer held until then is the one of the test before.
  await vi.waitFor(() => expect(asked).toBeGreaterThan(0));
  await wait();
};
const type = (el: HTMLInputElement | HTMLTextAreaElement, text: string): void => {
  el.focus();
  el.value = text;
  el.dispatchEvent(new Event('input', { bubbles: true }));
};

beforeEach(() => {
  settings = { ...defaultSettings(), blockedKeywords: ['one', 'two'], providerOrder: ['google', 'mymemory', 'lingva'] };
  sent = [];
  asked = 0;
  deaf = 0;
  vi.stubGlobal('chrome', { runtime: { getManifest: () => ({ version: '0.0.0' }) } });
  root = document.createElement('div');
  document.body.append(root);
});
afterEach(async () => {
  render(null, root);
  await wait(100);
  root.remove();
});

describe('before the settings are read', () => {
  const list = () => root.querySelector<HTMLTextAreaElement>('#kt-blocked-keywords');

  it('a list typed in too early never replaces the saved one', async () => {
    await open('#filters');
    if (list()) type(list()!, 'early');
    answer();
    await wait(700);
    window.dispatchEvent(new Event('pagehide'));
    expect(settings.blockedKeywords).toEqual(expect.arrayContaining(['one', 'two']));
    expect(list()!.value).toBe('one\ntwo');
  });

  it('asks again when the worker was not up yet', async () => {
    deaf = 1;
    await open('#filters');
    await wait(300);
    answer();
    await wait();
    expect(list()!.value).toBe('one\ntwo');
  });

  it('still goes to the card the popup links to when the worker was not up yet', async () => {
    deaf = 1;
    Element.prototype.scrollIntoView = () => undefined;
    await open('#filters-langs');
    await wait(300);
    answer();
    await wait(60);
    expect(document.activeElement?.id).toBe('filters-langs');
  });

  it('says it could not read them, until they come', async () => {
    deaf = 3;
    let changed: ((c: Record<string, unknown>, area: string) => void) | undefined;
    const area = { get: async (k: string) => ({ [k]: k === STORAGE_KEY_SETTINGS ? settings : '' }), set: async () => undefined };
    vi.stubGlobal('chrome', {
      runtime: { getManifest: () => ({ version: '0.0.0' }) },
      storage: { sync: area, local: area, onChanged: { addListener: (l: typeof changed) => (changed = l), removeListener: () => undefined } },
    });
    await open('#filters');
    await wait(750);
    const said = () => [...root.querySelectorAll('[role="status"]')].map((e) => e.textContent).join('');
    expect(said()).toContain('unavailable');
    expect(list()).toBeNull();
    changed!({ [STORAGE_KEY_SETTINGS]: {} }, 'sync');
    await wait();
    expect(list()!.value).toBe('one\ntwo');
    expect(said()).not.toContain('unavailable');
  });

  it('asks again by itself once the worker is back, with no change to tell it', async () => {
    deaf = 3;
    await open('#filters');
    await wait(750);
    expect(list()).toBeNull();
    engines = 0;
    await wait(1_300);
    answer();
    await wait();
    expect(list()!.value).toBe('one\ntwo');
    // Once with the settings, and once by the page itself a while after it opens, for DeepL.
    expect(engines).toBe(2);
  });

  it('leaves the focus to a reader already typing when the settings come late', async () => {
    deaf = 1;
    Element.prototype.scrollIntoView = () => undefined;
    const field = root.parentElement!.appendChild(document.createElement('input'));
    await open('#filters-langs');
    field.focus();
    await wait(300);
    answer();
    await wait(60);
    expect(document.activeElement).toBe(field);
    field.remove();
  });
});

describe('a field still being typed in when the page closes', () => {
  /** The field once it is drawn, and long enough after for the page to listen to its own closing: 20 ms were too few on a busy CI machine. */
  const drawn = async (selector: string): Promise<HTMLInputElement> => {
    await open('#providers');
    answer();
    const field = await vi.waitFor(() => {
      const found = root.querySelector<HTMLInputElement>(selector);
      if (!found) throw new Error(`${selector} is not drawn`);
      return found;
    });
    await wait(100);
    return field;
  };
  const close = async (selector: string, text: string): Promise<void> => {
    type(await drawn(selector), text);
    await wait(100);
    window.dispatchEvent(new Event('pagehide'));
  };

  it.each([
    ['input[type="email"]', ' name@example.com ', { myMemoryEmail: 'name@example.com' }],
    ['input[type="url"]', ' https://lingva.example.com ', { lingvaInstance: 'https://lingva.example.com' }],
    ['input[type="url"]', 'https://192.168.1.6:3000', { lingvaInstance: 'https://192.168.1.6:3000' }],
  ])('%s is saved', async (selector, text, saved) => {
    await close(selector, text);
    expect(sent).toEqual([saved]);
  });

  it.each([
    ['input[type="email"]', 'name@'],
    ['input[type="url"]', 'lingva.exa'],
    ['input[type="url"]', 'https://'],
    // Half typed: no server has this name.
    ['input[type="url"]', 'https://lin'],
    ['input[type="url"]', 'https://lingva.'],
    ['input[type="url"]', 'https:lingva.example.com'],
    // Accepted when the field is left, with a warning nobody would read here.
    ['input[type="url"]', 'http://lingva.example.com'],
  ])('%s holding %s is not', async (selector, text) => {
    await close(selector, text);
    expect(sent).toEqual([]);
  });

  it.each(['input[type="email"]', 'input[type="url"]'])('%s left as it was writes nothing', async (selector) => {
    settings = { ...settings, myMemoryEmail: 'name@example.com', lingvaInstance: 'https://lingva.example.com' };
    await close(selector, selector.includes('email') ? settings.myMemoryEmail : settings.lingvaInstance);
    expect(sent).toEqual([]);
  });

  it('an address saved here then changed elsewhere is not put back', async () => {
    let changed: ((c: Record<string, unknown>, area: string) => void) | undefined;
    const area = { get: async (k: string) => ({ [k]: k === STORAGE_KEY_SETTINGS ? settings : '' }), set: async () => undefined };
    vi.stubGlobal('chrome', {
      runtime: { getManifest: () => ({ version: '0.0.0' }) },
      storage: { sync: area, local: area, onChanged: { addListener: (l: typeof changed) => (changed = l), removeListener: () => undefined } },
    });
    const field = await drawn('input[type="url"]');
    type(field, 'https://a.example.com');
    await wait(100);
    // Enter saves it and leaves the cursor in the field.
    field.dispatchEvent(new Event('change', { bubbles: true }));
    await wait(100);
    settings = { ...settings, lingvaInstance: 'https://b.example.com' };
    changed!({ [STORAGE_KEY_SETTINGS]: {} }, 'sync');
    await wait(100);
    window.dispatchEvent(new Event('pagehide'));
    expect(sent).toEqual([{ lingvaInstance: 'https://a.example.com' }]);
  });

  it('a field emptied is saved empty', async () => {
    settings = { ...settings, myMemoryEmail: 'name@example.com' };
    await close('input[type="email"]', '');
    expect(sent).toEqual([{ myMemoryEmail: '' }]);
  });
});
