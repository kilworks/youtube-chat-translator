import { describe, expect, it } from 'vitest';
import { setChatWords } from './bidi';

const drawn = (text: string): HTMLElement => {
  const el = document.createElement('span');
  setChatWords(el, text);
  return el;
};
const names = (el: Element): string[] => Array.from(el.querySelectorAll('bdi')).map((b) => b.textContent ?? '');

describe('chat words around a mention', () => {
  it('sets each mention apart, so the words alone give the direction', () => {
    const el = drawn('@viewer_23 مرحبا كيف حالك');
    expect(el.dir).toBe('auto');
    expect(names(el)).toEqual(['@viewer_23']);
  });

  it('keeps the text itself unchanged, for the copy and the kept line', () => {
    for (const text of ['@viewer_23 שלום לכולם!', 'مرحبا @viewer_23، كيف حالك @Other', '@viewer_23', 'no name here', '']) {
      expect(drawn(text).textContent).toBe(text);
    }
  });

  it('finds a mention in the middle, before punctuation, and in another script', () => {
    expect(names(drawn('مرحبا @viewer_23، كيف حالك (@Other)'))).toEqual(['@viewer_23', '@Other']);
    expect(names(drawn('@하늘별 שלום'))).toEqual(['@하늘별']);
  });

  it('leaves an address and a lone @ alone', () => {
    expect(names(drawn('mail me: someone@example.com @ 5pm'))).toEqual([]);
  });

  it('leaves the at sign inside a link to the link', () => {
    const text = 'شاهد https://www.tiktok.com/@user/video/12 الآن';
    expect(names(drawn(text))).toEqual([]);
    expect(drawn(text).textContent).toBe(text);
    expect(names(drawn('ראה youtube.com/@chan/videos ו-@viewer_23'))).toEqual(['@viewer_23']);
  });

  it('draws again over what was there', () => {
    const el = drawn('@viewer_23 שלום');
    setChatWords(el, 'hello');
    expect(el.innerHTML).toBe('hello');
  });

  // Cut in two, "@mysite.com/drop" was drawn with its end before its start in an Arabic sentence.
  it('leaves an address typed after an at sign in one piece', () => {
    const el = document.createElement('span');
    setChatWords(el, 'مرحبا @mysite.com/drop و @name. شكرا');
    expect([...el.querySelectorAll('bdi')].map((b) => b.textContent)).toEqual(['@name']);
    expect(el.textContent).toBe('مرحبا @mysite.com/drop و @name. شكرا');
  });
});

describe('a right to left sentence that opens on a Latin name', () => {
  it.each([
    'Valorant لعبة رائعة!',
    'GG يا شباب',
    'Counter Strike رائعة جدا اليوم',
    'Kappa این خیلی خوب بود.',
    'Fortnite משחק ממש טוב!',
    '@viewer_23 GTA ممتعة',
    '7 PUBG بهترین بازی است',
    'Minecraft مُمْتِعَةٌ',
  ])('reads right to left: "%s"', (text) => {
    const el = drawn(text);
    expect(el.dir).toBe('rtl');
    expect(el.textContent).toBe(text);
  });

  it.each([
    'the word سلام means peace',
    'hello مرحبا my friends',
    '@مرحبا hello there',
    'مرحبا كيف حالك',
    'Valorant is great',
    'see https://example.com/a/b/c',
    '',
  ])('leaves the direction to the words: "%s"', (text) => {
    expect(drawn(text).dir).toBe('auto');
  });
});

describe('the direction, when a link or a mention is in the way', () => {
  it('keeps the address of a site typed with its at sign in one piece', () => {
    expect(names(drawn('see @stream.tv now'))).toEqual([]);
  });

  it('counts the words and not the link', () => {
    for (const text of ['Valorant مرحبا https://x.com/aaa/bbb/ccc', 'V مرحبا كيف x.com/aaa']) expect(drawn(text).dir, text).toBe('rtl');
  });

  it('leaves a sentence mostly left to right as it is', () => {
    expect(drawn('Valorant plays very good عربي لعبة').dir).toBe('auto');
  });

  it('says the language of the words, and takes it back without one', () => {
    const el = document.createElement('span');
    setChatWords(el, 'bonjour', 'fr');
    expect(el.lang).toBe('fr');
    setChatWords(el, 'bonjour');
    expect(el.hasAttribute('lang')).toBe(false);
  });
});

// The first letter of the address gave its direction to the whole Arabic sentence.
describe('a right to left sentence behind an address', () => {
  it.each(['https://example.com/a شاهد هذا الآن!', '@viewer_23 x.com/abc שלום לכולם', 'x.com/abc Valorant لعبة رائعة'])('reads right to left: "%s"', (text) => {
    const el = drawn(text);
    expect(el.dir).toBe('rtl');
    expect(el.textContent).toBe(text);
  });
});
