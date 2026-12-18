import { expect, it } from 'vitest';
import { COMMON_BOTS, YOUTUBE_BOTS } from './bots';

// A Twitch or Kick bot name on YouTube is a viewer, who would be silenced for nothing.
it('ignores nobody by name: no chat bot was seen on YouTube', () => {
  expect(YOUTUBE_BOTS).toHaveLength(0);
  expect(COMMON_BOTS.size).toBe(0);
});
