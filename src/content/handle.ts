/**
 * The one rule for a handle after `@`, shared by the chat's mentions (emoteParser) and by the
 * composer's mask (composeLogic). A source string, not a RegExp, so each caller puts its own
 * `@` and boundary around it; build it with the `u` flag.
 *
 * - Letters and marks of every script, digits, and the joiners U+200C and U+200D inside
 *   (Persian, Indian scripts). Never ends on a joiner.
 * - One separator (`.`, `-` or `·`) between two letters or digits, so "@bob...merci"
 *   is "bob", and a sentence's full stop after the handle stays outside it.
 * - Two characters at least: "@5" and "@a" are not handles.
 * - `_` counts as a letter anywhere ("@_bob", "@bob__x", "@bob_"), as the chat's mentions always read it.
 * - A handle that starts with a Latin letter, a digit or `_` stops where kana, Han, Hangul or Thai
 *   begins: those scripts write without spaces, so "@viewer1ありがとう" is the handle
 *   "viewer1" followed by words to translate. A handle that starts in another script keeps
 *   all its letters ("@たなか太郎").
 */
const SEPARATOR = '[.·\\-]';
const JOINERS = '\\u200C\\u200D';
const NO_SPACE_SCRIPTS = '\\p{sc=Han}\\p{sc=Hiragana}\\p{sc=Katakana}\\p{sc=Hangul}\\p{sc=Thai}\\u30FC';
const PART_AFTER_LATIN = `(?:(?![${NO_SPACE_SCRIPTS}])[\\p{L}\\p{M}\\p{N}_${JOINERS}])`;
const PART_ANY = `[\\p{L}\\p{M}\\p{N}_${JOINERS}]`;

const body = (start: string, part: string): string =>
  `${start}(?:${part}+(?:${SEPARATOR}${part}+)*|(?:${SEPARATOR}${part}+)+)(?<![${JOINERS}])`;

const LATIN_HANDLE = body('[\\p{sc=Latin}\\p{N}_]', PART_AFTER_LATIN);

export const HANDLE_SOURCE = `(?:${LATIN_HANDLE}|${body('(?![\\p{sc=Latin}\\p{N}])\\p{L}', PART_ANY)})`;

/**
 * A channel's address typed without https, its handle whole. The rule for links (shared/links.ts) stops
 * where a script without spaces starts, as in "x.com/aを見て": it cut "youtube.com/@たなか太郎" behind the `@`.
 * To be read before it, with the flags `iu`.
 */
export const CHANNEL_LINK_SOURCE = `(?<![\\p{sc=Latin}\\p{M}\\p{N}_.-])(?:m\\.)?youtube\\.com/@${HANDLE_SOURCE}(?:[/?#][\\w./?=&%#-]*)?`;

/** A mention to set apart. Not the "@" of an address, inside it or before it ("youtube.com/@name", "@site.com/x"). */
const MENTION = new RegExp(`(?<![\\p{L}\\p{M}\\p{N}_./])@${HANDLE_SOURCE}(?![\\p{L}\\p{M}\\p{N}_/]|${SEPARATOR}[\\p{L}\\p{N}])`, 'gu');

/**
 * Write chat words into `el` with each mention in a `<bdi>`, so that a Latin name does not turn an
 * Arabic or Hebrew sentence left to right. As setChatWords of bidi.ts, whose names stop at "-" and ".":
 * "@user-a1b2c3", as YouTube names a viewer who picked no handle, was cut in two and drawn end first.
 */
export function setWordsWithHandles(el: HTMLElement, text: string): void {
  el.dir = 'auto';
  el.textContent = '';
  let from = 0;
  for (const m of text.matchAll(MENTION)) {
    if (m.index > from) el.append(text.slice(from, m.index));
    const name = document.createElement('bdi');
    name.textContent = m[0];
    el.append(name);
    from = m.index + m[0].length;
  }
  if (from < text.length) el.append(text.slice(from));
}

