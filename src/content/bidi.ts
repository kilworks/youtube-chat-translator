import { linksIn } from '~/shared/links';

/** A mention as the chat shows one: Latin, or the viewer's own script on Twitch. Not the "@" of an address, nor one before it ("@site.com/x"). */
const MENTION = /(?<![\p{L}\p{M}\p{N}_.])@[\p{L}\p{M}\p{N}_]+(?![\p{L}\p{M}\p{N}_]|\.[\p{L}\p{N}])/gu;

/** A letter of Hebrew, Arabic or Persian. */
const RTL_LETTER = /[\p{Script=Arabic}\p{Script=Hebrew}]/u;

/**
 * Whether a right to left sentence opens on a name left to right, "Valorant …", or on an address, which
 * `dir="auto"` follows: as many of its words run right to left as not. Mentions and links are no words.
 */
function opensAgainstItsWords(text: string): boolean {
  let words = text.replace(MENTION, ' ');
  const first = /\p{L}/u.exec(words)?.[0] ?? '';
  for (const link of linksIn(words).reverse()) words = words.slice(0, link.index) + ' ' + words.slice(link.index + link[0].length);
  const letters = words.match(/\p{L}[\p{L}\p{M}]*/gu) ?? [];
  const rtl = letters.filter((w) => RTL_LETTER.test(w)).length;
  return rtl > 0 && rtl * 2 >= letters.length && !RTL_LETTER.test(first);
}

/**
 * Write chat words into `el` so that Arabic, Hebrew and Persian read the right way round.
 *
 * `dir="auto"` takes the direction of the first letter it meets, and a reply starts with a Latin name:
 * "@name" turned the whole Arabic sentence left to right, its punctuation on the wrong side. Each
 * mention goes in a `<bdi>`, which `dir="auto"` skips when it looks for that letter and which keeps
 * the "@" on its name. The text itself does not change.
 *
 * `lang` is the language of the words, when it is known: the page says it is in its own, and Japanese
 * then took the Chinese shape of its characters (直, 骨) and the page's voice in a screen reader.
 */
export function setChatWords(el: HTMLElement, text: string, lang?: string): void {
  el.dir = 'auto';
  if (lang) el.lang = lang;
  else el.removeAttribute('lang');
  el.textContent = '';
  let from = 0;
  // "tiktok.com/@user/video/12": the at sign of a link is the link's, which stays in one piece.
  const links = linksIn(text).map((l) => [l.index, l.index + l[0].length] as const);
  for (const m of text.matchAll(MENTION)) {
    if (links.some(([start, end]) => m.index >= start && m.index < end)) continue;
    if (m.index > from) el.append(text.slice(from, m.index));
    const name = document.createElement('bdi');
    name.textContent = m[0];
    el.append(name);
    from = m.index + m[0].length;
  }
  if (from < text.length) el.append(text.slice(from));
  if (opensAgainstItsWords(text)) el.dir = 'rtl';
}
