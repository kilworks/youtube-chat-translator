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
const WIDE_STOP = '，。、！？；：…～「」『』【】《》〈〉';
const TO_SPACE = String.raw`[^\s<>"']`;
/** Bounded: a pasted wall of commas would look to its end from each one. No chat takes a message that long. */
const ADDRESS_GOES_ON = String.raw`(?=(?:(?!\bhttps?://${TO_SPACE})\S){0,2000}?(?:[/?&=#]|%(?:2[36F]|3[DF])))`;
/** Where a query or an anchor begins, also written with its code. */
const QUERY = '(?:[?#]|%(?:3F|23))';
const PATH = String.raw`(?:(?!${QUERY})[^\s<>"'${WIDE_STOP}（）]|（(?:(?!/|${QUERY})[^\s<>"'${WIDE_STOP}（）])*）|[${WIDE_STOP}（）]${ADDRESS_GOES_ON})*(?:${QUERY}${TO_SPACE}*)?`;

/**
 * After https:// or www. the address goes on to the space, or to that punctuation, once it is in its path
 * (`https://ja.wikipedia.org/wiki/C言語`): cut there, its end went to an engine as words. So does a
 * name in such a script (`https://日本語.jp`, `https://例え.中国`); a plain name stops where one begins.
 */
const FULL_LINK = String.raw`\b(?:https?://|www\.)(?:(?:[a-z0-9-]+\.|[${GLUED}0-9-]+\.)*(?:(?![/?#])${IN_LINK})+(?:(?=[/?#]|[${WIDE_STOP}（）]${ADDRESS_GOES_ON})${PATH})?|${TO_SPACE}${PATH})`;

/** A mail address, whole: its domain alone was taken for a link, and "jean@" stayed a word. */
const EMAIL = String.raw`\b[a-z0-9](?:[a-z0-9._%+-]*[a-z0-9_%+-])?@(?:[a-z0-9-]+\.)+[a-z]{2,}\b`;

/** A part of a name, accents included: "página.com.br" was cut after its "á". */
const PART = String.raw`[\p{Script=Latin}\p{M}0-9-]`;
const START = String.raw`(?<![\p{Script=Latin}\p{M}\p{N}_])`;
/** What may follow the ending: a port, a path, a query or an anchor. A lone "?" or ":" is the sentence's. */
const TAIL = String.raw`(?:(?::\d{2,5}(?!\d))?(?:(?:/|\?[\w.%-]+=|#(?=[\w-]))${IN_LINK}*)?)`;
/** Endings that count only before a path. Not any letters: "amigos/as" and "and.or/maybe" are words. */
const PATH_ONLY = 'com|net|org|info|biz|tv|gg|io|be|ly|me|co|cc|app|dev|xyz|link|live|stream|online|site|store|shop|club|page|blog|news|wiki|space|website|pro|tech|cloud|chat|moe|art|bet|de|es|it|at|ca|ch|eu|fi|us|ai|sh|to|gl|im|ws|fm|pt|se|pl|br|ar|cl|pe|ie|au|nz|za|id|my|sg|th|tw|hk|il|ae|sa|eg|ma|lt|lv|ee|si|hr|rs|bg|by|kz|fr|uk|ru|jp|kr|cn|nl|ua|mx|tr|gr|cz|sk|ro|hu|dk|vn|ph';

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
 */
export const LINK_RE = new RegExp(
  [
    EMAIL,
    FULL_LINK,
    // A site typed as a name, with its at sign: "@stream.tv" left ".tv" in the sentence. Few endings: "@bob.it was" is a name and a word.
    String.raw`(?<![\w.@+%-])@${PART}{2,}\.(?:com|gg|tv|net|org)(?![\w/-]|\.\w)`,
    // Behind an at sign otherwise, only with a path: "@name.tv" alone is someone's name.
    String.raw`(?<=@)(?:${PART}+\.){1,4}(?:${PATH_ONLY})/${IN_LINK}+`,
    String.raw`(?<!@[\w.-]*)${START}(?:${[
      String.raw`(?:${PART}+\.){1,4}${PART}{2,}\.(?:(?:com|tv|net|org|pl|br|xyz|app)\b${TAIL}|(?:gg|io|be|ly|me|link)/${IN_LINK}+)`,
      String.raw`${PART}{2,}\.(?:com|gg|tv|net|org|io|be|ly|me|pl|br|bet|xyz|app|link)\b${TAIL}`,
      String.raw`${PART}{2,}(?:\.${PART}{2,}){0,3}\.(?:fr|uk|ru|jp|kr|cn|nl|ua|mx|tr|gr|cz|sk|ro|hu|dk|vn|ph)\b${TAIL}`,
      String.raw`${PART}+(?:\.${PART}+){0,3}\.(?:${PATH_ONLY})/${IN_LINK}+`,
      String.raw`x\.com\b${TAIL}`,
    ].join('|')})`,
  ].join('|'),
  'giu',
);

const CLOSERS: Record<string, string> = { ')': '(', ']': '[', '}': '{', '）': '（', '」': '「', '』': '『', '】': '【', '》': '《' };

/** The link alone, without what belongs to the sentence: "seen x.com/a?", "(see x.com/a) ok". A bracket it opened itself stays. */
export function trimLink(match: string): string {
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
