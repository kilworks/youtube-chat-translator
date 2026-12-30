import { LINK_RE, linkMark, trimLink, withoutMarks } from '~/shared/links';
import { SHOUTED_END } from '~/shared/normalize';
import type { TextToken } from '~/shared/types';
import { CHANNEL_LINK_SOURCE, HANDLE_SOURCE, linksWithChannels } from './handle';

// Emoji drawn by YouTube are images and never reach this text (selectors.ts reads text
// fragments only). What does reach it: @mentions and bare URLs. `[emote:<id>:<name>]` is the composer's own markup for an emote (composeLogic).
const EMOTE_RE = /\[emote:(\d+):([^\]]+)\]/g;
const ANY_LINK_RE = new RegExp(`${CHANNEL_LINK_SOURCE}|${LINK_RE.source}`, 'giu');
/** A handle as handle.ts defines it. Not behind a Latin letter, a digit or an address's own signs: any other sign, or a word of a script without spaces, may touch a name. */
const MENTION_RE = new RegExp(`(^|[^\\p{Script=Latin}\\p{M}\\p{N}_+%-])@(${HANDLE_SOURCE})`, 'gu');

/**
 * Real names that have the shape of an emote name once typed in chat, a lowercase stem
 * then a capital: "macOS" is written that way, "youTube" is a missed first capital.
 * Taken out, they left "I use every day" to translate. Compared without case, whole word only.
 */
const REAL_NAMES = [
  // Sites, apps and brands
  'YouTube', 'YouTuber', 'TikTok', 'TikToker', 'WhatsApp', 'FaceBook', 'FaceTime', 'SnapChat', 'LinkedIn', 'PayPal',
  'GitHub', 'GitLab', 'OnlyFans', 'SoundCloud', 'StreamElements', 'StreamLabs', 'DoorDash', 'McDonald',
  'RedBull', 'PlayStation', 'GameBoy', 'GameCube', 'GamePass', 'SteamDeck', 'AirPods', 'MacBook', 'AliExpress', 'BitCoin', 'MasterCard',
  'GeForce', 'NVidia', 'OnePlus', 'PowerPoint', 'PhotoShop', 'AfterEffects', 'DeepSeek', 'DeepMind', 'JavaScript', 'TypeScript',
  'WordPress', 'FreeBSD', 'MySQL', 'DeepL', 'FireFox', 'BlueSky', 'LibreOffice', 'OpenOffice', 'OneDrive', 'DropBox',
  // Games
  'CSGO', 'PokemonGO', 'GTAV', 'GTAVI', 'DayZ', 'WarZone', 'FortNite', 'MineCraft', 'OverWatch', 'BattleField', 'StarCraft', 'WarCraft',
  'HearthStone', 'RimWorld', 'FaceIt', 'SpeedRun', 'SpeedRunner', 'RuneScape', 'EldenRing', 'GeoGuessr', 'BeamNG', 'TrackMania',
  // Products that end with an acronym. Whole names, not "anything ending in PC": wavePC is an emote.
  'macOS', 'iPadOS', 'watchOS', 'tvOS', 'visionOS', 'webOS', 'wearOS', 'steamOS', 'chromeOS', 'hyperOS', 'harmonyOS',
  'openAI', 'metaAI', 'characterAI', 'googleAI', 'geminiAI', 'mistralAI', 'chatGPT', 'autoGPT',
  'appleTV', 'googleTV', 'androidTV', 'fireTV', 'smartTV', 'youTubeTV', 'plutoTV', 'twitchTV', 'kickTV', 'afreecaTV', 'lastFM',
  'restAPI', 'twitchAPI', 'kickAPI', 'youTubeAPI', 'discordAPI', 'steamVR', 'metaVR', 'psVR', 'gtaRP', 'fiveM', 'redM', 'eaFC', 'fifaFC',
  'liverpoolFC', 'chelseaFC', 'arsenalFC', 'barcelonaFC', 'bayernFC', 'portoFC',
  'touchID', 'faceID', 'appleID', 'steamID', 'userID', 'playerID', 'discordID', 'gamingPC', 'miniPC',
  // People
  'LeBron', 'DeBruyne', 'VanDijk', 'DiCaprio', 'McGregor', 'McLaren', 'DeRozan', 'DeNiro',
];

/** The edges of a word: to `\b` alone, the "Ç" of "ÇokGüzel" is a space. Latin only: an emote glued to Korean is still one. */
const WORD_START = String.raw`(?<![\u00C0-\u024F\u1E00-\u1EFF])\b`;
const WORD_END = String.raw`\b(?![\u00C0-\u024F\u1E00-\u1EFF])`;

/**
 * What a lowercase stem and a capital can be besides an emote, as a pattern without the
 * `i` flag (the composer splices it into a bigger one): a name of the list, or
 * "zuschauerInnen", which is how German writes both genders.
 */
function notAnEmote(): string {
  const anyCase = (name: string): string => name.replace(/[a-z]/gi, (c) => `[${c.toLowerCase()}${c.toUpperCase()}]`);
  return String.raw`(?:(?:${REAL_NAMES.map(anyCase).join('|')})(?:s|\d+)?|[a-z]{4,}Innen)\b`;
}

