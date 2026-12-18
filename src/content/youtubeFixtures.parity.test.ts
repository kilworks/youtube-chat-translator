import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { bottomRow, messageRow, roomMessage } from './youtubeFixtures';

// The offline gates build their chat from test/e2e/youtube-dom.mjs, the unit tests from
// youtubeFixtures.ts. Same classes, same nesting, or a gate proves something the tests never saw.
type Dom = {
  messageRow: (t: string, u?: string) => string;
  roomMessage: (t: string) => string;
  bottomRow: (k: 'like' | 'enter', u?: string) => string;
};
const dom = (await import(/* @vite-ignore */ pathToFileURL(resolve(process.cwd(), 'test/e2e/youtube-dom.mjs')).href)) as Dom;

const same = (s: string): string => s.replace(/data-index="\d+"/g, 'data-index="N"');

describe('the two fake YouTube chats', () => {
  it('draw a viewer message the same way', () => {
    expect(same(dom.messageRow('hello', 'someone'))).toBe(same(messageRow('hello', 'someone')));
  });
  it('draw a room message the same way', () => {
    expect(same(dom.roomMessage('rules'))).toBe(same(roomMessage('rules')));
  });
  it('draw the like and arrival notices the same way', () => {
    for (const k of ['like', 'enter'] as const) expect(dom.bottomRow(k, 'someone')).toBe(bottomRow(k, 'someone'));
  });
});
