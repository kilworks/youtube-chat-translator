import { render } from 'preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEEPL_KEY_SETTLE_MS } from '~/shared/constants';
import { defaultSettings, type Settings } from '~/shared/settings';

/** A worker that answers like the real one: DeepL is available once it has a key, and a refused key rests it. */
let settings: Settings = { ...defaultSettings(), providerOrder: ['google', 'deepl'] };
let refused = false;
vi.mock('~/shared/messages', () => ({
  send: vi.fn(async (m: { type: string; payload?: Partial<Settings> }) => {
    if (m.type === 'settings.set') {
      settings = { ...settings, ...m.payload };
      if (m.payload!.deeplApiKey ?? m.payload!.deeplPlan) setTimeout(() => (refused = false), DEEPL_KEY_SETTLE_MS);
    }
    if (m.type === 'settings.get' || m.type === 'settings.set') return { type: 'settings', payload: settings };
    if (m.type === 'providers.status')
      return {
        type: 'providers',
        payload: settings.providerOrder.map((id) => ({
          id,
          available: id !== 'deepl' || (settings.deeplApiKey !== '' && !refused),
          cooldownLeftSec: id === 'deepl' && refused ? 240 : 0,
        })),
      };
    return { type: 'none' };
  }),
}));
const { App } = await import('./App');

const settle = async () => {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
};

afterEach(() => {
  document.body.textContent = '';
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('the state of an engine after a change', () => {
  it('says DeepL is ready once its key is saved, without a reload', async () => {
    vi.stubGlobal('chrome', { runtime: { getManifest: () => ({ version: '0.0.0' }) } });
    history.replaceState(null, '', '/#providers');
    const root = document.createElement('div');
    document.body.append(root);
    render(<App />, root);
    await settle();
    const deepl = () => [...root.querySelectorAll('li')].find((li) => li.textContent!.includes('DeepL'))!.textContent;
    expect(deepl()).toContain('Needs a key');

    const key = root.querySelector<HTMLInputElement>('input[aria-label="API key"]')!;
    key.value = 'some-key:fx';
    key.dispatchEvent(new Event('input', { bubbles: true }));
    await settle();
    expect(deepl()).toContain('Ready');

    // An engine just added has a state too, not an empty place.
    [...root.querySelectorAll('button')].find((b) => b.textContent!.startsWith('+ MyMemory'))!.click();
    await settle();
    expect([...root.querySelectorAll('li')].find((li) => li.textContent!.includes('MyMemory'))!.textContent).toContain('Ready');
    render(null, root);
  });

  it('says DeepL is ready again once a refused key, or its plan, is corrected', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('chrome', { runtime: { getManifest: () => ({ version: '0.0.0' }) } });
    history.replaceState(null, '', '/#providers');
    settings = { ...settings, deeplApiKey: 'wrong-key' };
    const root = document.createElement('div');
    document.body.append(root);
    const deepl = () => [...root.querySelectorAll('li')].find((li) => li.textContent!.includes('DeepL'))!.textContent;
    const change = async (field: HTMLInputElement | HTMLSelectElement, value: string, event: string) => {
      field.value = value;
      field.dispatchEvent(new Event(event, { bubbles: true }));
      // The worker waits for the end of the typing before DeepL is tried again.
      await vi.advanceTimersByTimeAsync(DEEPL_KEY_SETTLE_MS / 2);
      expect(deepl()).toContain('Paused');
      await vi.advanceTimersByTimeAsync(DEEPL_KEY_SETTLE_MS * 2);
      expect(deepl()).toContain('Ready');
    };

    refused = true;
    render(<App />, root);
    await vi.advanceTimersByTimeAsync(100);
    expect(deepl()).toContain('Paused');
    await change(root.querySelector<HTMLInputElement>('input[aria-label="API key"]')!, 'right-key', 'input');

    refused = true;
    render(null, root);
    render(<App />, root);
    await vi.advanceTimersByTimeAsync(100);
    await change(root.querySelector<HTMLSelectElement>('select[aria-label="Plan"]')!, 'pro', 'change');
    render(null, root);
  });
});
