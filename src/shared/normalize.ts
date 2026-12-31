import { SLANG } from './glossary';

/**
 * Normalize chat text so cosmetic variations collapse to the same cache key.
 * Chat repeats heavily ("WWWW"/"wwww", "loooool"/"lool", trailing punctuation).
 * Collapsing them multiplies the cache hit-rate — the #1 lever against rate-limits.
 * Shared by the SW IndexedDB cache and the content-side memory cache so both
 * agree on what counts as "the same message".
 */

/** U+0307 COMBINING DOT ABOVE, built from its code point so the source stays ASCII. */
const COMBINING_DOT_ABOVE = String.fromCharCode(0x0307);

/**
 * Lowercase for comparison. JS lowercases Turkish capital I-with-dot to a plain
 * "i" followed by a combining dot, and how many of those a string carries depends
 * on how it was capitalised, so the same word in two cases stops comparing equal.
 * Dropping the mark restores that. It deliberately does NOT fold dotless i onto
 * plain i: those are separate letters, and folding them would be wrong in every
 * other language.
 */
export function foldCase(text: string): string {
  return text.toLowerCase().split(COMBINING_DOT_ABOVE).join('');
}

const MARKED: Record<string, string> = { ł: 'l', ı: 'i', đ: 'd', ø: 'o' };
/**
 * Small letters without their marks, as people type them in a hurry. Polish ł and Turkish ı are letters
 * of their own for Unicode, which has no accent to take off them, and are left unmarked like the others.
 */
