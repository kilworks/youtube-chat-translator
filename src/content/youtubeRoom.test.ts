import { expect, it } from 'vitest';
import { channelLanguage } from './youtubeRoom';

// YouTube is the mainland China service: a room states no language, and its chat is Chinese.
it('says Chinese for any room', async () => {
  expect(await channelLanguage('100000000001')).toBe('zh');
});
