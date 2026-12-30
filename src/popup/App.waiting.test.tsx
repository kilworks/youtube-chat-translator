import { render } from 'preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultSettings } from '~/shared/settings';
import type { Settings } from '~/shared/settings';

/** Manual start: the popup must not say "on" over a silent channel, and must start it in the tab. */
let settings: Settings = defaultSettings();

vi.mock('~/shared/messages', () => ({
  send: vi.fn(async (m: { type: string }) => {
    if (m.type === 'settings.get') return { type: 'settings', payload: settings };
    if (m.type === 'settings.set' && !refuse) {
      settings = { ...settings, pausedChannels: [] };
      return { type: 'settings', payload: settings };
    }
    if (m.type === 'stats.get') {
      return {
        type: 'stats',
        payload: {
          totalRequests: 3,
          totalCacheHits: 0,
          totalErrors: 0,
          byLang: {},
          byProvider: {},
          byChannel: {},
          charsSent: 0,
          todayKey: 'today',
          history: [],
        },
      };
    }
    return { type: 'none' };
  }),
}));

const { App } = await import('./App');

const sendMessage = vi.fn();
/** The worker refuses the write. */
let refuse = false;
function stubTab(waiting: boolean | 'none', setAnswer = false, paused?: boolean): void {
  sendMessage.mockReset();
  sendMessage.mockImplementation(async (_id: number, m: { type: string }) => {
    if (waiting === 'none') throw new Error('Could not establish connection');
    if (m.type === 'start.state') return { waiting, paused };
    if (m.type === 'start.set') return { waiting: setAnswer };
    return undefined;
  });
  vi.stubGlobal('chrome', {
    runtime: {
      getManifest: () => ({ version: '0.0.0' }),
      openOptionsPage: vi.fn(),
      getURL: (p: string) => `ext://${p}`,
    },
    tabs: {
      query: vi.fn(async () => [{ url: 'https://www.youtube.com/watch?v=kTestLive01', id: 7 }]),
      sendMessage,
      create: vi.fn(),
    },
  });
}

async function mount(): Promise<HTMLElement> {
  const root = document.createElement('div');
  document.body.append(root);
  render(<App />, root);
  for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0));
  return root;
}
const button = (root: HTMLElement, name: string) =>
  [...root.querySelectorAll('button')].find((b) => b.textContent === name);
const start = (root: HTMLElement) => button(root, 'Start');
const started = () => sendMessage.mock.calls.some(([, m]) => (m as { type: string }).type === 'start.set');
const CHANNEL = 'kTestLive01';

describe('popup, manual start', () => {
  beforeEach(() => {
    refuse = false;
    settings = { ...defaultSettings(), enabled: true, usageStatsAsked: true, startMode: 'manual' };
  });
  afterEach(() => {
    // Unmounted, not only removed: a pending timer would render again without `chrome`.
    for (const root of document.body.children) render(null, root);
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
  });

  it('shows the waiting card and starts the channel in the tab', async () => {
    stubTab(true);
    const root = await mount();
    // Never started is not paused: the reader paused nothing.
    expect(root.textContent).toContain('Not started on this channel');
    expect(root.textContent).not.toContain('Paused on this channel');
    // Like a pause: the stats card steps aside, or the popup passes the 600px a browser gives it (610 to 634 px, measured).
    expect(root.textContent).not.toContain('Today');
    start(root)!.click();
    for (let i = 0; i < 4; i++) await new Promise((r) => setTimeout(r, 0));
    expect(sendMessage).toHaveBeenCalledWith(7, { type: 'start.set' });
    expect(start(root)).toBeUndefined();
  });

  it('says a channel started then paused from the bar is paused, and resumes it', async () => {
    stubTab(true, false, true);
    const root = await mount();
    expect(root.textContent).toContain('Paused on this channel');
    expect(root.textContent).not.toContain('Not started on this channel');
    button(root, 'Resume')!.click();
    for (let i = 0; i < 4; i++) await new Promise((r) => setTimeout(r, 0));
    expect(started()).toBe(true);
    expect(button(root, 'Resume')).toBeUndefined();
  });

  it('resumes in one click a channel paused in the settings that also waits', async () => {
    settings = { ...settings, pausedChannels: [CHANNEL] };
    stubTab(true);
    const root = await mount();
    button(root, 'Resume')!.click();
    for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0));
    expect(started()).toBe(true);
    expect(button(root, 'Resume')).toBeUndefined();
    expect(button(root, 'Start')).toBeUndefined();
  });

  it('needs no second click when pressed before the tab has said that it waits', async () => {
    settings = { ...settings, pausedChannels: [CHANNEL] };
    stubTab(true);
    const answer = sendMessage.getMockImplementation()!;
    sendMessage.mockImplementation((id: number, m: { type: string }) => (m.type === 'start.state' ? new Promise(() => undefined) : answer(id, m)));
    button(await mount(), 'Resume')!.click();
    for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0));
    expect(started()).toBe(true);
  });

  it('never says "Not started" on the way from paused to started, nor when the tab does not answer', async () => {
    settings = { ...settings, pausedChannels: [CHANNEL] };
    stubTab(true);
    const root = await mount();
    let answer: (r: unknown) => void = () => undefined;
    sendMessage.mockImplementation(() => new Promise((ok) => (answer = ok)));
    button(root, 'Resume')!.click();
    for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0));
    expect(started()).toBe(true);
    expect(root.textContent).toContain('Paused on this channel');
    answer(undefined);
    for (let i = 0; i < 4; i++) await new Promise((r) => setTimeout(r, 0));
    expect(root.textContent).toContain('Paused on this channel');
  });

  it('starts nothing when the pause could not be lifted', async () => {
    settings = { ...settings, pausedChannels: [CHANNEL] };
    refuse = true;
    stubTab(true);
    const root = await mount();
    button(root, 'Resume')!.click();
    for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0));
    expect(started()).toBe(false);
    expect(button(root, 'Resume')).toBeDefined();
  });

  it('keeps the card when the tab says it is still waiting after the click', async () => {
    stubTab(true, true);
    const root = await mount();
    start(root)!.click();
    for (let i = 0; i < 4; i++) await new Promise((r) => setTimeout(r, 0));
    expect(start(root)).toBeDefined();
  });

  it('shows nothing once the channel is started', async () => {
    stubTab(false);
    expect(start(await mount())).toBeUndefined();
  });

  it('shows nothing in auto mode, even if the tab says waiting', async () => {
    settings = { ...settings, startMode: 'auto' };
    stubTab(true);
    expect(start(await mount())).toBeUndefined();
    // Auto mode has nothing to ask the tab.
    expect(sendMessage).not.toHaveBeenCalledWith(7, { type: 'start.state' });
  });

  it('shows nothing when the tab has no content script', async () => {
    stubTab('none');
    expect(start(await mount())).toBeUndefined();
  });
});
