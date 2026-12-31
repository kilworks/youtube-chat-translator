import { describe, expect, it } from 'vitest';
import { asRead, cacheKey, lowerShouted, lowerShoutedEnds, normalizeForKey, nameFromAddress, splitWords } from './normalize';

describe('lowerShouted', () => {
  it('lowers a line of several words typed all in capitals, and nothing else', () => {
    expect(lowerShouted('ALL U, WE BALL')).toBe('all u, we ball');
    expect(lowerShouted('\u041f\u0420\u0418\u0412\u0415\u0422 \u0412\u0421\u0415\u041c')).toBe('\u043f\u0440\u0438\u0432\u0435\u0442 \u0432\u0441\u0435\u043c');
    for (const t of ['CINEMA', 'I LOVE Paris', 'hello THERE', '\u3053\u3093\u306b\u3061\u306f \u4e16\u754c']) expect(lowerShouted(t)).toBe(t);
  });

  it('lowers a word shouted at its end in any other line', () => {
    expect(lowerShouted('letsGOOOO')).toBe('letsgoooo');
    expect(lowerShouted('noOOOO way he missed')).toBe('nooooo way he missed');
    for (const t of ['iPhone or macOS', 'letsGO', 'see x.com/abGGGG @joeOOOO', 'monkaSSS', 'AAAH no']) expect(lowerShouted(t)).toBe(t);
  });

  // Hangul, kana, Han, Arabic and Thai have no capitals: beside them, capitals are a name. Lowered, "US" and
  // "WHO" were read as "us" and "who".
  it('keeps an acronym beside words of a script without capitals', () => {
    for (const t of ['US \uc11c\ubc84', 'LG \uc774\uacbc\ub2e4 KBO', 'WHO \u304c\u8a00\u3063\u305f', 'AI \u7684\u58f0\u97f3', 'US \u0633\u064a\u0631\u0641\u0631', 'IT \u0e07\u0e32\u0e19']) expect(lowerShouted(t)).toBe(t);
    expect(lowerShouted('letsGOOOO \uac00\uc790')).toBe('letsgoooo \uac00\uc790');
    // The ordinal signs are letters without case, in lines typed in capitals.
    expect(lowerShouted('LA 1\u00aa VEZ')).toBe('la 1\u00aa vez');
  });

  it('keeps the Turkish letters when the line is known to be Turkish', () => {
    expect(lowerShouted('\u0130Y\u0130 AK\u015eAMLAR KIZLAR', 'tr')).toBe('iyi ak\u015famlar k\u0131zlar');
    // Unknown: no stray combining dot after the plain i.
    expect(lowerShouted('\u0130Y\u0130 GECELER')).toBe('iyi geceler');
  });
});

describe('normalizeForKey', () => {
  // A run of three identical digits used to collapse like an elongated letter, so
  // "1000" shared a key with "100" and the in-tab cache, read before any network
  // call, showed the earlier line's translation with the wrong number in it.
  it('keeps numbers that differ only by a digit run apart', () => {
    const lines = ['100 subs', '1000 subs', '10000 subs', '100000 subs'];
    expect(new Set(lines.map((t) => cacheKey(t, 'fr'))).size).toBe(lines.length);
    expect(cacheKey('555', 'en')).not.toBe(cacheKey('55', 'en'));
    expect(cacheKey('gg 3000 viewers', 'de')).not.toBe(cacheKey('gg 300 viewers', 'de'));
  });

  // "are you coming" typed, then "?": the preview kept the statement, and the message went out as one.
  // On the reading side a question replayed the statement seen before it, and the reverse.
  it('keeps a question apart from the same words said as a statement', () => {
    for (const [said, asked] of [
      ['you are coming', 'you are coming?'],
      ['vienes', '¿vienes'],
      ['来る', '来る？'],
      ['ستأتي', 'ستأتي؟'],
      ['no way', 'no way?! 😂'],
    ] as const) {
      expect(cacheKey(asked, 'fr'), asked).not.toBe(cacheKey(said, 'fr'));
    }
    expect(cacheKey('really???', 'fr')).toBe(cacheKey('Really?', 'fr'));
    expect(cacheKey('great!!', 'fr')).toBe(cacheKey('great', 'fr'));
    expect(cacheKey('why? because', 'fr')).toBe(cacheKey('why? because.', 'fr'));
  });

  // Every symbol at either end was stripped, so "nice 👍" and "nice 👎" shared a key, and the
  // second line was shown the first one's translation, thumb included. Measured on the free
  // Google endpoint (fr): each line of these pairs comes back with its own emoji, sign or unit.
  it('keeps lines apart that differ by an emoji, a sign or a unit at either end', () => {
    for (const [a, b] of [
      ['nice 👍', 'nice 👎'],
      ['I love you ❤️', 'I love you 💔'],
      ['thanks :)', 'thanks :('],
      ['it costs 50$', 'it costs 50€'],
      ['we are at 10%', 'we are at 10'],
      ['I code in C++', 'I code in C#'],
      ['-1 hp for him', '+1 hp for him'],
    ] as const) {
      expect(cacheKey(a, 'fr'), `${a} / ${b}`).not.toBe(cacheKey(b, 'fr'));
    }
  });

  it('still folds the end punctuation that changes nothing', () => {
    for (const [a, b] of [
      ['¿hola!', 'hola.'],
      ['"hello"', 'hello'],
      ['ok...', 'ok…'],
      ['thanks~', 'thanks'],
      ['好的。', '好的！'],
      ['شكرا،', 'شكرا'],
    ] as const) {
      expect(normalizeForKey(a), `${a} / ${b}`).toBe(normalizeForKey(b));
    }
  });

  it('still folds elongation, emoji runs and punctuation runs', () => {
    expect(normalizeForKey('goooood')).toBe(normalizeForKey('goood'));
    expect(normalizeForKey('LOOOOOL')).toBe(normalizeForKey('lool'));
    expect(normalizeForKey('wow 😂😂😂😂')).toBe(normalizeForKey('wow 😂😂😂'));
    expect(normalizeForKey('what???? no')).toBe(normalizeForKey('what??? no'));
  });
});

