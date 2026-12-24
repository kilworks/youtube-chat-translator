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

/** The scroller: rows live in `#items` below it, YouTube keeps the newest at its bottom. */
export const LIST_SELECTORS = ['yt-live-chat-item-list-renderer #item-scroller'] as const;

/**
 * A viewer's line: a message, or a Super Chat, whose text is the viewer's own. Left out by
 * their tag: membership cards, Super Stickers, YouTube's engagement notices (chat rules,
 * subscribers-only mode) and the placeholders of lines still loading.
 */
export const ROW_SELECTOR = 'yt-live-chat-text-message-renderer, yt-live-chat-paid-message-renderer';

/** Rows draw the same in a recorded chat: the document says it, see `isReplayPage`. */
export const REPLAY_ROW_SELECTOR = ':not(*)';

/** A recorded chat played back with its video (`/live_chat_replay`): seeking brings lines back. */
export function isReplayPage(): boolean {
  return location.pathname.startsWith('/live_chat_replay');
}

/**
 * The body: text nodes beside emoji images (`img.emoji`), which have no text and stay out. The
 * Twitch marker is for the tests shared with the sister extensions; YouTube never draws it.
 */
export const TEXT_SELECTOR = '#message, [data-a-target="chat-message-text"]';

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

/** No attribute carries the author: the name is the text of `#author-name` (selectors.ts). */
export const USERNAME_ATTRS = [] as const;
export const USERNAME_SELECTORS = ['#author-name'] as const;

export const BODY_PART_SELECTOR = TEXT_SELECTOR;

/**
 * `#content` holds timestamp, name and message as inline runs in a message row, and the
 * message block in a Super Chat: a translation appended there sits right under the message.
 */
export const INJECTION_TARGETS = ['#content'] as const;

/** The chat document's own root: header, list, ticker and the message box. */
export const CHAT_PANEL_SELECTOR = 'yt-live-chat-renderer';

/**
 * The message box of a signed-in viewer (measured signed in on 2026-12-18): an editable div
 * inside YouTube's input field element. Signed out, or in a members-only or subscribers-only
 * chat, YouTube draws no box at all.
 */
export const COMPOSE_SELECTORS = ['yt-live-chat-text-input-field-renderer #input[contenteditable]:not([contenteditable="false"])'];

/** The row of the message box (avatar, field, emoji button), where the language chip sits. */
export const ACTION_BAR_SELECTOR = 'yt-live-chat-message-input-renderer #top';

/** The shared key of a chat whose address has not named its live. */
export const UNNAMED_LIVE = 'live';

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
  if (parts[0] === 'live_chat' || parts[0] === 'live_chat_replay') return VIDEO_ID.test(v) ? v : UNNAMED_LIVE;
  return undefined;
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

let named: string | undefined;

/**
 * The live this chat document belongs to: the first one named, for good, or the shared key until then.
 * YouTube draws every live's chat in a new document (measured 2026-12-24), and the old one stays up to
 * two seconds under an address that already names the next live.
 */
export function currentChannel(): string | undefined {
  if (!isChatDocument()) return undefined;
  if (named) return named;
  const channel = channelFromUrl(pageHref()) ?? channelFromUrl(location.href);
  if (channel !== UNNAMED_LIVE) named = channel;
  return channel;
}
