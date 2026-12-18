import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { sendMock } = vi.hoisted(() => ({ sendMock: vi.fn() }));
vi.mock('~/shared/messages', () => ({ send: sendMock }));

import { ChatObserver } from './observer';
import { TranslationPipeline } from './pipeline';
import { defaultSettings, type Settings } from '~/shared/settings';
import { bottomRow, youtubeChat, emoji, messageRow, roomMessage } from './youtubeFixtures';

/**
 * The chat as the content script runs it on YouTube: the real observer hands rows to the real
 * pipeline, which writes into the real row; only the service worker is a stand-in, answering
 * `EN:<text>` for every line.
 */
const flush = () => new Promise((ok) => setTimeout(ok, 30));
const translateCalls = () => sendMock.mock.calls.filter((c) => c[0]?.type === 'translate');
// The block also holds the re-translate button and the provider tag: read the translation alone.
const translations = () =>
  [...document.querySelectorAll('.kt-translation')].map((e) => {
    const copy = e.cloneNode(true) as Element;
    copy.querySelectorAll('.kt-retry, .kt-provider, .kt-src-flag').forEach((x) => x.remove());
    return copy.textContent?.trim();
  });

let observer: ChatObserver | undefined;

function run(over: Partial<Settings> = {}): void {
  const pipeline = new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'en', pauseWhenHidden: false, ...over });
  observer = new ChatObserver((m) => {
    void pipeline.onDomMessage({ ...m, channel: '100000000001', username: m.usernameGuess ?? '', isBot: false });
  });
  observer.start();
}

const rowsHolder = (): Element => document.querySelector('[data-index]')!.parentElement!;

beforeEach(() => {
  sendMock.mockReset();
  sendMock.mockImplementation((msg: { type: string; payload?: { text?: string } }) =>
    Promise.resolve({
      type: 'translate.result',
      payload: { ok: true, result: { translatedText: `EN:${msg.payload?.text ?? ''}`, detectedLang: 'zh', provider: 'google' } },
    }),
  );
});

afterEach(() => {
  observer?.stop();
  observer = undefined;
  document.body.innerHTML = '';
});

// Review Focus 1: YouTube was not seen reusing a row (recon2), but a virtual list may.
describe('a translated row whose text is replaced where it stands', () => {
  it('carries exactly one translation, the one of its new text', async () => {
    document.body.innerHTML = youtubeChat(messageRow('今天的直播真的很好看', '观众甲'));
    run();
    await flush();
    expect(translations()).toEqual(['EN:今天的直播真的很好看']);
    document.querySelector('.webcast-chatroom___content-with-emoji-text')!.textContent = '主播唱歌的声音太好听了';
    await flush();
    expect(translations()).toEqual(['EN:主播唱歌的声音太好听了']);
  });

  const A = '今天的直播真的很好看';
  const B = '主播唱歌的声音太好听了';
  const body = (): Element => document.querySelector('.webcast-chatroom___content-with-emoji-text')!;
  const start = async (): Promise<void> => {
    document.body.innerHTML = youtubeChat(messageRow(A, '观众甲'));
    run();
    await flush();
    expect(translations()).toEqual([`EN:${A}`]);
  };

  it.each(['666', '关注了'])('loses the old translation when the new text is left alone: %s', async (next) => {
    await start();
    body().textContent = next;
    await flush();
    expect(translations()).toEqual([]);
  });

  it('loses the old translation when only an emoji is left', async () => {
    await start();
    body().parentElement!.innerHTML = emoji();
    await flush();
    expect(translations()).toEqual([]);
  });

  it('loses the reason the previous line was left alone', async () => {
    await start();
    body().textContent = '666';
    await flush();
    const block = document.querySelector('.webcast-chatroom___item-wrapper > div')!;
    expect(block.hasAttribute('title')).toBe(true);
    body().textContent = '关注了';
    await flush();
    expect(block.hasAttribute('title')).toBe(false);
  });

  it('shows again when the blocked line it held gives way to a notice', async () => {
    document.body.innerHTML = youtubeChat(messageRow(A, '观众甲'));
    run({ blockedKeywords: ['直播'] });
    await flush();
    const row = document.querySelector<HTMLElement>('.webcast-chatroom___item')!;
    expect(row.style.display).toBe('none');
    body().textContent = '关注了';
    await flush();
    expect(row.style.display).toBe('');
  });

  it('is translated again when it comes back to a text it already held', async () => {
    await start();
    body().textContent = B;
    await flush();
    body().textContent = A;
    await flush();
    expect(translations()).toEqual([`EN:${A}`]);
  });

  // React writes a lone text child through nodeValue: no node is added or removed.
  it('follows a text node rewritten in place', async () => {
    await start();
    body().firstChild!.nodeValue = B;
    await flush();
    expect(translations()).toEqual([`EN:${B}`]);
  });

  it('does not read the row again when the text of our own translation changes', async () => {
    await start();
    const read = vi.spyOn(document.querySelector('.webcast-chatroom___item')!, 'querySelectorAll');
    document.querySelector('.kt-translation [dir]')!.firstChild!.nodeValue = 'x';
    await flush();
    expect(read).not.toHaveBeenCalled();
  });
});

// Review Focus 2.
describe('lines that are not a viewer speaking', () => {
  it('never reach the translator: like and arrival notices, room announcements', async () => {
    document.body.innerHTML = youtubeChat(messageRow('大家晚上好呀朋友们', '观众甲'));
    run();
    await flush();
    const before = translateCalls().length;
    const bottom = document.querySelector('.webcast-chatroom___bottom-message')!;
    for (let i = 0; i < 25; i++) {
      bottom.insertAdjacentHTML('beforeend', bottomRow(i % 2 ? 'like' : 'enter'));
      rowsHolder().insertAdjacentHTML('beforeend', roomMessage('欢迎来到直播间！请遵守社区规范'));
    }
    await flush();
    expect(translateCalls().length - before).toBe(0);
  });

  // recon2: the follow notice is drawn exactly like a message, only its words tell it apart.
  // The gift wording was never seen without an account: these rows are made up.
  it.each(['关注了', '为主播点赞了', '送出了 1 个小心心', '送出小心心 x10', '送出了玫瑰×3'])('nor does a notice drawn as a message: %s', async (notice) => {
    document.body.innerHTML = youtubeChat(messageRow(notice, '星*****'));
    run();
    await flush();
    expect(translateCalls()).toHaveLength(0);
  });

  it.each(['我刚刚关注了主播', '送出去的礼物还能退回来吗', '送出的福袋什么时候开奖'])(
    'a viewer who writes about following or giving is still translated: %s',
    async (text) => {
      document.body.innerHTML = youtubeChat(messageRow(text, '观众甲'));
      run();
      await flush();
      expect(translations()).toEqual([`EN:${text}`]);
    },
  );
});

// YouTube masks most of a name (星*****): two viewers can show the very same mask.
describe('the same line from five masked viewers', () => {
  it('is asked once and shown under all five', async () => {
    document.body.innerHTML = youtubeChat(messageRow('大家晚上好呀朋友们', '观众甲'));
    run();
    await flush();
    const before = translateCalls().length;
    for (let i = 0; i < 5; i++) {
      rowsHolder().insertAdjacentHTML('beforeend', messageRow('这个游戏我也玩过的', '用*****'));
      await flush();
    }
    expect(translateCalls().length - before).toBe(1);
    expect(translations().filter((t) => t === 'EN:这个游戏我也玩过的')).toHaveLength(5);
  });
});
