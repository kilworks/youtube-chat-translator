/**
 * YouTube live chat (`www.youtube.com/live_chat` and `/live_chat_replay`): every selector the
 * content script reads.
 *
 * The chat is its own document: an iframe (`#chatframe`) in the watch page, or the page itself
 * in the pop-out chat. Measured on 2026-12-18 on real lives, signed out (CloakBrowser) and
 * signed in (the message box): Polymer elements in the light DOM, no shadow root, ids that
 * YouTube itself keys its styles on. No class name is read: YouTube's are `style-scope` noise.
 */

export const PLATFORM_NAME = 'YouTube';

/**
 * What the tests shared with the sister extensions draw, so that they read a row here too: a row,
 * its author, its words, their emotes and the chat around it. YouTube never draws any of them.
 */
const SHARED_TESTS = {
  row: '.chat-line__message',
  author: 'data-a-user',
  name: '[data-a-target="chat-message-username"]',
  text: '[data-a-target="chat-message-text"]',
  emote: '[data-a-target="chat-line-message-body"] img[alt]',
  panel: '.chat-room__content',
} as const;

/** The scroller: rows live in `#items` below it, YouTube keeps the newest at its bottom. */
export const LIST_SELECTORS = ['yt-live-chat-item-list-renderer #item-scroller'] as const;

/**
 * A viewer's line: a message, or a Super Chat, whose text is the viewer's own. Left out by
 * their tag: membership cards, Super Stickers, YouTube's engagement notices (chat rules,
 * subscribers-only mode) and the placeholders of lines still loading.
 */
export const ROW_SELECTOR = `yt-live-chat-text-message-renderer, yt-live-chat-paid-message-renderer, ${SHARED_TESTS.row}`;

/** Rows draw the same in a recorded chat: the document says it, see `isReplayPage`. */
export const REPLAY_ROW_SELECTOR = ':not(*)';

/** A recorded chat played back with its video (`/live_chat_replay`): seeking brings lines back. */
export function isReplayPage(): boolean {
  return location.pathname.startsWith('/live_chat_replay');
}

/** The body: text nodes beside emoji images (`img.emoji`), which have no text and stay out. */
export const TEXT_SELECTOR = `#message, ${SHARED_TESTS.text}`;

/** The emoji, images inside the message: the badges beside the author are images too. */
export const EMOTE_SELECTOR = `#message img[alt], ${SHARED_TESTS.emote}`;
/** What YouTube shows when the pointer rests on an emoji: how it is typed, `:stayhome:`. Its `alt` is the bare name, or the character of a standard one. */
export const EMOTE_TYPED_ATTR = 'shared-tooltip-text';

/**
 * Lines YouTube writes itself into a viewer's row: the "say hi" greeting is drawn exactly like a
 * message, in the reader's YouTube language. Measured in English and French (2026-12-18).
 */
export const NOTICE_TEXT = /^(?:said hi|a dit bonjour)$/;

/**
 * A message removed by a moderator. YouTube's own script (read 2026-12-24) keeps the row, hides its
 * words behind a notice and sets this attribute on it.
 */
export const DELETED_SELECTOR = ':is(yt-live-chat-text-message-renderer, yt-live-chat-paid-message-renderer)[is-deleted]';

/** No attribute of YouTube carries the author: the name is the text of `#author-name` (selectors.ts). */
export const USERNAME_ATTRS = [SHARED_TESTS.author] as const;
export const USERNAME_SELECTORS = ['#author-name', SHARED_TESTS.name] as const;

export const BODY_PART_SELECTOR = TEXT_SELECTOR;

/**
 * `#content` holds timestamp, name and message as inline runs in a message row, and the
 * message block in a Super Chat: a translation appended there sits right under the message.
 */
export const INJECTION_TARGETS = ['#content'] as const;

/** The chat document's own root: header, list, ticker and the message box. */
export const CHAT_PANEL_SELECTOR = `yt-live-chat-renderer, ${SHARED_TESTS.panel}`;

