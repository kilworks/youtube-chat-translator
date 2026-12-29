import { render } from 'preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { withPause, type ChannelPause } from '~/shared/channelLang';
import { defaultSettings } from '~/shared/settings';

/**
 * The bar pauses one channel. Before this row, the popup's switch read "on"
 * over a tab that translated nothing, and the only way back was to find the
 * bar again. Mounted rather than read from source: what is asserted is that
 * the row follows the active tab and that Resume writes the right list.
 */
const sent: unknown[] = [];
let settings = { ...defaultSettings(), usageStatsAsked: true, pausedChannels: ['kTestLive01', 'other'] };
let stats: Record<string, unknown> = {};
let refused = false;
const usedStats = { totalRequests: 3, totalCacheHits: 0, totalErrors: 0, byLang: {}, byProvider: {}, byChannel: {}, charsSent: 0, todayKey: 'today', history: [] };

vi.mock('~/shared/messages', () => ({
  send: vi.fn(async (m: { type: string; payload?: Record<string, unknown>; pause?: ChannelPause }) => {
    sent.push(m);
    if (m.type === 'settings.get') return { type: 'settings', payload: settings };
    if (m.type === 'settings.set') {
      if (refused) return { type: 'error', payload: { message: 'MAX_WRITE_OPERATIONS_PER_MINUTE quota' } };
      settings = { ...settings, ...m.payload };
      if (m.pause) settings.pausedChannels = withPause(settings.pausedChannels, m.pause);
      return { type: 'settings', payload: settings };
    }
    if (m.type === 'stats.get') return { type: 'stats', payload: stats };
    return { type: 'none' };
  }),
}));

const { App } = await import('./App');

function stubTab(url: string): void {
  vi.stubGlobal('chrome', {
    runtime: { getManifest: () => ({ version: '0.0.0' }), openOptionsPage: vi.fn() },
    tabs: { query: vi.fn(async () => [{ url }]) },
  });
}

async function mount(): Promise<HTMLElement> {
  const root = document.createElement('div');
  document.body.append(root);
  render(<App />, root);
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
  return root;
}

const resumeButton = (root: HTMLElement) =>
  [...root.querySelectorAll('button')].find((b) => b.textContent === 'Resume');

describe('popup on a paused channel', () => {
  beforeEach(() => {
    sent.length = 0;
    settings = { ...defaultSettings(), usageStatsAsked: true, pausedChannels: ['kTestLive01', 'other'] };
    stats = usedStats;
  });
  afterEach(() => {
    // Unmounted, not only removed: a pending timer would render again without `chrome`.
    for (const root of document.body.children) render(null, root);
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
  });

  it('says so and resumes only that channel', async () => {
    stubTab('https://www.youtube.com/watch?v=kTestLive01');
    const root = await mount();
    expect(root.textContent).toContain('Paused on this channel');
    // In place of the day's numbers, not on top of them: both together put the
    // default popup at 654px against Chrome's 600px ceiling.
    expect(root.textContent).not.toContain('Today');
    resumeButton(root)!.click();
    await new Promise((r) => setTimeout(r, 0));
    const set = sent.find((m) => (m as { type: string }).type === 'settings.set');
    expect(set).toEqual({ type: 'settings.set', payload: {}, pause: { slug: 'kTestLive01', on: false } });
    expect(settings.pausedChannels).toEqual(['other']);
    expect(root.textContent).not.toContain('Paused on this channel');
    expect(root.textContent).toContain('Today');
  });

  it('leaves the switch on what is true, refusal after refusal', async () => {
    stubTab('https://www.youtube.com/watch?v=kTestLive01');
    const root = await mount();
    const box = root.querySelector<HTMLInputElement>('input[role=switch]')!;
    refused = true;
    for (let i = 0; i < 3; i++) {
      box.click();
      for (let j = 0; j < 5; j++) await new Promise((r) => setTimeout(r, 0));
      expect(box.checked).toBe(true);
      expect(root.textContent).toContain('Not saved.');
    }
    refused = false;
  });

  it('stays quiet on a channel that is not paused', async () => {
    stubTab('https://www.youtube.com/watch?v=kTestLive02');
    const root = await mount();
    expect(root.textContent).toContain('Target language');
    expect(resumeButton(root)).toBeUndefined();
  });

  it('stays quiet off YouTube, even on a path that matches a paused slug', async () => {
    stubTab('https://example.com/watch?v=kTestLive01');
    const root = await mount();
    expect(root.textContent).toContain('Target language');
    expect(resumeButton(root)).toBeUndefined();
  });
});

const FIRST = 'Open a YouTube live: its chat is translated as it arrives.';

describe('popup for someone who has translated nothing yet', () => {
  const fresh = { ...usedStats, totalRequests: 0, history: [] };
  beforeEach(() => {
    sent.length = 0;
    settings = { ...defaultSettings(), usageStatsAsked: true };
  });
  afterEach(() => {
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
  });

  it('points to YouTube when the tab is elsewhere, in place of the empty day', async () => {
    stats = fresh;
    stubTab('https://example.com/');
    const root = await mount();
    expect(root.textContent).toContain(FIRST);
    expect(root.textContent).not.toContain('Today');
  });

  it('says nothing on YouTube itself', async () => {
    stats = fresh;
    stubTab('https://www.youtube.com/');
    const root = await mount();
    expect(root.textContent).not.toContain(FIRST);
  });

  // UI-21: no card for a regular, but the footer line says this tab is not a chat.
  it('gives a regular on a quiet day no card, only the footer line', async () => {
    stats = { ...fresh, history: [{ day: 'yesterday', requests: 40 }] };
    stubTab('https://example.com/');
    const root = await mount();
    expect(root.querySelector('footer')?.textContent).toContain(FIRST);
    expect([...root.querySelectorAll('section')].some((s) => s.textContent?.includes(FIRST))).toBe(false);
    expect(root.textContent).toContain('Today');
  });

  it('keeps the footer to the version on a YouTube tab', async () => {
    stats = { ...fresh, history: [{ day: 'yesterday', requests: 40 }] };
    stubTab('https://www.youtube.com/watch?v=kTestLive01');
    const root = await mount();
    expect(root.querySelector('footer')?.textContent).not.toContain(FIRST);
  });
});
