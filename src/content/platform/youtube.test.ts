import { describe, expect, it, vi } from 'vitest';
import { afterEach } from 'vitest';
import { channelFromUrl, currentChannel, isReplayPage, PLATFORM_NAME } from './youtube';
import { detectExtensions } from './detect';

describe('channelFromUrl', () => {
  it('names a live by its video id, from every address a live or its chat has', () => {
    expect(channelFromUrl('https://www.youtube.com/watch?v=jfKfPfyJRdk')).toBe('jfKfPfyJRdk');
    expect(channelFromUrl('https://www.youtube.com/watch?v=jfKfPfyJRdk&t=30s')).toBe('jfKfPfyJRdk');
    expect(channelFromUrl('https://www.youtube.com/live/jfKfPfyJRdk?si=x')).toBe('jfKfPfyJRdk');
    expect(channelFromUrl('https://www.youtube.com/live_chat?is_popout=1&v=Zh-GjxsMfHs')).toBe('Zh-GjxsMfHs');
    expect(channelFromUrl('https://www.youtube.com/live_chat_replay?v=EvQsm3loY4I')).toBe('EvQsm3loY4I');
  });

  it('keeps a chat without a video id under one shared key', () => {
    expect(channelFromUrl('https://www.youtube.com/live_chat?continuation=0ofMyAOEARpeQ2lr')).toBe('live');
    expect(channelFromUrl('https://www.youtube.com/live_chat_replay?continuation=op2w0wRy')).toBe('live');
  });

  it('names nothing off a live', () => {
    expect(channelFromUrl('https://www.youtube.com/')).toBeUndefined();
    expect(channelFromUrl('https://www.youtube.com/results?search_query=x')).toBeUndefined();
    expect(channelFromUrl('https://www.youtube.com/@someone/streams')).toBeUndefined();
    expect(channelFromUrl('https://www.youtube.com/watch?v=short')).toBeUndefined();
    expect(channelFromUrl('not a url')).toBeUndefined();
  });
});

describe('the chat document', () => {
  afterEach(() => history.replaceState(null, '', '/'));

  it('takes the live from its own address in the pop-out chat', () => {
    history.replaceState(null, '', '/live_chat?is_popout=1&v=Zh-GjxsMfHs');
    expect(currentChannel()).toBe('Zh-GjxsMfHs');
    expect(isReplayPage()).toBe(false);
  });

  it('keeps the first live named, whatever the address says next', async () => {
    vi.resetModules();
    const fresh = await import('./youtube');
    const at = (query: string): string | undefined => {
      history.replaceState(null, '', `/live_chat?${query}`);
      return fresh.currentChannel();
    };
    expect(at('continuation=xyz')).toBe('live');
    expect(at('v=Zh-GjxsMfHs')).toBe('Zh-GjxsMfHs');
    expect(at('v=jfKfPfyJRdk')).toBe('Zh-GjxsMfHs');
    expect(at('continuation=xyz')).toBe('Zh-GjxsMfHs');
  });

  it('knows a recorded chat by its path', () => {
    history.replaceState(null, '', '/live_chat_replay?continuation=op2w0wRy');
    expect(isReplayPage()).toBe(true);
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
