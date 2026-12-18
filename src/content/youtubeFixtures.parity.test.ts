import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { emoji, messageRow, paidRow, roomMessage, youtubeChat } from './youtubeFixtures';

// The offline gates build their chat from test/e2e/youtube-dom.mjs, the unit tests from
// youtubeFixtures.ts. Same tags, same ids, same nesting, or a gate proves something the tests never saw.
type Dom = {
  messageRow: (t: string, u?: string, extra?: string) => string;
  paidRow: (t: string, u?: string, amount?: string) => string;
  roomMessage: (t: string) => string;
  emoji: (alt?: string) => string;
  youtubeChat: (rows: string, opts?: { composer?: boolean }) => string;
};
const dom = (await import(/* @vite-ignore */ pathToFileURL(resolve(process.cwd(), 'test/e2e/youtube-dom.mjs')).href)) as Dom;

// Row ids are serials, each module counting on its own.
const same = (s: string): string => s.replace(/ id="ChwKGkNLdGVzdHJvd\d+"/g, ' id="N"');

describe('the two fake YouTube chats', () => {
  it('draw a viewer message the same way', () => {
    expect(same(dom.messageRow('hello', '@someone', dom.emoji()))).toBe(same(messageRow('hello', '@someone', emoji())));
  });
  it('draw a Super Chat the same way', () => {
    expect(same(dom.paidRow('thanks', '@someone', '$2.00'))).toBe(same(paidRow('thanks', '@someone', '$2.00')));
  });
  it('draw a YouTube notice the same way', () => {
    expect(same(dom.roomMessage('rules'))).toBe(same(roomMessage('rules')));
  });
  it('draw the chat document the same way, signed out and signed in', () => {
    for (const composer of [false, true]) expect(dom.youtubeChat('', { composer })).toBe(youtubeChat('', { composer }));
  });
});
