import { NAME_COUNT } from './glossary';

/**
 * Links in a chat line: found, kept out of what a translation engine may rewrite, and
 * put back exactly as typed.
 *
 * Measured on the free Google endpoint (2026-12-24, tl=fr and es): a link written
 * without https came back changed, `www.example.com/path` as `www.exemple.com/chemin`,
 * `x.com/someone` as `x.com/alguien`, `lemonde.fr` as `limonde.fr`. The links the
 * parser knew were taken out of the line instead, and the sentence lost them:
 * "go to www.example.com/path for the giveaway" reached the reader as "allez pour le
 * cadeau", "my discord is discord.gg/abcd come" as "ma discorde est venue".
 */

/** Scripts written without spaces, their punctuation included (scx), and Korean, which glues its particles on. */
export const GLUED = String.raw`\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}\p{scx=Hangul}\p{scx=Thai}\p{scx=Lao}\p{scx=Khmer}\p{scx=Myanmar}`;

/**
 * What a link is made of after its name. It stops at those scripts and at full-width
 * punctuation: the path of `x.com/aを見てください` ran to the next space, and the sentence
 * was never translated.
 */
const IN_LINK = String.raw`[^\s<>"'${GLUED}\uFF01-\uFF0F\uFF1A-\uFF20\uFF3B-\uFF40\uFF5B-\uFF65]`;

/**
 * A path after https:// or www.: words in any script, up to the wide punctuation of a Chinese or Japanese
 * sentence. `https://b23.tv/abc，太好笑了兄弟们` ran to the next space, and the sentence was never translated.
 *
 * In doubt the address stays whole, because its end may hold what must not reach an engine (`token=abc`): that
 * punctuation ends it only before any `?` or `#`, and when nothing up to the next space, or the next https, is a sign
 * of an address (`/ ? & = #`). `%3F` and the like count as the sign they stand for. That https must be the
 * start of a link: glued behind a letter it is none, and the token of `，seehttps://example.com/x?token=abc` went out
 * as words. Wide brackets in pairs stay, as in the title `C（言語）`.
 */
export const WIDE_STOP = '，。、！？；：…～「」『』【】《》〈〉';
const TO_SPACE = String.raw`[^\s<>"']`;
/** Bounded: a pasted wall of commas would look to its end from each one. No chat takes a message that long. */
const ADDRESS_GOES_ON = String.raw`(?=(?:(?!\bhttps?://${TO_SPACE})\S){0,2000}?(?:[/?&=#]|%(?:2[36F]|3[DF])))`;
/** A part of a name, accents included: "página.com.br" was cut after its "á". */
const PART = String.raw`[\p{Script=Latin}\p{M}0-9-]`;
const START = String.raw`(?<![\p{Script=Latin}\p{M}\p{N}_])`;
/** Endings that count only before a path. Not any letters: "amigos/as" and "and.or/maybe" are words. */
const PATH_ONLY = 'com|net|org|info|biz|tv|gg|io|be|ly|me|co|cc|app|dev|xyz|link|live|stream|online|site|store|shop|club|page|blog|news|wiki|space|website|pro|tech|cloud|chat|moe|art|bet|de|es|it|at|ca|ch|eu|fi|us|ai|sh|to|gl|im|ws|fm|pt|se|pl|br|ar|cl|pe|ie|au|nz|za|id|my|sg|th|tw|hk|il|ae|sa|eg|ma|lt|lv|ee|si|hr|rs|bg|by|kz|fr|uk|ru|jp|kr|cn|nl|ua|mx|tr|gr|cz|sk|ro|hu|dk|vn|ph';

