import { LINK_RE } from '~/shared/links';

/** A mention as the chat shows one: Latin, or the viewer's own script on Twitch. Not the "@" of an address, nor one before it ("@site.com/x"). */
const MENTION = /(?<![\p{L}\p{M}\p{N}_.])@[\p{L}\p{M}\p{N}_]+(?![\p{L}\p{M}\p{N}_]|\.[\p{L}\p{N}])/gu;

/**
 * Write chat words into `el` so that Arabic, Hebrew and Persian read the right way round.
 *
 * `dir="auto"` takes the direction of the first letter it meets, and a reply starts with a Latin name:
 * "@name" turned the whole Arabic sentence left to right, its punctuation on the wrong side. Each
 * mention goes in a `<bdi>`, which `dir="auto"` skips when it looks for that letter and which keeps
 * the "@" on its name. The text itself does not change.
 */
export function setChatWords(el: HTMLElement, text: string): void {
  el.dir = 'auto';
  el.textContent = '';
  let from = 0;
  // "tiktok.com/@user/video/12": the at sign of a link is the link's, which stays in one piece.
  const links = [...text.matchAll(LINK_RE)].map((l) => [l.index, l.index + l[0].length] as const);
  for (const m of text.matchAll(MENTION)) {
    if (links.some(([start, end]) => m.index >= start && m.index < end)) continue;
    if (m.index > from) el.append(text.slice(from, m.index));
    const name = document.createElement('bdi');
    name.textContent = m[0];
    el.append(name);
    from = m.index + m[0].length;
  }
  if (from < text.length) el.append(text.slice(from));
}
