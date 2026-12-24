import { afterEach, expect, it, vi } from 'vitest';
import { defaultSettings } from '~/shared/settings';
import { messageRow, youtubeChat } from './youtubeFixtures';

/**
 * A live left to start on demand is not translated, yet its chat is still read so that starting it
 * picks up the lines on screen. A deleted message there must not be drawn back: the extension is idle.
 */
const manual = { ...defaultSettings(), enabled: true, keepDeleted: true, startMode: 'manual' as const };
vi.mock('~/shared/settingsClient', () => ({
  fetchSettings: () => Promise.resolve(manual),
  patchSettings: () => Promise.resolve(manual),
  watchSettings: () => () => undefined,
}));

const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

afterEach(() => {
  vi.unstubAllGlobals();
});

it('keeps nothing on a live that was not started', async () => {
  vi.stubGlobal('chrome', {
    runtime: { id: 'kt', onMessage: { addListener: () => undefined }, getURL: (p: string) => p, sendMessage: () => Promise.resolve(undefined) },
  });
  history.replaceState(null, '', '/live_chat?v=abcdefghijk');
  document.body.innerHTML = youtubeChat(messageRow('hola amigos', 'bob'));
  await import('./index');
  await wait(50);
  const row = document.querySelector('yt-live-chat-text-message-renderer')!;
  row.setAttribute('is-deleted', '');
  await wait(20);
  expect(document.querySelector('.kt-kept')).toBeNull();
  vi.unstubAllGlobals();
  await wait(600);
});
