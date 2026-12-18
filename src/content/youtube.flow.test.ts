import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { sendMock } = vi.hoisted(() => ({ sendMock: vi.fn() }));
vi.mock('~/shared/messages', () => ({ send: sendMock }));

import { ChatObserver } from './observer';
import { TranslationPipeline } from './pipeline';
import { defaultSettings, type Settings } from '~/shared/settings';
import { youtubeChat, emoji, messageRow, paidRow, roomMessage } from './youtubeFixtures';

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
    void pipeline.onDomMessage({ ...m, channel: 'kTestLive01', username: m.usernameGuess ?? '', isBot: false });
  });
  observer.start();
}

const rowsHolder = (): Element => document.querySelector('#items')!;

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

// YouTube was not seen reusing a row (recon 2026-12-18), but nothing forbids it.
describe('a translated row whose text is replaced where it stands', () => {
  it('carries exactly one translation, the one of its new text', async () => {
    document.body.innerHTML = youtubeChat(messageRow('今天的直播真的很好看', '观众甲'));
    run();
    await flush();
    expect(translations()).toEqual(['EN:今天的直播真的很好看']);
    document.querySelector('#message')!.textContent = '主播唱歌的声音太好听了';
    await flush();
    expect(translations()).toEqual(['EN:主播唱歌的声音太好听了']);
  });

  const A = '今天的直播真的很好看';
  const B = '主播唱歌的声音太好听了';
  const body = (): Element => document.querySelector('#message')!;
  const start = async (): Promise<void> => {
    document.body.innerHTML = youtubeChat(messageRow(A, '观众甲'));
    run();
    await flush();
    expect(translations()).toEqual([`EN:${A}`]);
  };

  it.each(['666', 'said hi'])('loses the old translation when the new text is left alone: %s', async (next) => {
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
    const block = document.querySelector('yt-live-chat-text-message-renderer #content')!;
    expect(block.hasAttribute('title')).toBe(true);
    body().textContent = 'said hi';
    await flush();
    expect(block.hasAttribute('title')).toBe(false);
  });

  it('shows again when the blocked line it held gives way to a notice', async () => {
    document.body.innerHTML = youtubeChat(messageRow(A, '观众甲'));
    run({ blockedKeywords: ['直播'] });
    await flush();
    const row = document.querySelector<HTMLElement>('yt-live-chat-text-message-renderer')!;
    expect(row.style.display).toBe('none');
    body().textContent = 'said hi';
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
    const read = vi.spyOn(document.querySelector('yt-live-chat-text-message-renderer')!, 'querySelectorAll');
    document.querySelector('.kt-translation [dir]')!.firstChild!.nodeValue = 'x';
    await flush();
    expect(read).not.toHaveBeenCalled();
  });
});

describe('lines that are not a viewer speaking', () => {
  it('never reach the translator: YouTube notices arriving among the messages', async () => {
    document.body.innerHTML = youtubeChat(messageRow('大家晚上好呀朋友们', '@viewer-one'));
    run();
    await flush();
    const before = translateCalls().length;
    for (let i = 0; i < 25; i++) rowsHolder().insertAdjacentHTML('beforeend', roomMessage('Bienvenue dans le chat en direct !'));
    await flush();
    expect(translateCalls().length - before).toBe(0);
  });

  // The greeting is drawn exactly like a message, only its words tell it apart.
  it.each(['said hi', 'a dit bonjour'])('nor does the greeting drawn as a message: %s', async (notice) => {
    document.body.innerHTML = youtubeChat(messageRow(notice, '@viewer-one'));
    run();
    await flush();
    expect(translateCalls()).toHaveLength(0);
  });

  it('a viewer who writes about saying hello is still translated', async () => {
    document.body.innerHTML = youtubeChat(messageRow('il nous a dit bonjour hier', '@viewer-one'));
    run();
    await flush();
    expect(translations()).toEqual(['EN:il nous a dit bonjour hier']);
  });

  it('a Super Chat is translated under its message', async () => {
    document.body.innerHTML = youtubeChat(paidRow('merci beaucoup pour le direct', '@viewer-two'));
    run();
    await flush();
    expect(translations()).toEqual(['EN:merci beaucoup pour le direct']);
    expect(document.querySelector('.kt-translation')?.closest('#header')).toBeNull();
  });
});

describe('the same line from five viewers', () => {
  it('is asked once and shown under all five', async () => {
    document.body.innerHTML = youtubeChat(messageRow('大家晚上好呀朋友们', '@viewer-one'));
    run();
    await flush();
    const before = translateCalls().length;
    for (let i = 0; i < 5; i++) {
      rowsHolder().insertAdjacentHTML('beforeend', messageRow('这个游戏我也玩过的', `@viewer-${i}`));
      await flush();
    }
    expect(translateCalls().length - before).toBe(1);
    expect(translations().filter((t) => t === 'EN:这个游戏我也玩过的')).toHaveLength(5);
  });
});
