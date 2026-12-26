/**
 * Streaming / Twitch-Kick slang that should NOT be translated: it has no
 * meaningful target-language rendering ("poggers" → "poggers"). A message made
 * ONLY of these (+ noise) is skipped, saving provider quota and avoiding junk
 * like "copium" → some literal mistranslation.
 */
export const SLANG = new Set<string>([
  'pog', 'poggers', 'pogchamp', 'pogu', 'poggies', 'kekw', 'kek', 'lul', 'lulw',
  'omegalul', 'lmao', 'lmfao', 'rofl', 'copium', 'hopium', 'malding', 'mald',
  'based', 'cringe', 'ratio', 'sadge', 'aware', 'unaware', 'gigachad', 'chad',
  'sus', 'sheesh', 'kappa', 'monkas', 'monkaw', 'pepega', 'pepe', 'peepo',
  'widepeepohappy', 'ezclap', 'ez', 'gg', 'ggs', 'glhf', 'wp', 'gget',
  'pausechamp', 'catjam', 'modcheck', 'clap', 'pepelaugh', 'kekwait', 'hypers',
  'pog champ', 'd:', 'pepehands', 'sadcat', 'icant', 'plonk', 'gigachat',
  'yep', 'nope', 'copege', 'prayge', 'gambage', 'donowall', 'koncha',
  'w', 'l', 'dub', 'ws', 'ls', 'ratioed', 'gyatt', 'gyat', 'rizz', 'fr', 'frfr',
  'ong', 'ngl', 'tuff', 'aura', 'mewing', 'goon', 'goonin', 'edging',
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[\s,.!?:;()"']+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

/**
 * A slang token as chat stretches it: `poggg`, `sheeeesh`, `kekwww`. Folded for
 * this membership test only; the text sent to the engine is never changed,
 * because flattening before translation was measured to make lines worse.
 */
function isSlangToken(t: string): boolean {
  return (
    SLANG.has(t) || SLANG.has(t.replace(/(\p{L})\1{2,}/gu, '$1$1')) || SLANG.has(t.replace(/(\p{L})\1{2,}/gu, '$1'))
  );
}

/** True when every token is streaming slang → no point translating. */
export function isSlangOnly(text: string): boolean {
  const tokens = tokenize(text);
  if (tokens.length === 0) return false;
  return tokens.every(isSlangToken);
}

// U+2192 is not on most keyboards, so the typed arrows count too. A lone `=`
// does not: it is too common inside the text itself.
const GLOSSARY_SEP = /→|->|=>/;

function parseGlossaryEntry(entry: string): { from: string; to: string } | undefined {
  const m = GLOSSARY_SEP.exec(entry);
  if (!m) return undefined;
  const from = entry.slice(0, m.index).trim();
  if (!from) return undefined;
  return { from, to: entry.slice(m.index + m[0].length).trim() };
}

/** The non-empty lines the glossary cannot read, shown back to the reader. */
export function ignoredGlossaryLines(entries: string[]): string[] {
  return entries.filter((e) => e.trim() && !parseGlossaryEntry(e));
}

// Scripts written without spaces between words keep substring matching at those edges
// (same rule as filters.ts keywordPatterns).
export const NO_SPACE_SCRIPT = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;
const IN_WORD = /[\p{L}\p{N}\p{M}]/u;

interface CompiledGlossaryRule {
  re: RegExp;
  to: string;
}

const compiledGlossary = new WeakMap<readonly string[], CompiledGlossaryRule[]>();

function compileGlossary(entries: readonly string[]): CompiledGlossaryRule[] {
  let rules = compiledGlossary.get(entries);
  if (rules) return rules;
  rules = [];
  for (const entry of entries) {
    const parsed = parseGlossaryEntry(entry);
    if (!parsed) continue;
    const { from, to } = parsed;
    const chars = Array.from(from);
    const first = chars[0];
    const last = chars[chars.length - 1];
    if (first === undefined || last === undefined) continue;
    try {
      const escaped = from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const edge = (c: string): boolean => IN_WORD.test(c) && !NO_SPACE_SCRIPT.test(c);
      const lead = edge(first) ? '(?<![\\p{L}\\p{N}\\p{M}])' : '';
      const trail = edge(last) ? '(?![\\p{L}\\p{N}\\p{M}])' : '';
      rules.push({ re: new RegExp(`${lead}${escaped}${trail}`, 'giu'), to });
    } catch {
      // Invalid regex char in user input: skip silently.
    }
  }
  compiledGlossary.set(entries, rules);
  return rules;
}

/**
 * Apply user-defined glossary replacements to a translated string.
 * Each entry is "source→replacement" (or `->`, `=>`). Case-insensitive Unicode
 * whole-word replace, compiled once per glossary list.
 */
export function applyUserGlossary(text: string, entries: string[]): string {
  if (entries.length === 0) return text;
  let out = text;
  for (const { re, to } of compileGlossary(entries)) {
    // A function: in a plain string, `$$` and `$&` are replacement patterns.
    out = out.replace(re, () => to);
  }
  return out;
}

/** A kept name or game, changed only by an entry for the whole of it ("Among Us -> AU"), never by one for a part. */
export function applyWholeGlossary(word: string, entries: string[]): string {
  const key = word.toLocaleLowerCase();
  for (const entry of entries) {
    const parsed = parseGlossaryEntry(entry);
    if (parsed && parsed.from.toLocaleLowerCase() === key) return parsed.to;
  }
  return word;
}

/**
 * The entries, each that names a kept word among others ("Among Us lobby -> salon AU") also with the mark that
 * stands for it in the translation. `kept` pairs each word with its mark.
 */
export function glossaryWithMarks(entries: string[], kept: readonly (readonly [word: string, mark: string])[]): string[] {
  return entries.flatMap((entry) => {
    const parsed = parseGlossaryEntry(entry);
    if (!parsed) return [];
    const froms = [parsed.from];
    for (const [word, mark] of kept) {
      // The word alone is applyWholeGlossary's.
      froms.push(...froms.map((f) => applyUserGlossary(f, [`${word}->${mark}`])).filter((f) => f !== mark && !froms.includes(f)));
    }
    return froms.map((from) => `${from}->${parsed.to}`);
  });
}

/**
 * Names the engines translate when they should not, each entered on a measured
 * miss: on the real bench (2026-11-04) Google gave the match platform `faceit`
 * as Portuguese "encarar". Written as it is shown back.
 *
 * The engine gets a placeholder in its place. `⟦n⟧` kept its place in 98 of 100
 * bench lines through Google, one line short of the best form (`[n]`, 99), and a
 * chat never types it, where a literal `[1]` would be taken for a placeholder.
 * Through MyMemory it does worse than `[n]`, 61 of 100 against 93: the name is then
 * dropped, the bench's reason to keep measuring it.
 */
const KEEP_AS_IS = ['FACEIT'];
const KEEP_RE = new RegExp(String.raw`(?<![\p{L}\p{N}])(${KEEP_AS_IS.join('|')})(?![\p{L}\p{N}])`, 'giu');

/** How many placeholders are names': the numbers after them are links' (links.ts). */
export const NAME_COUNT = KEEP_AS_IS.length;

const BRACKET = /[⟦⟧]/;
const PLACEHOLDERS = /⟦\d+⟧/g;

/** The text for the engine, each kept name swapped for its placeholder. */
export function protectNames(text: string): string {
  // A line with brackets of its own keeps its names as typed: restoreNames
  // would take the reader's brackets for the engine's and remove them.
  if (BRACKET.test(text)) return text;
  return text.replace(KEEP_RE, (m) => `⟦${KEEP_AS_IS.findIndex((n) => n.toLowerCase() === m.toLowerCase()) + 1}⟧`);
}

/**
 * The names back in place, in the translation of `sent` (what protectNames gave
 * the engine). A placeholder the engine dropped stays dropped; one it mangled is
 * removed, never shown. When no placeholder went out, any bracket is the reader's.
 * One of `sent` that is no name's is a link's: it stays, for placeLinks (links.ts).
 *
 * shortcut: a line whose only brackets are typed as well-formed placeholders
 * ("⟦1⟧") reads as protected; upgrade by passing protectNames' verdict along
 * if anyone ever types that.
 */
export function restoreNames(translated: string, sent: string): string {
  if (!sent.match(PLACEHOLDERS) || BRACKET.test(sent.replace(PLACEHOLDERS, ''))) return translated;
  return translated
    .replace(/⟦\s*(\d+)\s*⟧/g, (_, n: string) => KEEP_AS_IS[Number(n) - 1] ?? (sent.includes(`⟦${n}⟧`) ? `⟦${n}⟧` : ''))
    // MyMemory pulls the two brackets apart around other words (34 of 100 bench lines), so the pair above misses them.
    .replace(/(⟦\d+⟧)|⟦\s*\d*\s*|\s*⟧/g, '$1');
}
