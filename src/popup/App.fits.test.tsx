import { render } from 'preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultSettings } from '~/shared/settings';

/**
 * The popup has 600 px. A state nobody had measured went past it: a saved DeepL
 * key, whose quota adds a row (up to 624 px in Kick Chat Translator).
 * test/e2e/measure-popup.mjs measures them; this holds what makes them fit.
 */
let deepl = false;
let refuse = false;
const stats = { totalRequests: 3, totalCacheHits: 0, totalErrors: 0, byLang: {}, byProvider: {}, byChannel: {}, charsSent: 0, todayKey: 'today', history: [] };

vi.mock('~/shared/messages', () => ({
  send: vi.fn(async (m: { type: string }) => {
    if (m.type === 'settings.get') return { type: 'settings', payload: { ...defaultSettings(), usageStatsAsked: true } };
    if (m.type === 'settings.set' && refuse) return { type: 'error', payload: { message: 'no' } };
    if (m.type === 'stats.get') return { type: 'stats', payload: stats };
    if (m.type === 'deepl.usage') return { type: 'deepl.usage', payload: { configured: deepl, count: 10, limit: 500 } };
    return { type: 'none' };
  }),
}));

const { App } = await import('./App');

async function mount(url: string): Promise<HTMLElement> {
  vi.stubGlobal('chrome', {
    runtime: { getManifest: () => ({ version: '1.0.0' }), openOptionsPage: vi.fn() },
    tabs: { query: vi.fn(async () => [{ url }]) },
  });
  const root = document.createElement('div');
  document.body.append(root);
  render(<App />, root);
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
  return root;
}

beforeEach(() => {
  deepl = false;
  refuse = false;
});
afterEach(() => {
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

describe('the popup height', () => {

  it('shows the engines on a live', async () => {
    const root = await mount('https://www.youtube.com/watch?v=kTestLive01');
    expect(root.textContent).toContain('order in options');
  });

  it('draws its cards closer when the DeepL quota is there', async () => {
    deepl = true;
    const root = await mount('https://www.youtube.com/watch?v=kTestLive01');
    expect(root.textContent).toContain('DeepL quota');
    expect(root.querySelector('header')!.parentElement!.className).toContain('gap-2.5');
  });

  // Cut to one line, "Not saved." lost its end in the longer languages.
  it('gives a failure two lines in the footer', async () => {
    refuse = true;
    const root = await mount('https://www.youtube.com/watch?v=kTestLive01');
    root.querySelector<HTMLInputElement>('header input[role="switch"]')!.click();
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
    const status = root.querySelector('footer [role="status"]')!;
    expect(status.textContent).toBe('Not saved.');
    expect(status.className).toContain('line-clamp-2');
  });
});