/**
 * The message box of a signed-in viewer (measured signed in on 2026-12-18): an editable div
 * inside YouTube's input field element. Signed out, or in a members-only or subscribers-only
 * chat, YouTube draws no box at all.
 */
export const COMPOSE_SELECTORS = ['yt-live-chat-text-input-field-renderer #input[contenteditable]:not([contenteditable="false"])'];

/** The button that sends the box. Read in the template of YouTube's own chat script, 2026-12-29. */
export const SEND_BUTTON = 'yt-live-chat-message-input-renderer #send-button';

/** The row of the message box (avatar, field, emoji button), where the language chip sits. */
export const ACTION_BAR_SELECTOR = 'yt-live-chat-message-input-renderer #top';

const VIDEO_ID = /^[\w-]{11}$/;

/**
 * The live a page belongs to, keyed by its video id: `/watch?v=`, `/live/<id>`, and the chat
 * documents, which carry `v` in the pop-out. Inside the watch page the chat iframe's address
 * holds only an opaque `continuation`: its parent page is asked (`pageHref`).
 * A chat whose live cannot be named still translates, under one shared key.
 */
export function channelFromUrl(href: string): string | undefined {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return undefined;
  }
  const parts = url.pathname.split('/').filter(Boolean);
  const v = url.searchParams.get('v') ?? '';
  if (parts[0] === 'watch' && VIDEO_ID.test(v)) return v;
  if (parts[0] === 'live' && parts[1] && VIDEO_ID.test(parts[1])) return parts[1];
  if (parts[0] === 'live_chat' || parts[0] === 'live_chat_replay') return VIDEO_ID.test(v) ? v : 'live';
  return undefined;
}

/** A list entry that is an address of YouTube, pasted with or without its protocol. */
function pastedAddress(entry: string): URL | undefined {
  try {
    const url = new URL(/^https?:\/\//i.test(entry) ? entry : `https://${entry}`);
    return /^(?:(?:www|m|studio)\.)?youtube\.com$|^youtu\.be$/.test(url.hostname) ? url : undefined;
  } catch {
    return undefined;
  }
}

/** The live in a list entry: the video id a pasted address holds, else the entry as typed. Empty for a page that is no live. */
export function liveFromEntry(entry: string): string {
  const url = pastedAddress(entry);
  if (!url) return entry;
  const id = url.hostname === 'youtu.be' ? url.pathname.slice(1) : channelFromUrl(url.href);
  return id && VIDEO_ID.test(id) ? id : '';
}

/** The viewer in a list entry: the handle a pasted address holds, else the entry as typed. Empty for a page without one. */
export function handleFromEntry(entry: string): string {
  const url = pastedAddress(entry);
  if (!url) return entry.replace(/^@/, '');
  try {
    return /^\/@([^/]+)/.exec(decodeURIComponent(url.pathname))?.[1] ?? '';
  } catch {
    return '';
  }
}

/**
 * The address that names the live: the chat document's own when it carries `v`, else its parent
 * page's (same origin inside YouTube). A chat embedded on another site keeps its own.
 */
export function pageHref(): string {
  if (new URLSearchParams(location.search).has('v')) return location.href;
  try {
    return window.top?.location.href ?? location.href;
  } catch {
    return location.href;
  }
}

/**
 * The chat itself, in the watch page's iframe or the pop-out. The script also lands in the watch
 * page when it is injected again after an update (every frame of a YouTube tab): it stays idle there.
 */
export function isChatDocument(): boolean {
  return /^\/live_chat(?:_replay)?\/?$/.test(location.pathname);
}

let channel: string | undefined;

/**
 * The live this chat document belongs to: the first answer, for good, the shared key included.
 * YouTube draws every live's chat in a new document, and the old one stays up to two seconds under an
 * address that already names the next live. A page that does not name its live when the chat opens
 * (`/@handle/live`) never does: a name that comes later is another live's (measured 2026-12-24).
 */
export function currentChannel(): string | undefined {
  if (!isChatDocument()) return undefined;
  channel ??= channelFromUrl(pageHref()) ?? channelFromUrl(location.href);
  return channel;
}
