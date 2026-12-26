import { afterEach, describe, expect, it } from 'vitest';
import { KeptWords } from './keptWords';
import { extractMessageText, extractUsername } from './selectors';
import { messageRow, youtubeChat } from './youtubeFixtures';

const mount = (text: string, author: string): Element => {
  document.body.innerHTML = youtubeChat(messageRow(text, author));
  return document.querySelector('yt-live-chat-text-message-renderer')!;
};

afterEach(() => {
  document.body.innerHTML = '';
});

describe('a name read from a real chat row', () => {
  it('is kept when typed with its capitals and without its at sign, though the row gives it in small letters', () => {
    const k = new KeptWords();
    for (const [name, body] of [['@BobTheBuilder', 'hello chat'], ['@3rd', 'hi'], ['@100k', 'yo']] as const) {
      k.noteAuthor('chat', extractUsername(mount(body, name))!);
    }
    const line = extractMessageText(mount('gg BobTheBuilder, the 3rd time, 100k views', '@ana'));
    expect(k.keep('chat', line, []).links).toEqual(['BobTheBuilder']);
  });
});
