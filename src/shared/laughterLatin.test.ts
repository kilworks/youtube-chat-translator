import { describe, expect, it } from 'vitest';
import { isLaughter, laughterLanguage } from './laughter';
import { isNoise, trimForEngine } from '~/content/filters';

describe('laughter as chats in Latin letters type it', () => {
  it.each([
    // Turkish, on s and j, and across the middle row of the keyboard
    'sjsj', 'sjsjsj', 'SJSJSJ', 'sjsjjsjs', 'ajsjsjs', 'Jsjsjjsjjs', 'dksjdksjd', 'ksjdksjs', 'KDJAJDHAJHDAJD', 'fjdkdkfk',
    // French
    'héhé', 'héhéhé', 'he\u0301he\u0301', 'mouahahaha', 'mouhahaha', 'xptdr', 'XPTDDDDR', 'mdrdr',
    // Everywhere
    'muahaha', 'buahahaha', 'bahahaha', 'BAHAHAHAH', 'wajaja', 'jajahahahah', 'HAHAHAHAP', 'HAHAHASDH', 'jojojo', 'xaxaxa', 'XDDDDSSS',
  ])('skips %s', (laugh) => expect(isNoise(laugh)).toBe(true));

  it.each(['mdr xd', 'mdrr mdrr', 'ptdrrr mdrrr', 'xddd xd', 'jajajaja xd', 'hahaha kkkk', 'lol XD 😂', 'haha, jajaja!'])(
    'skips laughs of several kinds: %s',
    (line) => expect(isNoise(line)).toBe(true),
  );

  it.each([
    'jojo', 'maharaja', 'hajjah', 'hajjaj', 'dajjal', 'ajaja', 'ajajan', 'ajajat', 'jajahan', 'jajka', 'jajanan', 'alaska', 'flasks', 'salads', 'fjells', 'dallas', 'mahal', 'bahasa', 'sjakk',
    'hé', 'moua', 'hoho', 'xaxa', 'sjs', 'js', 'mdr non', 'xd nie', 'haha no', 'lol what',
  ])('keeps %s', (words) => expect(isNoise(words)).toBe(false));

  it('leaves a Finnish driver in the sentence', () => expect(trimForEngine('hyv\u00e4 ajaja')).toBe('hyv\u00e4 ajaja'));

  it('gives no language to a laugh several languages type', () => {
    for (const laugh of ['sjsj', 'muahaha', 'jojojo', 'bahahaha']) expect(laughterLanguage(laugh)).toBeUndefined();
    expect(laughterLanguage('xptdr')).toBe('fr');
  });

  it('stays quick on a long line that ends badly', () => {
    const t0 = performance.now();
    for (const s of ['ha', 'sj', 'jo', 'xa', 'd', 'aj']) isLaughter(s.repeat(400) + '!?q');
    expect(performance.now() - t0).toBeLessThan(200);
  });
});

// "jaja" is eggs, or nerve, in Polish, and "yeah yeah" in German and Dutch: only the text sent there keeps it.
describe('jaja beside words', () => {
  it.each(['ale jaja', 'masz jaja', 'jaja sobie robisz', 'jaja klar'])('sends "%s" whole where it is a word', (line) => expect(trimForEngine(line, true)).toBe(line));
  it('cuts it elsewhere, and from the text whose language is read', () => {
    expect(trimForEngine('jaja que risa')).toBe('que risa');
    expect(trimForEngine('nie\u017ale jaja')).toBe('nie\u017ale');
    expect(trimForEngine('jajaja co to', true)).toBe('co to');
    expect(isNoise('jaja')).toBe(true);
  });
  it.each(['ma jaja', 'na jaja', 'za jaja', 'ya jaja', 'va jaja', 'ma, jaja'])('does not read "%s" as one long laugh', (line) => expect(isNoise(line)).toBe(false));
  it.each(['haha haha', 'jaja jaja', 'BAHAHA!!!', 'mdr xd', 'ha ha ha'])('still skips "%s"', (line) => expect(isNoise(line)).toBe(true));
});