/** Where another link starts, that LINK_RE finds by itself: what the search for the rest of an address must not run into. Nor into Kick's markup of an emote. */
const FULL_STARTS = String.raw`\bhttps?://${TO_SPACE}|\bwww\.[a-z0-9]|\[emote:`;
const LINK_STARTS = String.raw`(?:${FULL_STARTS}|${START}(?<!@[\w.-]*)(?:${PART}{2,}(?:\.${PART}+){0,4}\.(?:com|gg|tv|net|org|io|be|ly|me|pl|br|bet|xyz|app|link|fr|uk|ru|jp|kr|cn|nl|ua|mx|tr|gr|cz|sk|ro|hu|dk|vn|ph)\b|x\.com\b|(?:${PART}+\.){1,4}(?:${PATH_ONLY})/))`;
/** The characters up to a sign of an address, then the sign. Bounded as above. */
const upTo = (char: string, sign: string, stop = LINK_STARTS): string => String.raw`(?:(?!${stop})${char}){0,2000}?${sign}`;
/** A sign with an address behind it: the "?" of "你看了吗?" and the "/" of "见到了/笑了" or "24/7" are the sentence's. */
const SIGN = String.raw`(?:(?:[?&=#]|(?<!\d)/|/(?!\d))(?=[\w%-])|%(?:2[36F]|3[DF]))`;
/** `?token=`: no sentence holds one. */
const KEY = String.raw`(?:[?&#]|%(?:3F|26|23))[\w.%-]{1,64}?(?:=|%3D)`;

/** What leads to a key and its value, up to the next link. */
const KEY_AHEAD = upTo(String.raw`[^\s<>]`, KEY);

/**
 * A quote or an apostrophe closes a quotation, or belongs to the address (`/Don't_Panic`, `/a'b?token=abc`). It is the
 * address's before a plain letter or a digit, or when a sign of an address follows before the space. The one that was
 * opened right before the address closes it (`"https://x.com/a"太好笑了，a/b`), unless a key and its value follow.
 */
const CLOSING = String.raw`(?:(?<=(?<![\p{L}\p{N}])"[^\s"']*)"|(?<=(?<![\p{L}\p{N}])'[^\s"']*)')`;
const QUOTE_BEFORE_WORD = String.raw`(?!${CLOSING})["'](?!${FULL_STARTS})(?=[a-z\d%_-])`;
const QUOTE_BEFORE_SIGN = String.raw`["'](?:(?<!${CLOSING})(?=${upTo(String.raw`[^\s<>]`, SIGN, FULL_STARTS)})|(?=${KEY_AHEAD}))`;
const QUOTE_IN = `(?:${QUOTE_BEFORE_WORD}|${QUOTE_BEFORE_SIGN})`;

/** Where a query or an anchor begins, also written with its code. */
const QUERY = '(?:[?#]|%(?:3F|23))';
const PATH = String.raw`(?:(?!${QUERY})[^\s<>"'${WIDE_STOP}（）]|（(?:(?!/|${QUERY})[^\s<>"'${WIDE_STOP}（）])*）|[${WIDE_STOP}（）]${ADDRESS_GOES_ON}|${QUOTE_IN})*(?:${QUERY}(?:${TO_SPACE}|${QUOTE_IN})*)?`;

/**
 * After https:// or www. the address goes on to the space, or to that punctuation, once it is in its path
 * (`https://ja.wikipedia.org/wiki/C言語`): cut there, its end went to an engine as words. So does a
 * name in such a script (`https://日本語.jp`, `https://例え.中国`); a plain name stops where one begins.
 */
const FULL_LINK = String.raw`\b(?:https?://|www\.)(?:(?:[a-z0-9-]+\.|[${GLUED}0-9-]+\.)*(?:(?![/?#])${IN_LINK})+(?:(?=[/?#]|[${WIDE_STOP}（）]${ADDRESS_GOES_ON}|${QUOTE_BEFORE_SIGN})${PATH})?|(?:${TO_SPACE}|${QUOTE_BEFORE_SIGN})${PATH})`;

/** A mail address, whole: its domain alone was taken for a link, and "jean@" stayed a word. */
const EMAIL = String.raw`\b[a-z0-9](?:[a-z0-9._%+-]*[a-z0-9_%+-])?@(?:[a-z0-9-]+\.)+[a-z]{2,}\b`;

/**
 * The path of an address without https. A sentence is glued to one more often than to a full address, and must stay
 * translated: a script written without spaces, or wide punctuation, ends it, unless what follows can only be more of it,
 * plain letters up to a sign (`，b/c`) or a key and its value (`，看?token=abc`). What is read up to that sign goes with it.
 */
