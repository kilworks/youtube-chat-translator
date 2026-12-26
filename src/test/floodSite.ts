/**
 * YouTube's half of the emoji flood: its chat list and rows. `emojiFlood.test.ts` and the browser
 * harness `test/e2e/emoji-flood.mjs` are shared with the sister repositories, this file is not.
 * No syntax here that Node cannot strip, the harness imports this file.
 */
import { emoji, messageRow, youtubeChat } from '../content/youtubeFixtures.ts';
import type { FloodLine } from './emojiFlood.ts';

const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** A pop-out chat, with a made-up video id. */
export const PAGE_URL = 'https://www.youtube.com/live_chat?is_popout=1&v=kTestLive01';
/** YouTube trims its oldest lines too. How many it keeps was not measured: this is what the list below keeps. */
export const ROWS_IN_PAGE = 150;
export const LIST = 'yt-live-chat-item-list-renderer #items';
export const ROW = 'yt-live-chat-text-message-renderer';
/** The element drawn again when the emoji of a late line come. */
export const BODY = '#message';

/**
 * The images of YouTube load. One that fails is laid out again on its own a moment later, and that
 * work of the page was then counted as the extension's: five times the real cost of a line of emoji.
 */
const image = (name: string): string =>
  emoji(name).replace('src="data:,"', 'src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"');

/** YouTube draws every emoji as an image, the Unicode ones too: only the words are text. */
const words = (text: string): string =>
  [...new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(text)]
    .map(({ segment }) => (/\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20E3/u.test(segment) ? image(segment) : esc(segment)))
    .join('');

const draw = (line: FloodLine, emojis: boolean): string =>
  line.parts.map((p) => ('text' in p ? words(p.text) : emojis ? image(p.emote) : '')).join('');

/**
 * The message as YouTube draws it. A late line shows its words first: YouTube never writes the name
 * of an emoji, and no other extension draws emotes in its chat (platform/detect.ts).
 */
export const bodyHtml = (line: FloodLine): string => draw(line, !line.late);

/** The same message once its emoji are there. */
export const lateBodyHtml = (line: FloodLine): string => draw(line, true);

/**
 * The harness writes the line's number after `<\w+`, which would cut a dashed tag in two. The row
 * carries that number already, and the space before it keeps the harness from finding the tag.
 */
export function rowHtml(line: FloodLine, index: number): string {
  return ` ${messageRow('', `@${line.user}`, bodyHtml(line)).replace(' ', ` data-flood="${index}" `)}`;
}

export const chatHtml = (rows: string): string => youtubeChat(rows);

export const CSS = `yt-live-chat-app{position:fixed;top:0;right:0;bottom:0;width:340px;font-size:13px}
yt-live-chat-app *{box-sizing:border-box}
yt-live-chat-text-message-renderer{display:flex;padding:4px 24px;overflow-wrap:anywhere}
#author-photo{flex:none;width:24px;height:24px;margin-right:16px}#content{min-width:0}
#timestamp,#author-name{margin-right:8px}#menu,#show-original{display:none}
img{width:24px;height:24px;vertical-align:middle}#input-panel{min-height:48px}`;

/** YouTube's list, run in the page: one row appended per message, the oldest dropped over 150. */
export function mountChat(list: HTMLElement): (html: string) => HTMLElement[] {
  const scroller = list.closest('#item-scroller')!;
  list.replaceChildren();
  return (html) => {
    if (!html) return [];
    const box = document.createElement('div');
    box.innerHTML = html;
    const row = box.firstElementChild as HTMLElement;
    list.append(row);
    while (list.children.length > 150) list.firstElementChild!.remove();
    scroller.scrollTop = scroller.scrollHeight;
    return [row];
  };
}
