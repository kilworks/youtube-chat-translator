/**
 * YouTube live chat rows for the offline gates. Copied from src/content/youtubeFixtures.ts (cut from
 * the recon of 2026-12-18) so the harnesses can use them without importing TS.
 * src/content/youtubeFixtures.parity.test.ts fails when the row shapes drift apart.
 */

const esc = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

let nextId = 0;
const rowId = () => `ChwKGkNLdGVzdHJvd${String(nextId++).padStart(6, '0')}`;

/** An emoji as YouTube draws it inside the message: an image with no text. */
export function emoji(alt = 'stayhome') {
  return `<img class="emoji yt-formatted-string style-scope yt-live-chat-text-message-renderer" src="data:," alt="${esc(alt)}" shared-tooltip-text=":${esc(alt)}:">`;
}

const author = (user) =>
  `<yt-live-chat-author-chip><span id="prepend-chat-badges"></span><span id="author-name" dir="auto">${esc(user)}<span id="chip-badges"></span></span><span id="chat-badges"></span></yt-live-chat-author-chip>`;

/** A viewer's message: photo, then timestamp, name and message as runs of `#content`. */
export function messageRow(text, user = '@viewer-one', extra = '') {
  return `<yt-live-chat-text-message-renderer id="${rowId()}" author-type=""><yt-img-shadow id="author-photo"></yt-img-shadow><div id="content"><span id="timestamp">7:56 PM</span>${author(user)}<div id="before-content-buttons"></div><span id="message-container"><span id="message-prefix-icon-container"></span><span id="message" dir="auto">${esc(text)}${extra}</span></span><span id="hover-message" dir="auto"></span><span id="deleted-state"></span><a href="#" id="show-original"></a></div><div id="menu"></div></yt-live-chat-text-message-renderer>`;
}

/** A Super Chat: a header with name and amount, the viewer's text in `#content > #message`. */
export function paidRow(text, user = '@viewer-two', amount = '$5.00') {
  return `<yt-live-chat-paid-message-renderer id="${rowId()}"><div id="card"><div id="header"><yt-img-shadow id="author-photo"></yt-img-shadow><div id="header-content"><div id="header-content-primary-column"><div id="single-line"><div id="author-name-chip">${author(user)}</div><div id="purchase-amount-column"><div id="purchase-amount"><yt-formatted-string>${esc(amount)}</yt-formatted-string></div></div></div></div></div><span id="timestamp">7:56 PM</span></div><div id="content"><div id="message" dir="auto">${esc(text)}</div></div></div></yt-live-chat-paid-message-renderer>`;
}

/** YouTube's own engagement notice (chat rules, subscribers-only mode): not a viewer's line. */
export function roomMessage(text) {
  return `<yt-live-chat-viewer-engagement-message-renderer id="${rowId()}"><div id="content"><yt-formatted-string id="message">${esc(text)}</yt-formatted-string></div></yt-live-chat-viewer-engagement-message-renderer>`;
}

/**
 * The chat document's root, as a signed-out viewer gets it ("Sign in to chat"), or with the
 * signed-in message box.
 */
export function youtubeChat(rows, opts = {}) {
  const foot = opts.composer
    ? '<yt-live-chat-message-input-renderer id="live-chat-message-input"><div id="container"><div id="top"><yt-img-shadow id="avatar"></yt-img-shadow><div id="input-container"><yt-live-chat-text-input-field-renderer id="input"><div id="input" contenteditable="" aria-label="Chat..."></div></yt-live-chat-text-input-field-renderer><div id="emoji-picker-button"></div></div><div id="right"></div></div><div id="buttons"><div id="send-button"></div></div></div></yt-live-chat-message-input-renderer>'
    : '<yt-live-chat-message-renderer><div id="message">Sign in to chat</div></yt-live-chat-message-renderer>';
  return `<yt-live-chat-app><yt-live-chat-renderer><div id="contents"><div id="chat-messages"><div id="contents"><div id="chat"><yt-live-chat-item-list-renderer><div id="contents"><div id="item-scroller" style="overflow-y: auto; height: 600px;"><div id="item-offset"><div id="items">${rows}</div></div></div></div></yt-live-chat-item-list-renderer></div><div id="input-panel">${foot}</div></div></div></div></yt-live-chat-renderer></yt-live-chat-app>`;
}

// ---------------------------------------------------------------------------------------
// Page and network scaffolding shared by the offline gates. Nothing here touches the network:
// the page is served from a route on a www.youtube.com address.
// ---------------------------------------------------------------------------------------

/** Made-up video ids, shaped like real ones (11 characters). Never a real live. */
export const ROOM_ONE = 'kTestLive01';
export const ROOM_TWO = 'kTestLive02';

/** The pop-out chat of a live: the chat document itself, with the video id in its address. */
export const roomUrl = (room = ROOM_ONE) => `https://www.youtube.com/live_chat?is_popout=1&v=${room}`;

/** A whole pop-out chat document around the fixtures above: dark, as YouTube draws it at night. */
export function youtubePage(rows = '', { composer = false, style = '', head = '', after = '' } = {}) {
  return `<!doctype html><html lang="en" dark><head><meta charset="utf-8"><title>kt fixture</title>
<style>*{box-sizing:border-box}html,body{margin:0;height:100%;background:#0f0f0f;color:#fff;font:13px/16px Roboto,Arial,sans-serif}
yt-live-chat-app,yt-live-chat-renderer{display:flex;flex-direction:column;height:100vh}
yt-live-chat-renderer > #contents,#chat-messages,#chat-messages > #contents{display:flex;flex-direction:column;flex:1;min-height:0}
#chat{flex:1;min-height:0}yt-live-chat-item-list-renderer,yt-live-chat-item-list-renderer > #contents{display:block;height:100%}
#item-scroller{height:100% !important;overflow-y:scroll !important}
yt-live-chat-text-message-renderer,yt-live-chat-paid-message-renderer,yt-live-chat-viewer-engagement-message-renderer{display:flex;padding:4px 24px;align-items:flex-start}
yt-img-shadow#author-photo{flex:none;width:24px;height:24px;margin-right:16px;border-radius:50%;background:#555}
#timestamp{color:#aaa;font-size:11px;margin-right:8px}#author-name{color:#aaa;margin-right:8px;font-weight:500}
#menu{display:none}#input-panel{padding:12px 24px;min-height:48px;border-top:1px solid #333}
yt-live-chat-text-input-field-renderer #input{display:block;min-height:20px;border-bottom:1px solid #555}${style}</style>${head}</head>
<body>${youtubeChat(rows, { composer })}${after}</body></html>`;
}

/**
 * Answer every YouTube request locally. Returns the list of sub-resource URLs that were answered
 * with an empty 204 (a harness that wants to fail on an escape reads it).
 *
 * @param opts.page () => HTML served for the document (called on each navigation)
 */
export async function routeYouTube(ctx, { page } = {}) {
  const sorties = [];
  await ctx.route(/^https?:\/\/([\w-]+\.)*youtube\.com\//, async (route) => {
    const req = route.request();
    if (req.resourceType() === 'document') {
      await route.fulfill({ status: 200, contentType: 'text/html', body: page ? page() : youtubePage() });
      return;
    }
    sorties.push(req.url());
    await route.fulfill({ status: 204, body: '' });
  });
  return sorties;
}