const WIDE_SIGN = String.raw`[\uFF01-\uFF0F\uFF1A-\uFF20\uFF3B-\uFF40\uFF5B-\uFF65${WIDE_STOP}]`;
const PLAIN = String.raw`[^\s<>${GLUED}]`;
const IN_PATH = String.raw`(?:${IN_LINK}|${QUOTE_BEFORE_WORD}|(?!${CLOSING})(?:["']|${WIDE_SIGN})${upTo(PLAIN, SIGN)}|(?=["'${GLUED}]|${WIDE_SIGN})${KEY_AHEAD})`;

/** What may follow the ending: a port, a path, a query or an anchor. A lone "?" or ":" is the sentence's. */
const TAIL = String.raw`(?:(?::\d{2,5}(?!\d))?(?:(?:/|\?[\w.%-]+=|#(?=[\w-])|(?=["'‘’“”]|${WIDE_SIGN})${KEY_AHEAD})${IN_PATH}*)?)`;
/** For an ending that counts only before a path. */
const WITH_PATH = String.raw`(?=/(?:${IN_LINK}|[^\s<>]{0,2000}?${KEY}))`;

/**
 * Bare domains too (`www.nordtvs.com`, `Eldorado.gg`, `discord.gg/xyz`): measured on
 * live chat they reached the engine, which has nothing to translate in them. A short
 * list of endings, not any dot: "ok.so" or "e.g." must stay words. With subdomains:
 * left out, `clips.twitch.tv/x` sent "clips." to be translated. With a subdomain, an
 * ending that is also a word (me, be, gg) counts only before a path, and the country
 * endings that are words (de, es, it, at) count only before a path: "look.at this" is a
 * sentence. A link found where a word was meant is no loss here: it reaches the reader
 * as typed. A name with a path is a link for many more endings (`x.com/someone`,
 * `t.me/group`, `example.co.uk/rules`), and so are the country endings in the open list, which chat
 * hardly writes as a word glued after a dot. Left out of it because they are words:
 * eu (Portuguese "I"), ca, fi, ch, at. `fr` stays in for `lemonde.fr`, which came back
 * as `limonde.fr`: "crazy.fr" with no space then keeps its "fr" as typed.
 *
 * A match may end with the punctuation of the sentence: read it through trimLink.
 *
 * Known to go out still, left on purpose: `，token:abc` (a ":" would hold back plain Chinese sentences), a site's name glued to such a script (`https://example看/x?token=abc`), `seehttps://…` with no address before it, `ftp://`, an address coded twice (`%253F`), one with a `<`, a `？token=` typed wide, what follows a mail address, wide punctuation inside a value without https (`x.com/a?token=ab，cd`), and on Kick the second of two glued addresses with an emote between.
 */
export const LINK_RE = new RegExp(
  [
    EMAIL,
    FULL_LINK,
    // A site typed as a name, with its at sign: "@stream.tv" left ".tv" in the sentence. Few endings: "@bob.it was" is a name and a word.
    String.raw`(?<![\w.@+%-])@${PART}{2,}\.(?:com|gg|tv|net|org)(?![\w/-]|\.\w)`,
    // One path for all of them, at the end: spelled out behind each, it made reading a line three times slower.
    String.raw`(?:${[
      // Behind an at sign otherwise, only with a path: "@name.tv" alone is someone's name.
      String.raw`(?<=@)(?:${PART}+\.){1,4}(?:${PATH_ONLY})${WITH_PATH}`,
      String.raw`(?<!@[\w.-]*)${START}(?:${[
        String.raw`(?:${PART}+\.){1,4}${PART}{2,}\.(?:com|tv|net|org|io|ly|pl|br|bet|xyz|app|link|(?:gg|be|me)${WITH_PATH})`,
        String.raw`${PART}{2,}\.(?:com|gg|tv|net|org|io|be|ly|me|pl|br|bet|xyz|app|link)`,
        String.raw`${PART}{2,}(?:\.${PART}{2,}){0,3}\.(?:fr|uk|ru|jp|kr|cn|nl|ua|mx|tr|gr|cz|sk|ro|hu|dk|vn|ph)`,
        String.raw`${PART}+(?:\.${PART}+){0,3}\.(?:${PATH_ONLY})${WITH_PATH}`,
        String.raw`x\.com`,
      ].join('|')})`,
    ].join('|')})\b${TAIL}`,
  ].join('|'),
  'giu',
);

