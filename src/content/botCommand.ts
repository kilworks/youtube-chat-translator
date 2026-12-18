export const COMMAND = /^[!/][\p{L}\d_]+/u;

/**
 * `!points`, `!slots 332`, `!gamble all`: addressed to a bot, nothing to read.
 * A command carrying a sentence (`!tts eso te pasa por bocon...`, read aloud on
 * stream) is not bare: three words or more and the sentence is worth translating.
 */
export function isBareCommand(text: string): boolean {
  const t = text.trim();
  const m = t.match(COMMAND);
  if (!m) return false;
  return t.slice(m[0].length).split(/\s+/).filter((w) => /\p{L}{2,}/u.test(w)).length < 3;
}
