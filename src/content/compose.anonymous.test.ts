import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultSettings } from '~/shared/settings';
import { youtubeChat } from './youtubeFixtures';
import { ComposeController } from './compose';

// Without a YouTube account the chat shows a sign-in notice and no message box (recon
// 2026-12-14): nothing to write in, so nothing of ours may appear there.
vi.mock('~/shared/messages', () => ({ send: async () => ({ type: 'ack' }) }));

const settings = { ...defaultSettings(), composeEnabled: true, showComposerChip: true };
const ours = () => document.querySelectorAll('.kt-compose, .kt-chip').length;
let controller: ComposeController;

beforeEach(() => {
  vi.useFakeTimers();
  controller = new ComposeController(settings);
});

afterEach(() => {
  controller.stop();
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('the compose preview without an account', () => {
  it('mounts nothing, even after every retry', async () => {
    document.body.innerHTML = youtubeChat('');
    controller.start();
    await vi.advanceTimersByTimeAsync(40 * 500 + 1000);
    expect(ours()).toBe(0);
  });

  it('mounts the preview and the chip once there is a box to write in', async () => {
    document.body.innerHTML = youtubeChat('', { composer: true });
    controller.start();
    await vi.advanceTimersByTimeAsync(1000);
    expect(ours()).toBe(2);
  });
});