describe('nameFromAddress', () => {
  it.each([
    ['kick.com/some_name', 'some_name'],
    ['twitch.tv/some_name', 'some_name'],
    ['https://www.twitch.tv/some_name/videos?filter=all#x', 'some_name'],
    ['https://m.twitch.tv/some_name', 'some_name'],
    ['HTTPS://Kick.com/Some-Name/', 'Some-Name'],
    ['https://kick.com/popout/some_name/chat', 'some_name'],
    ['https://www.twitch.tv/popout/moderator/some_name/chat', 'some_name'],
    ['https://dashboard.twitch.tv/u/some_name/stream-manager', 'some_name'],
  ])('%s gives %s', (entry, name) => expect(nameFromAddress(entry)).toBe(name));

  it.each(['some_name', 'kick.com', 'notkick.com/some_name', 'clips.twitch.tv/some_name', 'example.com/some_name', ''])(
    'leaves "%s" as it is',
    (entry) => expect(nameFromAddress(entry)).toBe(entry),
  );

  // A page of one site may be somebody's name on the other: the entry left the list without a word.
  it.each([
    ['kick.com/turbo', 'turbo'], ['kick.com/prime', 'prime'], ['https://kick.com/embed', 'embed'], ['kick.com/u', 'u'],
    ['twitch.tv/community', 'community'], ['https://www.twitch.tv/clips', 'clips'],
  ])('%s is somebody there, and gives %s', (entry, name) => expect(nameFromAddress(entry)).toBe(name));

  it.each(['twitch.tv/turbo', 'twitch.tv/prime', 'kick.com/community', 'kick.com/drops/inventory', 'https://www.twitch.tv/directory', 'kick.com/category/games', 'twitch.tv/videos/123', 'kick.com/'])(
    '%s is nobody',
    (entry) => expect(nameFromAddress(entry)).toBe(''),
  );
});

describe('splitWords, a comma between two digits', () => {
  // It cuts only when both sides are words: "bet365,1xbet" is two, a number after a name is one.
  it('keeps one word when a side has no letter', () => {
    expect(splitWords('win10,50')).toEqual(['win10,50']);
    expect(splitWords('50,2win')).toEqual(['50,2win']);
  });
});

describe('the edges of the blocked words and the shouted ends', () => {
  it('cuts at a comma that starts the line or follows a letter and precedes a digit', () => {
    expect(splitWords(',fish')).toEqual(['fish']);
    expect(splitWords('casino,5star')).toEqual(['casino', '5star']);
    expect(splitWords('bet365,1xbet')).toEqual(['bet365', '1xbet']);
  });

  it('leaves emote names held in capitals, and lowers slang that is a word', () => {
    for (const t of ['monkaSSS', 'hahaHAAA', 'gigaCHADDD', 'kekwWWW', 'sadKEKWWW']) expect(lowerShoutedEnds(t), t).toBe(t);
    expect(lowerShoutedEnds('nopePPP')).toBe('nopeppp');
  });
});

describe('asRead', () => {
  it('joins an accent typed apart to its letter', () => {
    for (const line of ['ti\u1ebfng vi\u1ec7t', '\uc548\ub155\ud558\uc138\uc694', 'tt \u00e7a marche']) expect(asRead(line.normalize('NFD'))).toBe(line);
  });
});
