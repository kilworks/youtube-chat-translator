import { LINK_RE, linkMark, trimLink, withoutMarks } from '~/shared/links';
import { SHOUTED_END } from '~/shared/normalize';
import type { TextToken } from '~/shared/types';
import { HANDLE_SOURCE } from './handle';

// Emoji drawn by YouTube are images and never reach this text (selectors.ts reads text
// fragments only). What does reach it: @mentions and bare URLs. `[emote:<id>:<name>]` is the composer's own markup for an emote (composeLogic).
const EMOTE_RE = /\[emote:(\d+):([^\]]+)\]/g;
// A handle as handle.ts defines it, after the start of the line, a space or a punctuation mark.
const MENTION_RE = new RegExp(`(^|[\\s,.!?])@(${HANDLE_SOURCE})`, 'gu');

/**
 * Real names that have the shape of an emote name once typed in chat, a lowercase stem
 * then a capital: "macOS" is written that way, "youTube" is a missed first capital.
 * Deleted, they left "I use every day" to translate. Compared without case, whole word only.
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
  'appleTV', 'googleTV', 'androidTV', 'fireTV', 'smartTV', 'youTubeTV', 'plutoTV', 'twitchTV', 'kickTV', 'lastFM',
  'restAPI', 'twitchAPI', 'kickAPI', 'youTubeAPI', 'discordAPI', 'steamVR', 'metaVR', 'psVR', 'gtaRP', 'fiveM', 'redM', 'eaFC', 'fifaFC',
  'liverpoolFC', 'chelseaFC', 'arsenalFC', 'barcelonaFC', 'bayernFC', 'portoFC',
  'touchID', 'faceID', 'appleID', 'steamID', 'userID', 'playerID', 'discordID', 'gamingPC', 'miniPC',
  // People
  'LeBron', 'DeBruyne', 'VanDijk', 'DiCaprio', 'McGregor', 'McLaren', 'DeRozan', 'DeNiro',
];

/**
 * What a lowercase stem and a capital can be besides an emote, as a pattern without the
 * `i` flag (the composer splices it into a bigger one): a name of the list, or
 * "zuschauerInnen", which is how German writes both genders.
 */
function notAnEmote(): string {
  const anyCase = (name: string): string => name.replace(/[a-z]/gi, (c) => `[${c.toLowerCase()}${c.toUpperCase()}]`);
  return String.raw`(?:(?:${REAL_NAMES.map(anyCase).join('|')})s?|[a-z]{4,}Innen)\b`;
}

/**
 * An emote name typed as a word (pepeLaugh, catJam, PogChamp): a lowercase
 * stem of two letters or more then a capital, or a PascalCase emote family.
 * Read by the composer only, which keeps these out of what the engine reads.
 */
export const EMOTE_NAME_RE = new RegExp(
  String.raw`\b(?:(?=[a-z]{2,}[A-Z])(?!${notAnEmote()}|${SHOUTED_END})[a-zA-Z][a-zA-Z0-9]*|(?:Pepe|Peepo|Pepo|Pepega|Pog|Pause|Feels|Weird|Okay|Monka|Widepeepo)[A-Z][a-zA-Z0-9]*|BibleThump|ResidentSleeper|NotLikeThis|WutFace|DansGame|SeemsGood|HeyGuys|KomodoHype|CoolCat|TriHard|BabyRage)\b`,
  'g',
);

export interface ParsedContent {
  /** Readable text with placeholders (`:emote:`, `[link]`, `@user`). */
  plain: string;
  /** ONLY the human words, emotes / mentions / urls removed. What detection and the filters read. */
  realText: string;
  /** realText with each link kept in place as a linkMark: what goes to the engine. */
  linked: string;
  /** The links, as typed, in the order of their marks. */
  links: string[];
  /** The @mentions, as typed, each once. */
  mentions: string[];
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
  const mentions = new Map<string, string>();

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

  for (const match of content.matchAll(LINK_RE)) {
    if (match.index === undefined) continue;
    const href = trimLink(match[0]);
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
    if (!mentions.has(user.toLowerCase())) mentions.set(user.toLowerCase(), `@${user}`);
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
  const links = tokens.flatMap((t) => (t.kind === 'url' ? [t.href] : []));
  return { plain, realText, linked: links.length > 0 ? dropForeignEmotes(withLinkMarks(tokens, links)) : realText, links, mentions: [...mentions.values()], tokens };
}

/** The words of the line with each link kept as its mark, the same one for a link typed again. */
function withLinkMarks(tokens: TextToken[], links: string[]): string {
  return tokens
    // Nothing added around a mark: what touches the link touches it in the translation too.
    .map((t) => (t.kind === 'text' ? t.value : t.kind === 'url' ? linkMark(links.indexOf(t.href)) : ' '))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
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
 * The @mentions of a line, as typed, each once. They never go to the engine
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
