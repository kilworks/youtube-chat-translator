import { render } from 'preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultSettings } from '~/shared/settings';

/** A worker that forgets when it is told to. */
let entries = 3412;
let requests = 777;
const stats = () => ({
  totalRequests: requests, totalCacheHits: 0, totalErrors: 0, byProvider: {}, byLang: {}, byChannel: {}, charsSent: 0, todayKey: '2026-08-13', history: [],
});
vi.mock('~/shared/messages', () => ({
  send: vi.fn(async (m: { type: string }) => {
    if (m.type === 'cache.clear') entries = 0;
    if (m.type === 'stats.reset') requests = 0;
    if (m.type === 'settings.get') return { type: 'settings', payload: defaultSettings() };
    if (m.type === 'cache.stats') return { type: 'cache.stats', payload: { entries } };
    if (m.type === 'stats.get' || m.type === 'stats.reset') return { type: 'stats', payload: stats() };
    return { type: 'ack' };
  }),
}));
const { App } = await import('./App');

const settle = async () => {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 20));
};

afterEach(() => {
  document.body.textContent = '';
  vi.unstubAllGlobals();
});

describe('the Maintenance buttons', () => {
  it('leave the page showing what is left, not what was there before', async () => {
    vi.stubGlobal('chrome', { runtime: { getManifest: () => ({ version: '0.0.0' }) } });
    history.replaceState(null, '', '/#advanced');
    const root = document.createElement('div');
    document.body.append(root);
    render(<App />, root);
    await settle();
    const press = async (name: string) => {
      const b = [...root.querySelectorAll('button')].find((x) => x.textContent === name)!;
      b.click();
      await settle();
      b.click();
      await settle();
    };
    expect(root.textContent).toContain(`Entries: ${(3412).toLocaleString()}`);
    expect(root.textContent).toContain('Requests sent through this limit: 777');

    await press('Clear translation cache');
    expect(root.textContent).toContain('Entries: 0 ');

    await press('Reset usage stats');
    expect(root.textContent).toContain('Requests sent through this limit: 0');
    render(null, root);
  });
});
