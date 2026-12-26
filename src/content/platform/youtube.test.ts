import { describe, expect, it, vi } from 'vitest';
import { afterEach } from 'vitest';
import { channelFromUrl, currentChannel, handleFromEntry, isReplayPage, liveFromEntry, PLATFORM_NAME } from './youtube';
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

describe('an entry of a list', () => {
  it.each([
    'https://www.youtube.com/watch?v=Zh-GjxsMfHs&t=30s',
    'https://youtu.be/Zh-GjxsMfHs?si=x',
    'youtube.com/live/Zh-GjxsMfHs',
    'm.youtube.com/watch?v=Zh-GjxsMfHs',
    'https://studio.youtube.com/live_chat?is_popout=1&v=Zh-GjxsMfHs',
    'Zh-GjxsMfHs',
  ])('leaves the live of %s, in its own case', (entry) => {
    expect(liveFromEntry(entry)).toBe('Zh-GjxsMfHs');
  });

  it.each([
    ['https://www.youtube.com/@Some.One/streams', 'Some.One'],
    ['youtube.com/@Some.One', 'Some.One'],
    ['https://www.youtube.com/@%E3%81%9F%E3%81%AA%E3%81%8B', '\u305f\u306a\u304b'],
    ['@Some.One', 'Some.One'],
    ['Some.One', 'Some.One'],
  ])('leaves the handle of %s', (entry, handle) => {
    expect(handleFromEntry(entry)).toBe(handle);
  });

  it('is empty for a page that names neither', () => {
    for (const entry of ['https://www.youtube.com/', 'https://www.youtube.com/@someone/live', 'https://www.youtube.com/live_chat?continuation=x', 'https://youtu.be/']) {
      expect(liveFromEntry(entry)).toBe('');
    }
    for (const entry of ['https://www.youtube.com/watch?v=Zh-GjxsMfHs', 'youtube.com/channel/UCabc', 'https://www.youtube.com/@%E3']) {
      expect(handleFromEntry(entry)).toBe('');
    }
  });
});

describe('the chat document', () => {
  afterEach(() => history.replaceState(null, '', '/'));

  it('takes the live from its own address in the pop-out chat', () => {
    history.replaceState(null, '', '/live_chat?is_popout=1&v=Zh-GjxsMfHs');
    expect(currentChannel()).toBe('Zh-GjxsMfHs');
    expect(isReplayPage()).toBe(false);
  });

  it.each([
    ['v=Zh-GjxsMfHs', 'Zh-GjxsMfHs'],
    ['continuation=xyz', 'live'],
  ])('keeps its first answer, whatever the address says next (%s)', async (query, live) => {
    vi.resetModules();
    const fresh = await import('./youtube');
    for (const q of [query, 'v=jfKfPfyJRdk', 'continuation=abc']) {
      history.replaceState(null, '', `/live_chat?${q}`);
      expect(fresh.currentChannel()).toBe(live);
    }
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
