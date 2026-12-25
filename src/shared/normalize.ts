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

/**
 * Characters that draw nothing. Chat add-ons end a message with one so that the same words can be
 * sent twice, and spammers cut a word with one. Not the joiners of an emoji or a Persian word.
 */
const UNSEEN = /\u034F|[\u00AD\u200B\u2060\uFEFF\u{E0000}]/gu;

/** A message as it reads on screen: without the characters nobody sees, and one space between words. */
export function asRead(text: string): string {
  return text.replace(UNSEEN, '').replace(/\s+/g, ' ').trim();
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

/**
 * A line of several words typed all in capitals, in lower case for the engine, which
 * reads capitals as titles and acronyms ("ALL U" came back as "TOUS VOUS"). Blind
 * judged on 170 real chat lines in six languages: better 104 times, worse 32. One
 * word alone stays as typed (22 against 13, a toss-up). `lang` settles the Turkish i.
 */
export function lowerShouted(text: string, lang?: string): string {
  if (text !== text.toUpperCase() || (text.match(/\p{L}+/gu)?.length ?? 0) < 2) return text;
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
