import { NO_SPACE_SCRIPT } from '~/shared/glossary';

export const COMMAND = /^[!/][\p{L}\p{M}\d_]+/u;

/** What follows is a title or a name for the bot, however long: translated, it finds another song. */
const REQUEST = /^!(?:sr|songrequest|play|so|shoutout)(?!\S)/i;

/** Vowels are letters of their own there, so a word is longer than in Chinese or Japanese. */
const SPELLED_OUT = /[\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;

/**
 * `!points`, `!slots 332`, `!gamble all`: addressed to a bot, nothing to read.
 * A command carrying a sentence (`!tts eso te pasa por bocon...`, read aloud on
 * stream) is not bare: three words or more and the sentence is worth translating.
 * Japanese, Chinese or Thai put no space between words: there two letters count as one
 * word, four in Thai and its like, accents and tone marks left out.
 */
export function isBareCommand(text: string): boolean {
  const t = text.trim();
  const m = t.match(COMMAND);
  if (!m) return false;
  if (REQUEST.test(t)) return true;
  let words = 0;
  for (const w of t.slice(m[0].length).split(/\s+/)) {
    if (!/\p{L}{2,}/u.test(w)) continue;
    const letters = (w.match(/\p{L}/gu) ?? []).filter((c) => NO_SPACE_SCRIPT.test(c));
    words += Math.max(1, Math.floor(letters.reduce((n, c) => n + (SPELLED_OUT.test(c) ? 1 : 2), 0) / 4));
  }
  return words < 3;
}
