import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultSettings } from '~/shared/settings';
import { youtubeChat, messageRow } from './youtubeFixtures';

/**
 * Two channel changes in quick succession: the broadcast language of the channel
 * left behind must not land on the new one when its answer comes last.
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

describe('channel change before the previous channel language arrived', () => {
  it('drops the late answer', async () => {
    vi.stubGlobal('chrome', {
      runtime: { id: 'kt', onMessage: { addListener: () => undefined }, getURL: (p: string) => p },
    });
    history.replaceState(null, '', '/live_chat?is_popout=1&v=aaaaaaaaaaa');
    document.body.innerHTML = youtubeChat('');
    vi.resetModules();
    await import('./index');
    await wait(50);
    history.replaceState(null, '', '/live_chat?is_popout=1&v=bbbbbbbbbbb');
    dispatchEvent(new PopStateEvent('popstate'));
    answers.get('bbbbbbbbbbb')!('de');
    answers.get('aaaaaaaaaaa')!('ja');
    await wait(0);
    expect(applied).toEqual([['bbbbbbbbbbb', 'de']]);
    // Let the route poll see the copy is gone before the environment is torn down.
    vi.unstubAllGlobals();
    await wait(600);
  });
});

// Review Focus 3: moving to another room without a page load, its chat replacing the first.
describe('a move to another YouTube room', () => {
  it('translates the first line of the new room, under the new room', async () => {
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
    expect(delivered).toContainEqual(['kTestLive02', '第二个房间的第一条消息']);
    vi.unstubAllGlobals();
    await wait(600);
  });

  // The path never changes on YouTube, only `?v=`: the poll compared paths and saw nothing until a line came.
  it('notices the new live by itself, with no message and no popstate', async () => {
    vi.stubGlobal('chrome', {
      runtime: { id: 'kt', onMessage: { addListener: () => undefined }, getURL: (p: string) => p },
    });
    history.replaceState(null, '', '/live_chat?is_popout=1&v=kTestLive40');
    document.body.innerHTML = youtubeChat('');
    vi.resetModules();
    await import('./index');
    await wait(50);
    expect(answers.has('kTestLive41')).toBe(false);
    history.pushState(null, '', '/live_chat?is_popout=1&v=kTestLive41');
    await vi.waitFor(() => expect(answers.has('kTestLive41')).toBe(true), { timeout: 3000 });
    vi.unstubAllGlobals();
    await wait(600);
  });

  // The new list already holds rows when the route is noticed: the first of them resets the
  // observer from inside its own attach, and the pair of that inner attach must not be orphaned.
  it('leaves one observer on the list after four moves', async () => {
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
    history.replaceState(null, '', '/live_chat?is_popout=1&v=kTestLive30');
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
