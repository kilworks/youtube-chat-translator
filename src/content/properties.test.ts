import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { defaultSettings, type Settings } from '~/shared/settings';
import { foldCase } from '~/shared/normalize';
import { parseChatContent } from './emoteParser';
import { hasBlockedKeyword, isNoise } from './filters';

/**
 * Property tests on the functions that read what strangers type. Example tests
 * cover the lines someone thought of; these throw thousands of generated lines
 * at them, Unicode of every plane, lone surrogates and the syntax each parser
 * looks for, mixed in.
 */

const RUNS = { numRuns: 2000 };
// 2000 lines of up to 1200 characters take seconds when the whole suite runs in parallel.
const SLOW = 60_000;

// Any UTF-16 code unit, lone surrogates included: a chat line is not always valid Unicode.
const anyUnit = fc.integer({ min: 0, max: 0xffff }).map((c) => String.fromCharCode(c));
const fragment = fc.oneof(
  fc.string({ unit: 'binary', maxLength: 40 }),
  fc.string({ unit: anyUnit, maxLength: 20 }),
  fc.constantFrom('[emote:', '[emote:123:', ']', '[emote:1:KEKW]', '!', '@', ' ', '\n', 'ـ', '́'),
);
const chatLine = fc.array(fragment, { maxLength: 40 }).map((p) => p.join('').slice(0, 1200));

const withKeywords = (blockedKeywords: string[]): Settings => ({ ...defaultSettings(), blockedKeywords });

describe('the readers of chat text', () => {
  it('never throw, whatever the line', async () => {
    await fc.assert(
      fc.property(chatLine, fc.array(chatLine, { maxLength: 5 }), (text, words) => {
        parseChatContent(text);
        isNoise(text);
        hasBlockedKeyword(text, withKeywords(words));
      }),
      RUNS,
    );
  }, SLOW);
});

describe('a blocked Latin word', () => {
  const word = fc.stringMatching(/^[A-Za-z]{1,12}$/);

  /** Disguises off: bold, wide and raised letters read as the plain ones, look-alikes read as letters, accents dropped, a held letter once. "l" is written like "i": both are "1". */
  const plain = (s: string): string =>
    foldCase(s.normalize('NFKD'))
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .replace(/[4@8390!|5$7l]/g, (c) => ({ 4: 'a', '@': 'a', 8: 'b', 3: 'e', 9: 'g', 0: 'o', '!': 'i', '|': 'i', 5: 's', $: 's', 7: 't', l: 'i' })[c]!)
      .replace(/1/g, 'i')
      .replace(/(.)\1+/gu, '$1');

  it('is never found in a line that does not contain it, disguised or not', async () => {
    await fc.assert(
      fc.property(chatLine, word, (text, w) => {
        fc.pre(!plain(text).includes(plain(w)));
        expect(hasBlockedKeyword(text, withKeywords([w]))).toBe(false);
      }),
      { ...RUNS, examples: [['ᴷ', 'k']] },
    );
  }, SLOW);

  it('is always found standing alone between spaces', async () => {
    await fc.assert(
      fc.property(chatLine, chatLine, word, (a, b, w) => {
        expect(hasBlockedKeyword(`${a} ${w} ${b}`, withKeywords([w]))).toBe(true);
      }),
      RUNS,
    );
  }, SLOW);
});
