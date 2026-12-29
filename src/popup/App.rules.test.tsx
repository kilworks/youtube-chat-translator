import { render } from 'preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { leavePage } from '~/test/leavePage';
import { defaultSettings } from '~/shared/settings';

/** Rules of the popup that no test held: found by mutation testing. */
const sent: { type: string; payload?: Record<string, unknown> }[] = [];
let settings = defaultSettings();
let quota = { configured: true, count: 1_500_000, limit: 2_000_000 };
const stats = { totalRequests: 3, totalCacheHits: 0, totalErrors: 0, byLang: {}, byProvider: {}, byChannel: {}, charsSent: 0, todayKey: 'today', history: [] };

vi.mock('~/shared/messages', () => ({
  send: vi.fn(async (m: { type: string; payload?: Record<string, unknown> }) => {
    sent.push(m);
    if (m.type === 'settings.get') return { type: 'settings', payload: settings };
    if (m.type === 'settings.set') return { type: 'settings', payload: (settings = { ...settings, ...m.payload }) };
    if (m.type === 'stats.get') return { type: 'stats', payload: stats };
    if (m.type === 'deepl.usage') return { type: 'deepl.usage', payload: quota };
    if (m.type === 'providers.status') return { type: 'providers', payload: [{ id: 'google', available: true }] };
    return { type: 'none' };
  }),
}));

const { App } = await import('./App');
const tick = async (): Promise<void> => {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
};

async function mount(): Promise<HTMLElement> {
  vi.stubGlobal('chrome', {
    runtime: { getManifest: () => ({ version: '1.0.0' }), openOptionsPage: vi.fn() },
    tabs: { query: vi.fn(async () => [{ url: 'https://www.youtube.com/watch?v=kTestLive01' }]), sendMessage: vi.fn(async () => undefined) },
  });
  const root = document.createElement('div');
  document.body.append(root);
  render(<App />, root);
  await tick();
  return root;
}

beforeEach(() => {
  sent.length = 0;
  settings = { ...defaultSettings(), usageStatsAsked: true };
  quota = { configured: true, count: 1_500_000, limit: 2_000_000 };
});
afterEach(async () => {
  vi.useRealTimers();
  await leavePage();
});

describe('popup rules', () => {
  it.each([
    [999, 1000, '999 / 1k (100%)'],
    [1500, 500_000, '2k / 500k (0%)'],
    [1_500_000, 2_000_000, '1.5M / 2.0M (75%)'],
    [1_000_000, 1_000_000, '1.0M / 1.0M (100%)'],
  ])('writes the DeepL quota %i of %i', async (count, limit, shown) => {
    quota = { configured: true, count, limit };
    expect((await mount()).textContent).toContain(shown);
  });

  it('shows the engines the worker names', async () => {
    expect((await mount()).textContent).toContain('Google');
  });

  it('takes the language and the direction of the interface', async () => {
    settings = { ...settings, uiLang: 'he' };
    await mount();
    await vi.waitFor(() => expect(document.documentElement.lang).toBe('he'));
    expect(document.documentElement.dir).toBe('rtl');
  });

  it('says a change was saved, for a moment, and opens the options', async () => {
    const root = await mount();
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    root.querySelector<HTMLInputElement>('header input[role="switch"]')!.click();
    for (let i = 0; i < 20; i++) await Promise.resolve();
    await vi.advanceTimersByTimeAsync(50);
    expect(root.querySelector('footer')!.textContent).toContain('saved');
    await vi.advanceTimersByTimeAsync(1600);
    expect(root.querySelector('footer')!.textContent).not.toContain('saved');
    [...root.querySelectorAll('button')].find((b) => b.textContent === 'Options')!.click();
    expect(chrome.runtime.openOptionsPage).toHaveBeenCalledOnce();
  });

  it.each([
    [true, { 100000000001: 'ja' }],
    [false, undefined],
  ])('remembers the channel language only when asked to (%s)', async (rememberChannelLang, kept) => {
    settings = { ...settings, rememberChannelLang };
    const root = await mount();
    const select = root.querySelector<HTMLSelectElement>('select[aria-label="Target language"]')!;
    select.value = 'ja';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    await tick();
    const patch = sent.find((m) => m.type === 'settings.set')!.payload!;
    expect(patch.targetLang).toBe('ja');
    if (kept) expect(JSON.stringify(patch.channelLangs)).toContain('ja');
    else expect(patch).not.toHaveProperty('channelLangs');
  });
});