export const withoutAccents = (text: string): string =>
  foldCase(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').replace(/[łıđø]/g, (c) => MARKED[c]!);

/** The same for a search made letter by letter: a Korean syllable half typed, or its first consonant alone, is found in the whole one. */
export const forSearch = (text: string): string => withoutAccents(text).normalize('NFKD');

/**
 * Characters that draw nothing. Chat add-ons end a message with one so that the same words can be
 * sent twice, and spammers cut a word with one. Not the joiners of an emoji or a Persian word.
 */
const UNSEEN = /\u034F|[\u00AD\u200B\u2060\uFEFF\u{E0000}]/gu;

/**
 * A message as it reads on screen: without the characters nobody sees, and one space between words. The two
 * Hangul fillers draw a space, and two of them named a French line Korean. An accent typed apart from its letter
 * joins it, or "tiếng" was read as two words, the second one Tagalog.
 */
export function asRead(text: string): string {
  return text.normalize('NFC').replace(UNSEEN, '').replace(/[\s\u3164\uFFA0]+/g, ' ').trim();
}

/** A comma of any script. */
const COMMA = /[,،，、]/u;
/** A comma that can sit inside a number: Latin, full-width, Arabic. Not the enumeration comma 、. */
const NUMBER_COMMA = /[,，،]/u;
/** What makes a piece of a line a word to block: a letter, a number, a symbol ($$$, ★) or an emoji, a flag included. */
const HAS_WORD = /[\p{L}\p{N}\p{S}\p{Extended_Pictographic}\p{Regional_Indicator}]/u;

/** Whether the comma at `i`, between two digits, cuts two words that each have a letter: "bet365,1xbet". */
function cutsBetweenDigits(line: string, i: number): boolean {
  const left = /[\p{L}\p{N}]+$/u.exec(line.slice(0, i))?.[0] ?? '';
  const right = /^[\p{L}\p{N}]+/u.exec(line.slice(i + 1))?.[0] ?? '';
  return /\p{L}/u.test(left) && /\p{L}/u.test(right);
}

/**
 * The words and phrases of one line of blocked words: "fish, spam" is two, and so are "fish, 🐟"
 * and "bet365,1xbet". The comma of every script counts, but not the one inside a number: cut,
 * "10,000 viewers" would block every "10" and "odds 2,5" every "5", in Latin, full-width or Arabic
 * commas. A piece of punctuation alone is dropped, since ":" would hide half the chat; when no piece
 * has a letter, number, symbol or emoji, the line stays whole, as ":,)" does.
 */
export function splitWords(line: string): string[] {
  const parts: string[] = [];
  let from = 0;
  for (let i = 0; i <= line.length; i++) {
    if (i < line.length) {
      if (!COMMA.test(line[i]!)) continue;
      if (NUMBER_COMMA.test(line[i]!) && /\p{Nd}/u.test(line[i - 1] ?? '') && /\p{Nd}/u.test(line[i + 1] ?? '') && !cutsBetweenDigits(line, i)) continue;
    }
    parts.push(line.slice(from, i).trim());
    from = i + 1;
  }
  const filled = parts.filter(Boolean);
  const words = filled.filter((s) => HAS_WORD.test(s));
  if (words.length) return words;
  return filled.length ? [line.trim()] : [];
}

/** The address of a channel or of its chat window, on either site, with the path that follows. */
const CHANNEL_ADDRESS = /^(?:https?:\/\/)?(?:(?:www|m|dashboard)\.)?(kick\.com|twitch\.tv)\/+([^?#]*)/i;
/**
 * For each site, what comes before the name in the address of a chat window, a player or a moderator
 * page, and the pages that hold no name. Apart: `turbo` is a page of Twitch and may be somebody on Kick.
 */
const PATHS: Record<string, { before: Set<string>; pages: Set<string> }> = {
  'kick.com': {
    before: new Set(['popout', 'moderator']),
    pages: new Set([
      'about', 'analytics', 'browse', 'categories', 'category', 'clips', 'community', 'community-guidelines', 'creator-program',
      'dashboard', 'drops', 'following', 'help', 'jobs', 'privacy', 'search', 'settings', 'subscriptions', 'terms-of-service', 'tos',
      'video', 'videos', 'vods', 'wallet',
    ]),
  },
  'twitch.tv': {
    before: new Set(['popout', 'moderator', 'embed', 'u']),
    pages: new Set([
      'directory', 'downloads', 'drops', 'following', 'friends', 'inventory', 'jobs', 'login', 'messages', 'p', 'payments',
      'prime', 'search', 'settings', 'signup', 'store', 'subscriptions', 'turbo', 'videos', 'wallet',
    ]),
  },
};

/**
 * The name in a list entry, which a reader often pastes as an address: `kick.com/name` and
 * `https://www.twitch.tv/name/videos?x=1` give `name`. Anything else comes back as it is, and
 * the address of a page that belongs to nobody comes back empty.
 */
export function nameFromAddress(entry: string): string {
  const [, site = '', path = ''] = CHANNEL_ADDRESS.exec(entry) ?? [];
  const paths = PATHS[site.toLowerCase()];
  if (!paths) return entry;
  const name = path.split('/').find((part) => part !== '' && !paths.before.has(part.toLowerCase())) ?? '';
  return paths.pages.has(name.toLowerCase()) ? '' : name.replace(/^@/, '');
}

/** What an emote name or a laugh starts with: "monkaSSS" and "hahaHAAA" are no words. */
const NO_WORD_STEM =
  'pepe|peepo|pepo|widepeepo|wide|monka|omega|cat|dog|blob|rat|duck|frog|bear|bunny|kek|lul|sadge|pog|feels|weird|okay|dank|gachi|giga|mega|hyper|gg|ez|' +
  'xd|lo+l|lmf?ao|rofl|mdr|uwu|owo|k+|rs(?:rs)*|(?:h[aeiu]|j[aeiu]|ah|eh|hue)+[hj]?';

/**
 * Chat slang that is an emote's name, held at its end in any case: "kekwWWW", "sadKEKWWW". Not the slang
 * that is also a word of a sentence ("nopePPP").
 */
const SLANG_WORDS = new Set(['based', 'cringe', 'ratio', 'ratioed', 'aware', 'unaware', 'chad', 'sheesh', 'malding', 'mald', 'clap', 'nope', 'icant', 'gyatt', 'gyat', 'rizz', 'tuff', 'aura', 'mewing', 'goon', 'goonin', 'edging', 'frfr', 'glhf', 'gget']);
const HELD_SLANG = [...SLANG]
  .filter((w) => /^[a-z]{4,}$/.test(w) && !SLANG_WORDS.has(w))
  .map((w) => `${w.replace(/[a-z]/g, (c) => `[${c}${c.toUpperCase()}]`)}${w.at(-1)!.toUpperCase()}+`)
  .join('|');

/**
 * A word whose end is held in capitals ("letsGOOOO", "noOOOO"), as a pattern without captures. It has the
 * shape of an emote name, but one capital held to the end is a shout: taken for an emote, "noOOOO way he
 * missed" reached a French reader as "la façon dont il a raté".
 */
export const SHOUTED_END = String.raw`(?!(?:${NO_WORD_STEM})[A-Z]|[a-z]*(?:${HELD_SLANG})\b)[a-z]{2,}[A-Z]*(?:${Array.from('abcdefghijklmnopqrstuvwxyz', (c) => `${c.toUpperCase()}{3,}${c}*`).join('|')})\b`;
/** Not inside a link or a name, where the case matters. */
const SHOUTED_END_RE = new RegExp(String.raw`(?<![/@.]\S*)\b${SHOUTED_END}`, 'g');

/** Those words in lower case: Google hands "letsGOOOO" back as "laisseGOOOO" and reads "letsgoooo". */
export function lowerShoutedEnds(text: string): string {
  return text.replace(SHOUTED_END_RE, (word) => word.toLowerCase());
}

/** A letter of a script without capitals. The ordinal signs of "1ª vez" are none. */
const CASELESS_LETTER = /(?![ªº])\p{Lo}/u;

/**
 * A line of several words typed all in capitals, in lower case for the engine, which
 * reads capitals as titles and acronyms ("ALL U" came back as "TOUS VOUS"). Blind
 * judged on 170 real chat lines in six languages: better 104 times, worse 32. One
 * word alone stays as typed (22 against 13, a toss-up). `lang` settles the Turkish i.
 * In any other line, only the words shouted at their end are lowered. So too beside Hangul, kana, Arabic or
 * any script without capitals: "US 서버" is the US server, and "us 서버" came back as "notre serveur".
 */
export function lowerShouted(text: string, lang?: string): string {
  if (text !== text.toUpperCase() || CASELESS_LETTER.test(text) || (text.match(/\p{L}+/gu)?.length ?? 0) < 2) return lowerShoutedEnds(text);
  return lang === 'tr' || lang === 'az' ? text.toLocaleLowerCase(lang) : foldCase(text);
}

export function normalizeForKey(text: string): string {
  return foldCase(text.trim())
    .normalize('NFKC')
    .replace(/\s+/g, ' ')
    // Digits are not elongation: collapsing them made "1000" and "100" one key, and
    // both caches replayed the first line's translation with the wrong number.
    .replace(/(\P{N})\1{2,}/gu, '$1$1')
    // The end punctuation that says nothing: "¿hola!" = "hola" = "hola.".
    .replace(END_MARKS, '');
}

/**
 * What normalizeForKey takes off both ends: stops, commas, exclamation and question
 * marks, quotes, ellipses, a cosmetic tilde, in the scripts chat types them in.
 *
 * Not every symbol, which is what this was: "nice 👍" and "nice 👎" then shared a key,
 * so did "thanks :)" and "thanks :(", "50$" and "50€", "-1 hp" and "+1 hp", and both
 * caches showed the second line the first one's translation. The free Google endpoint
 * hands each of them back with its own emoji, sign or unit. A question keeps its own
 * key through cacheKey, which reads the raw line.
 */
const END_MARKS = /^[\s.,!¡?¿;:…~'"«»“”„‘’。、！？，；：～؟،]+|[\s.,!¡?¿;:…~'"«»“”„‘’。、！？，；：～؟،]+$/gu;

/** A question mark among the punctuation normalizeForKey strips at the ends (an opening one counts too). */
const ASKED = /^[\s\p{P}\p{S}]*[¿?？؟]|[?？؟][\s\p{P}\p{S}]*$/u;

/**
 * A question and the same words said as a statement translate differently, so they
 * never share an answer. The other end punctuation changes nothing worth a request.
 */
export function cacheKey(text: string, targetLang: string): string {
  return `${keyPrefix(targetLang)}${normalizeForKey(text)}${ASKED.test(text) ? '?' : ''}`;
}

/**
 * How every key for `targetLang` begins, the start of the range the worker warms.
 *
 * `fr:2:`, not the `fr::` of the keys written before END_MARKS: those folded "nice 👍"
 * onto "nice", and a plain "nice" read under its old key would replay "sympa 👍" for
 * as long as the stored answer lives. The old ones are never read again and age out.
 */
export function keyPrefix(targetLang: string): string {
  return `${targetLang}:2:`;
}
