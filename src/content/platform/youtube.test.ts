import { describe, expect, it } from 'vitest';
import { channelFromPath, PLATFORM_NAME } from './youtube';
import { detectExtensions } from './detect';

describe('channelFromPath', () => {
  it('reads the room id of a live page', () => {
    expect(channelFromPath('/100000000001')).toBe('100000000001');
    expect(channelFromPath('/100000000001/')).toBe('100000000001');
  });

  // Only numeric rooms were seen (recon 2026-12-14); a named one is not ruled out, and the
  // shared tests (sister.txt) key a channel by a word.
  it('reads a room named by a word as well', () => {
    expect(channelFromPath('/chaine')).toBe('chaine');
    expect(channelFromPath('/some_room')).toBe('some_room');
  });

  it('names no room on the home page, a category or a search', () => {
    expect(channelFromPath('/')).toBeUndefined();
    expect(channelFromPath('')).toBeUndefined();
    expect(channelFromPath('/search')).toBeUndefined();
    expect(channelFromPath('/category/1_2_3_4')).toBeUndefined();
    expect(channelFromPath('/search/abc')).toBeUndefined();
    expect(channelFromPath('/100000000001/extra')).toBeUndefined();
  });
});

describe('the YouTube platform', () => {
  it('names itself', () => {
    expect(PLATFORM_NAME).toBe('YouTube');
  });

  // YouTube has no third-party chat extensions: nothing on its page must read as one.
  it('sees no chat extension on a YouTube page, even one carrying look-alike classes', () => {
    document.body.innerHTML = '<div class="seventv-chat-list"><span class="ffz-badge bttv-x"></span></div>';
    expect(detectExtensions()).toEqual({ seventv: false, bttv: false, ffz: false });
  });
});
