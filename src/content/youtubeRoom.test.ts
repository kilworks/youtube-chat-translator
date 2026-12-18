import { expect, it } from 'vitest';
import { channelLanguage } from './youtubeRoom';

// A live's chat states no language: none is guessed, compose 'auto' falls back to English.
it('names no language for any live', async () => {
  expect(await channelLanguage('jfKfPfyJRdk')).toBeUndefined();
});
