/**
 * YouTube live chat rows for the unit tests, cut from the recon of 2026-12-18 (real lives,
 * signed out and signed in). Names and ids are made up. test/e2e/youtube-dom.mjs carries the same
 * shapes for the offline gates; youtubeFixtures.parity.test.ts fails when they drift apart.
 */

const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

let nextId = 0;
const rowId = (): string => `ChwKGkNLdGVzdHJvd${String(nextId++).padStart(6, '0')}`;

/** An emoji as YouTube draws it inside the message: an image with no text. */
export function emoji(alt = 'stayhome'): string {
  return `<img class="emoji yt-formatted-string style-scope yt-live-chat-text-message-renderer" src="data:," alt="${esc(alt)}" shared-tooltip-text=":${esc(alt)}:">`;
}

const author = (user: string): string =>
  `<yt-live-chat-author-chip><span id="prepend-chat-badges"></span><span id="author-name" dir="auto">${esc(user)}<span id="chip-badges"></span></span><span id="chat-badges"></span></yt-live-chat-author-chip>`;

/** A viewer's message: photo, then timestamp, name and message as runs of `#content`. */
export function messageRow(text: string, user = '@viewer-one', extra = ''): string {
  return `<yt-live-chat-text-message-renderer id="${rowId()}" author-type=""><yt-img-shadow id="author-photo"></yt-img-shadow><div id="content"><span id="timestamp">7:56 PM</span>${author(user)}<div id="before-content-buttons"></div><span id="message-container"><span id="message-prefix-icon-container"></span><span id="message" dir="auto">${esc(text)}${extra}</span></span><span id="hover-message" dir="auto"></span><span id="deleted-state"></span><a href="#" id="show-original"></a></div><div id="menu"></div></yt-live-chat-text-message-renderer>`;
}

/** A Super Chat: a header with name and amount, the viewer's text in `#content > #message`. */
export function paidRow(text: string, user = '@viewer-two', amount = '$5.00'): string {
  return `<yt-live-chat-paid-message-renderer id="${rowId()}"><div id="card"><div id="header"><yt-img-shadow id="author-photo"></yt-img-shadow><div id="header-content"><div id="header-content-primary-column"><div id="single-line"><div id="author-name-chip">${author(user)}</div><div id="purchase-amount-column"><div id="purchase-amount"><yt-formatted-string>${esc(amount)}</yt-formatted-string></div></div></div></div></div><span id="timestamp">7:56 PM</span></div><div id="content"><div id="message" dir="auto">${esc(text)}</div></div></div></yt-live-chat-paid-message-renderer>`;
}

/** YouTube's own engagement notice (chat rules, subscribers-only mode): not a viewer's line. */
export function roomMessage(text: string): string {
  return `<yt-live-chat-viewer-engagement-message-renderer id="${rowId()}"><div id="content"><yt-formatted-string id="message">${esc(text)}</yt-formatted-string></div></yt-live-chat-viewer-engagement-message-renderer>`;
}

/**
 * The chat document's root, as a signed-out viewer gets it ("Sign in to chat"), or with the
 * signed-in message box.
 */
export function youtubeChat(rows: string, opts: { composer?: boolean } = {}): string {
  const foot = opts.composer
    ? '<yt-live-chat-message-input-renderer id="live-chat-message-input"><div id="container"><div id="top"><yt-img-shadow id="avatar"></yt-img-shadow><div id="input-container"><yt-live-chat-text-input-field-renderer id="input"><div id="input" contenteditable="" aria-label="Chat..."></div></yt-live-chat-text-input-field-renderer><div id="emoji-picker-button"></div></div><div id="right"></div></div><div id="buttons"><div id="send-button"></div></div></div></yt-live-chat-message-input-renderer>'
    : '<yt-live-chat-message-renderer><div id="message">Sign in to chat</div></yt-live-chat-message-renderer>';
  return `<yt-live-chat-app><yt-live-chat-renderer><div id="contents"><div id="chat-messages"><div id="contents"><div id="chat"><yt-live-chat-item-list-renderer><div id="contents"><div id="item-scroller" style="overflow-y: auto; height: 600px;"><div id="item-offset"><div id="items">${rows}</div></div></div></div></yt-live-chat-item-list-renderer></div><div id="input-panel">${foot}</div></div></div></div></yt-live-chat-renderer></yt-live-chat-app>`;
}