/** What shared/report.ts writes as "@user" in the end, and never reads as a name. */
const NAME_OUT = '\uE002';
/** What that file takes out as a link, an "@" before it included: "bob@site.com", "@site.com/x". */
const SITE = '(?:[\\p{sc=Latin}\\p{sc=Cyrillic}\\p{sc=Greek}\\p{N}_-]+\\.)+[a-z]{2,}(?![a-z0-9])';
/** An "@" that calls someone, or stands before a site. Not the one inside "bob@site.com". */
const AT = `(?:(?<=[\\w.+-])[@＠](?!${SITE})|(?<![\\w.+-])[@＠])`;
/** Three dots end a name: "@bob...hello" calls "bob". */
const NO_DOTS = '(?!\\.{3})';
/** All that may be a name after its "@", words glued on included: the signs are those that file counts in one. */
const CALLED = `(?:${NO_DOTS}[\\p{L}\\p{M}\\p{N}\\p{S}\\p{Cf}_.・·-])*[\\p{L}\\p{N}_]\\p{M}*`;
const CALL = new RegExp(AT + CALLED, 'giu');
/** "@first.last-one" goes on after what looks like a site: a name. */
const GOES_ON = `(?:(?:${NO_DOTS}${SEPARATOR})+|・*(?![${NO_SPACE_SCRIPTS}]))[\\p{L}\\p{N}_]`;
const NAME = new RegExp(`${AT}(?!${SITE}(?!${GOES_ON}))${CALLED}`, 'giu');
/** A Latin handle with words of a script without spaces right after it. */
const LATIN_GLUED = new RegExp(`^${LATIN_HANDLE}(?=[${NO_SPACE_SCRIPTS}])`, 'u');
/**
 * A call which that file would cut at a sign inside the name. After a Latin handle, a sign that no handle has starts a
 * word: "@viewer1★thanks" is for that file. In another script it may be the name of a channel ("@하늘★별").
 */
const CUT = /[\u200D\u200C.・·-]|^.[^\p{sc=Latin}\p{N}_].*[^\p{L}\p{M}\p{N}_]/su;
const SIGN = '[^\\p{L}\\p{M}\\p{N}_]';
/** How words start that are glued on after a name: by a sign, or in a script without spaces. */
const APART = new RegExp(`^(?:${SIGN}|[${NO_SPACE_SCRIPTS}])`, 'u');
const SIGNS_AT_END = new RegExp(`(?:${SIGN}\\p{M}*)+$`, 'u');
/** What comes after a name for sure: a sign, and nowhere a separator, which the name may go on after. */
const AFTER_NAME = /^[^\p{L}\p{M}\p{N}_.·-][^.·-]*$/u;

/** A call as two of them compare, without its "@": an engine may change a capital or a middle dot. Only "İ" grows in small letters. */
const plain = (call: string): string => call.slice(1).replaceAll('İ', 'i').toLowerCase().replaceAll('・', '·');

/**
 * A line and its translation as the public report may show them. The rule all three sites share cuts a name of the
 * line at its first sign: the post carried the whole of "@user-a1b2c3", as YouTube names a viewer who picked no handle.
 * With such a name in the line, all of them go out here: "@some", left in, would cut "@some-one" again.
 */
export function withoutHandles(original: string, translated: string): { original: string; translated: string } {
  if (!original.match(NAME)?.some((call) => CUT.test(call))) return { original, translated };
  const known = (original.match(CALL) ?? []).map(plain);
  // A name is the same in both lines, the words glued on after it are not: what a call shares with one of the line goes
  // out, the rest is the translation and stays. The words may start alike too: they start at the sign before them, or
  // where a Latin handle meets a script without spaces. Not a rest that goes on in the middle of a word, nor one where
  // the line may still have a piece of the name: behind a wide at sign an engine reads it, and may change its letters.
  const words = (call: string): string => {
    const here = plain(call);
    const latin = LATIN_GLUED.exec(call.slice(1))?.[0].length ?? here.length;
    const names = known.map((there) => {
      let n = 0;
      while (n < here.length && here[n] === there[n]) n++;
      if (n === here.length || n === there.length) return { end: n, sure: true };
      const end = Math.min(here.slice(0, n).replace(SIGNS_AT_END, '').length, latin);
      return { end, sure: end === latin || AFTER_NAME.test(there.slice(end)) };
    });
    const end = Math.max(...names.map((name) => name.end));
    const rest = call.slice(1 + end);
    return APART.test(rest) && names.every((name) => name.end < end || name.sure) ? rest : '';
  };
  return { original: original.replace(NAME, NAME_OUT), translated: translated.replace(NAME, (call) => NAME_OUT + words(call)) };
}