/**
 * Every address holds "://", or a dot with something behind it, but for a laugh typed "www.". LINK_RE is long: its first run alone takes the browser
 * tens of milliseconds, and each line of a flood pays for the next ones. A line without either sign skips it.
 */
export const MAY_HOLD_LINK = /:\/\/\S|www\.|\.[^\s.]/i;

/** The links of `text`, found by LINK_RE or by a rule built on it: one that needs neither sign would miss some here. */
export const linksIn = (text: string, rule = LINK_RE): RegExpExecArray[] => (MAY_HOLD_LINK.test(text) ? [...text.matchAll(rule)] : []);

const CLOSERS: Record<string, string> = { ')': '(', ']': '[', '}': '{', '）': '（', '」': '「', '』': '『', '】': '【', '》': '《' };

/**
 * A Korean particle behind a query, `?v=Ab1에서 봐요`: the sentence's. Only a particle of this list, right behind a plain
 * letter or figure and at the end: nothing else of the address may go to an engine. A path keeps it, it may be a title (`/wiki/T1의`), and so does an anchor;
 * 만 is left out, 5만 is 50,000.
 */
const PARTICLE = /(?<=[\w-])(?:에서|에게|한테|부터|까지|처럼|보다|하고|이랑|랑|으로|로|은|는|이|가|을|를|에|의|도|와|과)(?:는|도|만)?$/u;

