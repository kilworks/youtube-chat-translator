import { render } from 'preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultSettings, type Settings } from '~/shared/settings';

/** A worker that answers like the real one: DeepL is available once it has a key. */
let settings: Settings = { ...defaultSettings(), providerOrder: ['google', 'deepl'] };
vi.mock('~/shared/messages', () => ({
  send: vi.fn(async (m: { type: string; payload?: Partial<Settings> }) => {
    if (m.type === 'settings.set') settings = { ...settings, ...m.payload };
    if (m.type === 'settings.get' || m.type === 'settings.set') return { type: 'settings', payload: settings };
    if (m.type === 'providers.status')
      return {
        type: 'providers',
        payload: settings.providerOrder.map((id) => ({ id, available: id !== 'deepl' || settings.deeplApiKey !== '' })),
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
});