/**
 * An emote name typed as a word (pepeLaugh, catJam, PogChamp): a lowercase
 * stem of two letters or more then a capital, or a PascalCase emote family.
 * Not a word shouted at its end ("letsGOOOO"), which has the same shape.
 * Read by the composer only, which keeps these out of what the engine reads.
 */
export const EMOTE_NAME_RE = new RegExp(
  String.raw`${WORD_START}(?:(?=[a-z]{2,}[A-Z])(?!${notAnEmote()}|${SHOUTED_END})[a-zA-Z][a-zA-Z0-9]*|(?:Pepe|Peepo|Pepo|Pepega|Pog|Pause|Feels|Weird|Okay|Monka|Widepeepo)[A-Z][a-zA-Z0-9]*|BibleThump|ResidentSleeper|NotLikeThis|WutFace|DansGame|SeemsGood|HeyGuys|KomodoHype|CoolCat|TriHard|BabyRage)${WORD_END}`,
  'g',
);

export interface ParsedContent {
  /** Readable text with placeholders (`:emote:`, `[link]`, `@user`). */
  plain: string;
  /** ONLY the human words, emotes / mentions / urls removed. What detection and the filters read. */
  realText: string;
  /** realText with each of `links` kept in place as a linkMark: what goes to the engine. */
  linked: string;
  /** What travels as a place in the sentence, as typed, in the order of its marks: links, and the @names inside it. */
  links: string[];
  /** The @mentions that lead the line, as typed, each once: who it is for. They stay in front of the translation. */
  mentions: string[];
  tokens: TextToken[];
}

interface Marker {
  start: number;
  end: number;
  token: TextToken;
  plain: string;
}

/** Words of the line to keep as typed (keptWords.ts), marked like links. */
export type KeepWords = (text: string, links: readonly string[]) => { text: string; links: string[] };

export function parseChatContent(content: string, keep?: KeepWords): ParsedContent {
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

  for (const match of linksWithChannels(content, ANY_LINK_RE)) {
    const href = trimLink(match.link);
    if (overlaps(markers, match.index, match.index + href.length)) continue;
    markers.push({
      start: match.index,
      end: match.index + href.length,
      token: { kind: 'url', href },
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
  const realText = dropForeignEmotes(
    tokens
      .filter((t): t is { kind: 'text'; value: string } => t.kind === 'text')
      .map((t) => t.value)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim(),
  );
  // "merci à @a et @b pour le raid", its names taken out, went to the engine as "merci à et pour le raid".
  const first = tokens.findIndex((t) => t.kind === 'url' || (t.kind === 'text' && /[\p{L}\p{N}]/u.test(t.value)));
  const typed = markers.map((m) => content.slice(m.start, m.end));
  const mentions = new Map<string, string>();
  const links: string[] = [];
  let marker = 0;
  const words = tokens.map((t, i): string => {
    if (t.kind === 'text') return t.value;
    const as = typed[marker++] ?? '';
    if (t.kind === 'mention' && (first < 0 || i < first)) {
      if (!mentions.has(t.user)) mentions.set(t.user, as);
      return ' ';
    }
    if (t.kind === 'emote') return ' ';
    links.push(as);
    // Nothing added around a mark: what touches the link touches it in the translation too.
    return linkMark(links.indexOf(as));
  });
  const joined = words.join('').replace(/\s+/g, ' ').trim();
  const kept = keep?.(joined, links);
  if (kept && kept.links.length > links.length) return { plain, realText, linked: dropForeignEmotes(kept.text), links: kept.links, mentions: [...mentions.values()], tokens };
  return { plain, realText, linked: links.length > 0 ? dropForeignEmotes(joined) : realText, links, mentions: [...mentions.values()], tokens };
}

/**
 * A name in capitals with an emote's ending (OMEGALUL, CATJAM), typed between spaces, in a line
 * whose words are all of another script: there it is no word of the sentence. In a Latin line it
 * may be one ("in the MICROWAVE"), and it stays.
 */
const CAPS_EMOTE_RE = /(?<!\S)[A-Z0-9]{2,}(?:LUL|KEK|JAM|HUG|LOVE|WAVE|DAB)\d*(?!\S)/g;

function dropForeignEmotes(text: string): string {
  const rest = text.replace(CAPS_EMOTE_RE, ' ');
  const words = withoutMarks(rest);
  if (rest === text || !/\p{L}/u.test(words) || /\p{Script=Latin}/u.test(words)) return text;
  return rest.replace(/\s+/g, ' ').trim();
}

/**
 * The @mentions that lead a line, as typed, each once. They never go to the engine
 * (realText leaves them out), and they used to never come back either: with
 * "replace" display a reply lost who it answered. The translation now leads
 * with them.
 */
export function mentionsOf(content: string): string[] {
  return parseChatContent(content).mentions;
}

function overlaps(markers: Marker[], start: number, end: number): boolean {
  for (const m of markers) {
    if (start < m.end && end > m.start) return true;
  }
  return false;
}