/** The link alone, without what belongs to the sentence: "seen x.com/a?", "(see x.com/a) ok". A bracket it opened itself stays. */
export function trimLink(match: string): string {
  const link = trimMarks(match);
  return /\?[^#]*$/.test(link) ? link.replace(PARTICLE, '') : link;
}

/** trimLink for the punctuation alone. */
export function trimMarks(match: string): string {
  let link = match;
  for (;;) {
    const last = link.at(-1) ?? '';
    const opener = CLOSERS[last];
    const stray = opener !== undefined && link.split(last).length > link.split(opener).length;
    if (!stray && !/[.,!?;:…*’”»。、，！？；：،؛؟۔।]/u.test(last)) return link;
    link = link.slice(0, -1);
  }
}

function replaceLinks(text: string, put: (link: string) => string): string {
  if (!MAY_HOLD_LINK.test(text)) return text;
  return text.replace(LINK_RE, (match) => {
    const link = trimLink(match);
    return put(link) + match.slice(link.length);
  });
}

/**
 * A link's place in a line while the content script reworks the words around it
 * (capitals lowered, abbreviations spelled out): two private-use characters that no
 * rule there reads as a letter, a symbol or an emoji, with the link's index between.
 */
export function linkMark(i: number): string {
  return `\uE000KTURL${markLetters(i)}\uE001`;
}

/**
 * The index in capital letters: a digit in the mark would collapse with a typed number in
 * the word dedup of trimForEngine, which keeps letters and digits and folds doubled
 * characters. Capitals, because a line typed in capitals must still read as one to
 * lowerShouted; it lowers the mark too, and swapMarks ignores case. Not I, whose small
 * letter is another one in Turkish, nor the letters of an emote's ending.
 */
const DIGITS = 'CFGHMNPQ';
const markLetters = (i: number): string => i.toString(8).replace(/\d/g, (d) => DIGITS[Number(d)]!);

/** A mark, for a rule that reads up to the end of a line: "he is salty @bob" ends where the name starts. */
export const MARK_SOURCE = String.raw`\uE000KTURL[CFGHMNPQ]+\uE001`;
const MARK = new RegExp(String.raw`\uE000KTURL([CFGHMNPQ]+)\uE001`, 'gi');

/** The words around the marks, for what counts words in capitals: a mark is letters too. */
export const withoutMarks = (text: string): string => text.replace(MARK, ' ');

/** Each mark swapped for `put` of its link's index. */
function swapMarks(text: string, put: (i: number) => string): string {
  return text.replace(MARK, (_, letters: string) => put(parseInt(letters.replace(/./g, (c) => String(DIGITS.indexOf(c.toUpperCase()))), 8)));
}

/**
 * The marks as placeholders an engine keeps in place, `⟦n⟧`, numbered after the names'
 * (glossary.ts protectNames). A line goes out, is compared and is cached in this form:
 * its links come back in placeLinks, when it is shown, so nothing before can touch them
 * and two lines that differ by a link share an answer without sharing the link.
 */
export const placeholders = (text: string): string => swapMarks(text, (i) => `⟦${NAME_COUNT + 1 + i}⟧`);

/** The words around the links' placeholders, for what reads a language or compares two texts. */
export const linkFree = (text: string): string =>
  text.replace(PLACEHOLDER, (whole, n: string) => (Number(n) > NAME_COUNT ? ' ' : whole)).replace(/\s+/g, ' ').trim();

/** The line has brackets of its own: no placeholder can be told from them, so its links do not travel. */
export const hasBrackets = (line: string): boolean => BRACKET.test(line);

/**
 * The translation of `line` as shown, its links and @names as typed: in their place, or at the end
 * when the engine dropped the place. `change`, the reader's glossary, runs while they are
 * marks, which no entry can match: "drop -> butin" made `example.com/butin` of a link.
 * `front` is who the line is for, always first. `words` is what it says without them. Both are empty when `change` leaves no word.
 */
export function placeLinks(translated: string, line: string, links: readonly string[], change: (text: string) => string, front: readonly string[] = []): { text: string; words: string } {
  if (links.length === 0) {
    const text = change(translated);
    return { text: text && [...front, text].join(' '), words: text };
  }
  const placed = new Set<number>();
  const marked = hasBrackets(line)
    ? translated
    : translated
        .replace(PLACEHOLDER, (whole, n: string, at: number, all: string) => {
          const i = Number(n) - NAME_COUNT - 1;
          if (links[i] === undefined) return '';
          placed.add(i);
          return respaced(linkMark(i), all, at, at + whole.length);
        })
        // The pieces of one the engine pulled apart.
        .replace(/⟦\s*\d*\s*|\s*⟧/g, '');
  const said = change(marked);
  const words = withoutMarks(said).replace(/\s+/g, ' ').trim();
  if (!SAYS.test(words) && SAYS.test(withoutMarks(marked))) return { text: '', words: '' };
  const missing = links.filter((l, i) => links.indexOf(l) === i && !placed.has(i));
  // A name that lost its place goes in front, where a reply has it.
  const names = [...front, ...missing.filter((l) => l.startsWith('@'))].filter((n, i, all) => all.findIndex((o) => o.toLowerCase() === n.toLowerCase()) === i);
  return { text: [...names, swapMarks(said, (i) => links[i] ?? ''), ...missing.filter((l) => !l.startsWith('@'))].join(' '), words };
}
const SAYS = /[\p{L}\p{N}\p{S}]/u;

const EDGE_MARKS = /^((?:\uE000KTURL[A-Z]+\uE001\s*)*)(.*?)((?:\s*\uE000KTURL[A-Z]+\uE001)*)$/isu;

/** `trim` on a line with marks in it: once whole, then on the words between the marks at its ends, which hid them from it. */
export function trimAroundMarks(text: string, trim: (words: string) => string): string {
  const [, lead = '', words = '', tail = ''] = EDGE_MARKS.exec(trim(text)) ?? [];
  if (!lead && !tail) return words;
  // With no mark before it, the line lost its command in the first pass: what follows is no second one.
  const kept = lead ? '' : (/^[!/]/.exec(words)?.[0] ?? '');
  return `${lead}${kept}${trim(words.slice(kept.length))}${tail}`;
}

/** A letter or a digit of a script that puts spaces between words. Korean glues its particles on a link: left alone. */
const SPACED = String.raw`(?![${GLUED}])[\p{L}\p{M}\p{N}]`;
const TOUCHED_BEFORE = new RegExp(`(?:${SPACED}|⟧)$`, 'u');
const TOUCHES_AFTER = new RegExp(`^${SPACED}`, 'u');

/** An engine may glue a place to another, or to a word ("x.com/amaintenant"): a space goes back between them. */
function respaced(put: string, all: string, start: number, end: number): string {
  const next = /^⟦\s*(\d+)/.exec(all.slice(end));
  // The next link sees this one before it; a kept name is put back later, and looks at nothing.
  const after = next ? Number(next[1]) <= NAME_COUNT : TOUCHES_AFTER.test(all.slice(end));
  return (TOUCHED_BEFORE.test(all.slice(0, start)) ? ' ' : '') + put + (after ? ' ' : '');
}

const PLACEHOLDER = /⟦\s*(\d+)\s*⟧/g;
const BRACKET = /[⟦⟧]/;

/**
 * The text for an engine, each link swapped for a placeholder `⟦n⟧`, the form names
 * already travel in (glossary.ts protectNames). Numbered after any placeholder the line
 * carries, so a name and a link never share one. 40 of 40 survived on the endpoint, in
 * five languages. A line with brackets of its own goes without its links, which
 * unmaskLinks then adds at the end: links never reach an engine (PRIVACY.md).
 */
interface MaskedLink {
  mark: number;
  link: string;
}

export function maskLinks(text: string): { text: string; links: MaskedLink[] } {
  if (BRACKET.test(text.replace(PLACEHOLDER, ''))) {
    // No placeholder can be told from the reader's brackets: the links stay home and
    // follow the translation, as they did when the parser took every link out.
    const links: MaskedLink[] = [];
    const bare = replaceLinks(text, (link) => {
      links.push({ mark: -1, link });
      return ' ';
    });
    return { text: bare.replace(/\s+/g, ' ').trim(), links };
  }
  let next = Math.max(0, ...[...text.matchAll(PLACEHOLDER)].map((m) => Number(m[1]))) + 1;
  const links: MaskedLink[] = [];
  const masked = replaceLinks(text, (link) => {
    links.push({ mark: next, link });
    return `⟦${next++}⟧`;
  });
  return { text: masked, links };
}

/**
 * The links back in the engine's answer, as typed. One whose placeholder the engine
 * dropped goes at the end: the reader still gets the link, never a rewritten one.
 */
export function unmaskLinks(translated: string, links: readonly MaskedLink[]): string {
  if (links.length === 0) return translated;
  const placed = new Set<number>();
  const byMark = new Map(links.map((l) => [l.mark, l.link]));
  const out = translated.replace(PLACEHOLDER, (whole, n: string, at: number, all: string) => {
    const link = byMark.get(Number(n));
    if (link === undefined) return whole;
    placed.add(Number(n));
    return respaced(link, all, at, at + whole.length);
  });
  const missing = links.filter((l) => !placed.has(l.mark)).map((l) => l.link);
  // A bracket the engine pulled away from its number is ours or a name's, never the
  // reader's (maskLinks sends no line with brackets of its own): only whole ones stay.
  const clean = missing.length > 0 && links.some((l) => l.mark > 0) ? out.replace(/⟦\s*\d+\s*⟧|⟦\s*\d*\s*|\s*⟧/g, (m) => (/^⟦\s*\d+\s*⟧$/.test(m) ? m : '')) : out;
  return missing.length > 0 ? `${clean} ${missing.join(' ')}` : out;
}

/** The words around every placeholder of a masked text. */
export const wordsAlone = (masked: string): string => masked.replace(PLACEHOLDER, ' ').replace(/\s+/g, ' ').trim();

const AROUND = /^((?:\s*⟦\s*\d+\s*⟧)*\s*)(.*?)(\s*(?:⟦\s*\d+\s*⟧\s*)*|\s*(?:⟦\s*\d+\s*⟧\s*)+[!.…]+)$/su;

/** What `lookup` answers to the words of `line` alone, its links and names where they were. Nothing when one is among the words, or before a sign other than an end of sentence: its place there is for an engine to find. */
export function answerAround(line: string, lookup: (words: string) => string | undefined): string | undefined {
  const { text, links } = maskLinks(line);
  const [, lead = '', words = '', tail = ''] = AROUND.exec(text) ?? [];
  if (new RegExp(PLACEHOLDER.source).test(words)) return undefined;
  if (links.length > 0 && /[!.…]$/.test(tail)) return undefined;
  const answer = lookup(words);
  return answer === undefined ? undefined : unmaskLinks(`${lead}${answer}${tail}`, links);
}
