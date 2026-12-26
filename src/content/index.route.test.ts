import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultSettings } from '~/shared/settings';
import { youtubeChat, messageRow } from './youtubeFixtures';

/**
 * A chat document has one live for good, named or not: an address that names another one
 * changes nothing, neither the lines nor the language asked for.
 */
vi.mock('~/shared/settingsClient', () => ({
  fetchSettings: () => Promise.resolve({ ...defaultSettings(), enabled: true }),
  patchSettings: () => Promise.resolve(defaultSettings()),
  watchSettings: () => () => undefined,
}));
const answers = new Map<string, (lang: string) => void>();
vi.mock('./youtubeRoom', () => ({
  channelLanguage: (slug: string) => new Promise<string>((ok) => answers.set(slug, ok)),
}));
const applied: [string, string | undefined][] = [];
const delivered: [string, string][] = [];
vi.mock('./pipeline', () => ({
  TranslationPipeline: class {
    setChannelLang(slug: string, lang: string | undefined): void {
      applied.push([slug, lang]);
    }
    dispose(): void {}
    updateSettings(): void {}
    resetLangBlocked(): void {}
    reapplyBlocked(): void {}
    onWordlessRow(): void {}
    recentDecisions(): unknown[] {
      return [];
    }
    onDomMessage(m: { channel: string; text: string }): Promise<void> {
      delivered.push([m.channel, m.text]);
      return Promise.resolve();
    }
  },
}));

const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the address of a chat document', () => {
  it('naming another live, leaves the lines to the live it opened with', async () => {
    vi.stubGlobal('chrome', {
      runtime: { id: 'kt', onMessage: { addListener: () => undefined }, getURL: (p: string) => p },
    });
    history.replaceState(null, '', '/live_chat?is_popout=1&v=kTestLive01');
    document.body.innerHTML = youtubeChat(messageRow('第一个房间的消息内容', '观众甲'));
    vi.resetModules();
    await import('./index');
    await wait(50);
    history.pushState(null, '', '/live_chat?is_popout=1&v=kTestLive02');
    document.body.innerHTML = youtubeChat(messageRow('第二个房间的第一条消息', '观众乙'));
    await wait(1500);
    expect(delivered).toContainEqual(['kTestLive01', '第二个房间的第一条消息']);
    vi.unstubAllGlobals();
    await wait(600);
  });

  it('naming a live after the chat opened, asks nothing for it and keeps the late language answer', async () => {
    vi.stubGlobal('chrome', {
      runtime: { id: 'kt', onMessage: { addListener: () => undefined }, getURL: (p: string) => p },
    });
    history.replaceState(null, '', '/live_chat?continuation=xyz');
    document.body.innerHTML = youtubeChat('');
    vi.resetModules();
    await import('./index');
    await wait(50);
    applied.length = 0;
    history.pushState(null, '', '/live_chat?is_popout=1&v=kTestLive41');
    dispatchEvent(new PopStateEvent('popstate'));
    await wait(600);
    expect(answers.has('kTestLive41')).toBe(false);
    answers.get('live')!('ja');
    await wait(0);
    expect(applied).toEqual([['live', 'ja']]);
    // Let the route poll see the copy is gone before the environment is torn down.
    vi.unstubAllGlobals();
    await wait(600);
  });

  // Each new list already holds rows when the observer moves to it: the pair on the old list must go.
  it('leaves one observer on the list after four new lists', async () => {
    const live = new Map<MutationObserver, Node[]>();
    class Counting extends MutationObserver {
      override observe(node: Node, options?: MutationObserverInit): void {
        live.set(this, [...(live.get(this) ?? []), node]);
        super.observe(node, options);
      }
      override disconnect(): void {
        live.delete(this);
        super.disconnect();
      }
    }
    const watching = (match: (n: Node) => boolean) => [...live.values()].filter((nodes) => nodes.some(match)).length;
    const onList = () => watching((n) => n instanceof Element && n.matches('yt-live-chat-item-list-renderer #item-scroller'));
    const onBody = () => watching((n) => n === document.body);
    vi.stubGlobal('MutationObserver', Counting);
    vi.stubGlobal('chrome', {
      runtime: { id: 'kt', onMessage: { addListener: () => undefined }, getURL: (p: string) => p },
    });
    history.replaceState(null, '', '/live_chat?continuation=xyz');
    document.body.innerHTML = youtubeChat(messageRow('第一个房间的消息内容', '观众甲'));
    vi.resetModules();
    await import('./index');
    await wait(50);
    const bodyAtStart = onBody();
    expect(onList()).toBe(1);
    for (let i = 1; i <= 4; i++) {
      history.pushState(null, '', `/live_chat?is_popout=1&v=kTestLive3${i}`);
      document.body.innerHTML = youtubeChat(messageRow(`第${i}个房间的第一条消息内容`, '观众乙'));
      await wait(600);
    }
    expect([onList(), onBody()]).toEqual([1, bodyAtStart]);
    vi.unstubAllGlobals();
    await wait(600);
  });
});
