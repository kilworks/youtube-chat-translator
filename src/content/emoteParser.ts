import type { TextToken } from '~/shared/types';

// Emoji drawn by YouTube are images and never reach this text (selectors.ts reads text
// fragments only). What does reach it: @mentions and bare URLs. `[emote:<id>:<name>]` is the composer's own markup for an emote (composeLogic).
const EMOTE_RE = /\[emote:(\d+):([^\]]+)\]/g;
// A handle in any script (YouTube allows letters of every alphabet, digits, `_`, `-`, `.`
// and `·`), starting with a letter, digit or `_` and never ending on `.`, `-` or `·`, so a
// sentence's full stop after the handle stays outside it.
const MENTION_RE = /(^|[\s,.!?])@([\p{L}\p{N}_](?:[\p{L}\p{M}\p{N}_.·-]*[\p{L}\p{M}\p{N}_])?)/gu;
// Bare domains too (`www.nordtvs.com`, `Eldorado.gg`, `discord.gg/xyz`): measured
// on live chat they reached the engine, which has nothing to translate in them.
// A short list of TLDs, not any dot: "ok.so" or "e.g." must stay words.
const URL_RE =
  /\bhttps?:\/\/[^\s<>"']+|\bwww\.[^\s<>"']+|\b[a-z0-9-]{2,}\.(?:com|gg|tv|net|org|io|be|ly|me|pl|br|bet|xyz|app|link)\b(?:\/[^\s<>"']*)?/gi;

/**
 * An emote name typed as a word (pepeLaugh, catJam, PogChamp): a lowercase
 * stem of two letters or more then a capital, or a PascalCase emote family.
 * Read by the composer only, which keeps these out of what the engine reads.
 */
export const EMOTE_NAME_RE =
  /\b(?:[a-z]{2,}[A-Z][a-zA-Z0-9]*|(?:Pepe|Peepo|Pepo|Pepega|Pog|Pause|Feels|Weird|Okay|Monka|Widepeepo)[A-Z][a-zA-Z0-9]*|BibleThump|ResidentSleeper|NotLikeThis|WutFace|DansGame|SeemsGood|HeyGuys|KomodoHype|CoolCat|TriHard|BabyRage)\b/g;

export interface ParsedContent {
  /** Readable text with placeholders (`:emote:`, `[link]`, `@user`). */
  plain: string;
  /** ONLY the human words, emotes / mentions / urls removed. What we translate. */
  realText: string;
  tokens: TextToken[];
}

interface Marker {
  start: number;
  end: number;
  token: TextToken;
  plain: string;
}

export function parseChatContent(content: string): ParsedContent {
  const markers: Marker[] = [];

  for (const match of content.matchAll(EMOTE_RE)) {
    if (match.index === undefined) continue;
    const id = match[1] ?? '';
    const name = match[2] ?? '';
    markers.push({
      start: match.index,
      end: match.index + match[0].length,
      token: { kind: 'emote', id, name },
      plain: ` :${name}: `,
    });
  }

  for (const match of content.matchAll(URL_RE)) {
    if (match.index === undefined) continue;
    if (overlaps(markers, match.index, match.index + match[0].length)) continue;
    markers.push({
      start: match.index,
      end: match.index + match[0].length,
      token: { kind: 'url', href: match[0] },
      plain: ' [link] ',
    });
  }

  for (const match of content.matchAll(MENTION_RE)) {
    if (match.index === undefined) continue;
    const lead = match[1] ?? '';
    const user = match[2] ?? '';
    const absStart = match.index + lead.length;
    const absEnd = absStart + 1 + user.length; // '@' + user
    if (overlaps(markers, absStart, absEnd)) continue;
    markers.push({
      start: absStart,
      end: absEnd,
      token: { kind: 'mention', user: user.toLowerCase() },
      plain: ` @${user} `,
    });
  }

  markers.sort((a, b) => a.start - b.start);

  const tokens: TextToken[] = [];
  let cursor = 0;
  const plainParts: string[] = [];

  for (const m of markers) {
    if (m.start > cursor) {
      const slice = content.slice(cursor, m.start);
      tokens.push({ kind: 'text', value: slice });
      plainParts.push(slice);
    }
    tokens.push(m.token);
    plainParts.push(m.plain);
    cursor = m.end;
  }
  if (cursor < content.length) {
    const slice = content.slice(cursor);
    tokens.push({ kind: 'text', value: slice });
    plainParts.push(slice);
  }

  const plain = plainParts.join('').replace(/\s+/g, ' ').trim();
  // Words shaped like an emote name stay: YouTube emoji are images, so these are products or people (vivoX200).
  const realText = tokens
    .filter((t): t is { kind: 'text'; value: string } => t.kind === 'text')
    .map((t) => t.value)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
  return { plain, realText, tokens };
}

/**
 * The @mentions of a line, as typed, each once. They never go to the engine
 * (realText leaves them out), and they used to never come back either: with
 * "replace" display a reply lost who it answered. The translation now leads
 * with them.
 */
export function mentionsOf(content: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const m of content.matchAll(MENTION_RE)) {
    const user = m[2] ?? '';
    if (seen.has(user.toLowerCase())) continue;
    seen.add(user.toLowerCase());
    out.push(`@${user}`);
  }
  return out;
}

function overlaps(markers: Marker[], start: number, end: number): boolean {
  for (const m of markers) {
    if (start < m.end && end > m.start) return true;
  }
  return false;
}
