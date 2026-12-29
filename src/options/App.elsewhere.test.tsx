import { render } from 'preact';
import { defaultSettings, type Settings } from '~/shared/settings';
import { STORAGE_KEY_SETTINGS } from '~/shared/constants';
import { afterEach, describe, expect, it, vi } from 'vitest';

/** A change made in another tab shows up here, or the next edit here writes over it. */
vi.mock('~/shared/messages', () => ({
  send: vi.fn(async (m: { type: string }) => (m.type === 'settings.get' ? { type: 'settings', payload: defaultSettings() } : { type: 'none' })),
}));
const { App } = await import('./App');
const settle = async (): Promise<void> => {
  for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0));
};

afterEach(() => {
  document.body.textContent = '';
  vi.unstubAllGlobals();
});

describe('a setting changed elsewhere while the page is open', () => {
  it('shows up on the page', async () => {
    let stored: Settings = defaultSettings();
    let changed: ((c: Record<string, unknown>, area: string) => void) | undefined;
    const area = { get: async (k: string) => (k === STORAGE_KEY_SETTINGS ? { [k]: stored } : {}), set: async () => undefined };
    vi.stubGlobal('chrome', {
      runtime: { getManifest: () => ({ version: '0.0.0' }) },
      storage: { sync: area, local: area, onChanged: { addListener: (l: typeof changed) => (changed = l), removeListener: () => undefined } },
    });
    history.replaceState(null, '', '/#display');
    const root = document.createElement('div');
    document.body.append(root);
    render(<App />, root);
    await settle();
    const select = () => root.querySelector<HTMLSelectElement>('#panel-display select')!;
    expect(select().value).toBe('auto');
    stored = { ...stored, targetLang: 'ja' };
    changed!({ [STORAGE_KEY_SETTINGS]: {} }, 'sync');
    await settle();
    expect(select().value).toBe('ja');
    render(null, root);
    // The page leaves the storage in a deferred cleanup: let it run while the storage is there.
    await new Promise((r) => setTimeout(r, 100));
  });
});
