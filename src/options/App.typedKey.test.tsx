/** The DeepL key typed faster than the worker answers: each letter is saved, and the answers come back late. */
import { render } from 'preact';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { STORAGE_KEY_DEEPL_KEY, STORAGE_KEY_SETTINGS } from '~/shared/constants';
import { defaultSettings, type Settings } from '~/shared/settings';

let settings: Settings;
/** Answers held back, oldest first. */
let late: (() => void)[] = [];
let refused = false;
/** storage.onChanged, which can tell of the newest key before the answers to the earlier letters. */
let changed: (c: Record<string, unknown>, area: string) => void;
vi.mock('~/shared/messages', () => ({
  send: vi.fn((m: { type: string; payload?: Partial<Settings> }) => {
    if (m.type === 'settings.set') {
      if (!refused) settings = { ...settings, ...m.payload };
      const res = refused ? { type: 'error', payload: { message: 'no' } } : { type: 'settings', payload: settings };
      return new Promise((ok) => late.push(() => ok(res)));
    }
    if (m.type === 'settings.get') return Promise.resolve({ type: 'settings', payload: settings });
    if (m.type === 'providers.status') return Promise.resolve({ type: 'providers', payload: [] });
    return Promise.resolve({ type: 'none' });
  }),
}));
const { App } = await import('./App');

const settle = async (): Promise<void> => {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
};
let root: HTMLDivElement;
const field = (): HTMLInputElement => root.querySelector<HTMLInputElement>('input[aria-label="API key"]')!;
/** One key press: the letter goes after what the field holds at that moment. */
const press = async (letter: string): Promise<void> => {
  field().value += letter;
  field().dispatchEvent(new Event('input', { bubbles: true }));
  await settle();
};
const answer = async (): Promise<void> => {
  late.shift()!();
  await settle();
};

beforeEach(async () => {
  late = [];
  refused = false;
  settings = { ...defaultSettings(), providerOrder: ['google', 'deepl'] };
  const area = {
    get: async (k: string) => (k === STORAGE_KEY_SETTINGS ? { [k]: { ...settings, deeplApiKey: '' } } : k === STORAGE_KEY_DEEPL_KEY ? { [k]: settings.deeplApiKey } : {}),
    set: async () => undefined,
  };
  vi.stubGlobal('chrome', {
    runtime: { getManifest: () => ({ version: '0.0.0' }) },
    storage: { sync: area, local: area, onChanged: { addListener: (l: typeof changed) => (changed = l), removeListener: () => undefined } },
  });
  history.replaceState(null, '', '/#providers');
  root = document.createElement('div');
  document.body.append(root);
  render(<App />, root);
  await settle();
});
afterEach(() => {
  render(null, root);
  root.remove();
});

it('keeps every letter when an earlier one is answered in between', async () => {
  await press('a');
  await press('b');
  await answer();
  await press('c');
  await answer();
  await press('d');
  while (late.length) await answer();
  expect(field().value).toBe('abcd');
  expect(settings.deeplApiKey).toBe('abcd');
});

it('keeps every letter when storage tells of the newest key before the earlier answers', async () => {
  for (const letter of 'abc') await press(letter);
  changed({ [STORAGE_KEY_DEEPL_KEY]: {} }, 'local');
  await settle();
  await answer();
  await answer();
  await press('d');
  while (late.length) await answer();
  expect(field().value).toBe('abcd');
  expect(settings.deeplApiKey).toBe('abcd');
});

it('shows a key cleared elsewhere, once the typed one is saved', async () => {
  await press('a');
  await answer();
  settings = { ...settings, deeplApiKey: '' };
  changed({ [STORAGE_KEY_DEEPL_KEY]: {} }, 'local');
  await settle();
  expect(field().value).toBe('');
});

it('goes back to the saved key when the new one is refused', async () => {
  refused = true;
  await press('a');
  expect(field().value).toBe('a');
  await answer();
  expect(field().value).toBe('');
});
