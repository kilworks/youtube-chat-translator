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
/** Three dots end a name: "@bob...hello" calls "bob". */
const NO_DOTS = '(?!\\.{3})';
/** The "@" of a name, not of such an address. "@first.last-one" goes on after what looks like a site: a name. */
const GOES_ON = `(?:(?:${NO_DOTS}${SEPARATOR})+|・?(?![${NO_SPACE_SCRIPTS}]))[\\p{L}\\p{N}_]`;
const CALL = `(?:(?<=[\\w.+-])[@＠](?!${SITE})|(?<![\\w.+-])[@＠](?!${SITE}(?!${GOES_ON})))`;
/** All that may be a name after its "@", words glued on included: the signs are those that file counts in one. */
const CALLED = new RegExp(`${CALL}(?:${NO_DOTS}[\\p{L}\\p{M}\\p{N}\\p{S}\\p{Cf}_.・·-])*[\\p{L}\\p{N}_]\\p{M}*`, 'giu');
const LATIN_NAME = new RegExp(`^${LATIN_HANDLE}`, 'u');
const SIGN = /[^\p{L}\p{M}\p{N}_]/u;
/** How words start that are glued on after a name: in a script without spaces, or by a sign too, where its end is sure. */
const UNSPACED = new RegExp(`^[${NO_SPACE_SCRIPTS}]`, 'u');
const APART = new RegExp(`^(?:[${NO_SPACE_SCRIPTS}]|${SIGN.source})`, 'u');

/**
 * A line and its translation as the public report may show them. The rule all three sites share cuts a name of the
 * line at its first sign: the post carried the whole of "@user-a1b2c3", as YouTube names a viewer who picked no handle.
 * With such a name in the line, all of them go out here: "@some", left in, would cut "@some-one" again.
 */
export function withoutHandles(original: string, translated: string): { original: string; translated: string } {
  const names = (original.match(CALLED) ?? []).map((called) => called.slice(1)).sort((a, b) => b.length - a.length);
  if (!names.some((name) => SIGN.test(name))) return { original, translated };
  // Words glued on after a name, as Japanese does, are the translation: they stay. Where the name ends, the line
  // itself says, unless it holds a longer one that starts the same. Else the script does: nobody can tell
  // "@viewer1たなか" from a name and a word.
  const words = (after: string): string => {
    if (names.some((name) => name.startsWith(after))) return '';
    const known = names.find((name) => after.startsWith(name));
    const sure = known !== undefined && !names.some((name) => name !== known && name.startsWith(known));
    const rest = after.slice((sure ? known : (LATIN_NAME.exec(after)?.[0] ?? after)).length);
    return (sure ? APART : UNSPACED).test(rest) ? rest : '';
  };
  return { original: original.replace(CALLED, NAME_OUT), translated: translated.replace(CALLED, (called) => NAME_OUT + words(called.slice(1))) };
}
