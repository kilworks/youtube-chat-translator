/**
 * YouTube chat rows for the offline gates. Copied from src/content/youtubeFixtures.ts (cut from the
 * recon of 2026-12-14) so the harnesses can use them without importing TS.
 * src/content/youtubeFixtures.parity.test.ts fails when the row shapes drift apart.
 */

const esc = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

let nextIndex = 0;

const BADGES =
  '<span style="cursor: pointer; display: inline-block; height: 20px; vertical-align: middle;"><span class="eReAkD7x"><span class="uVbVarFF"><img alt="" src="data:," height="18"></span><span class="uVbVarFF"><img src="data:," height="18"></span></span></span>';

/** A viewer's message: badges, the name with its full-width colon, then the body. */
export function messageRow(text, user = '观众甲', extra = '') {
  const body = text ? `<span class="webcast-chatroom___content-with-emoji-text">${esc(text)}</span>` : '';
  return `<div data-index="${nextIndex++}"><div class="webcast-chatroom___item webcast-chatroom___item_new"><div class="Cl4EfhXg webcast-chatroom___item-wrapper"><div class="NkS2Invn">${BADGES}<span class="v8LY0gZF">${esc(user)}：</span><span class="cL385mHb">${body}${extra}</span></div></div></div></div>`;
}

/** An emoji as YouTube draws it, beside the text runs. */
export function emoji(alt = '[赞]') {
  return `<div class="webcast-chatroom___content-with-emoji-emoji "><img draggable="false" src="data:," alt="${esc(alt)}"></div>`;
}

/** The like and arrival notices, shown one at a time under the list. */
export function bottomRow(kind, user = '@*****') {
  const said = kind === 'like' ? '为主播点赞了' : '来了';
  return `<div class="webcast-chatroom___item webcast-chatroom___item_new webcast-chatroom___bottom_message fade fade-enter-done" data-id="7719193530019876402"><div class="NkS2Invn">${BADGES}<span class="v8LY0gZF">${esc(user)}：</span><span class="cL385mHb">${said}</span></div></div>`;
}

/** A system line of the room (rules, announcements), wrapped like a viewer's row. */
export function roomMessage(text) {
  return `<div data-index="${nextIndex++}"><div class="webcast-chatroom___item webcast-chatroom___item_new"><div class="Cl4EfhXg webcast-chatroom___item-wrapper"><div class="webcast-chatroom__room-message">${esc(text)}</div></div></div></div>`;
}

/**
 * The chat column. Without a composer it is what a signed-out viewer gets. `data-kt-rows` is the
 * harness's own mark on the element that holds the rows; the product ignores it.
 */
export function youtubeChat(rows, { composer = false } = {}) {
  const foot = composer
    ? '<div class="webcast-chatroom___input-container"><textarea class="webcast-chatroom___textarea"></textarea><button class="webcast-chatroom___send-btn">发送</button></div>'
    : '<div class="Iz6UoXRy">需先登录，才能开始聊天</div>';
  return `<div class="webcast-chatroom U2qEGdDQ"><div class="pZzS8QUV"><div class="Y3jYZAlL HAgZv_dK"><div class="S3vewJ9R Ij9il8sm webcast-chatroom___list"><div class="gOr3NRD4"><div data-kt-rows>${rows}</div></div><div class="webcast-chatroom___bottom-message"></div></div></div></div>${foot}</div>`;
}

// ---------------------------------------------------------------------------------------
// Page and network scaffolding shared by the offline gates. Nothing here touches the network:
// the page is served from a route on a www.youtube.com address.
// ---------------------------------------------------------------------------------------

/** Made-up room numbers. Never a real room. */
export const ROOM_ONE = '100000000001';
export const ROOM_TWO = '100000000002';

export const roomUrl = (room = ROOM_ONE) => `https://www.youtube.com/${room}`;

/** A whole YouTube live page around a chat built from the fixtures above: dark, the chat on the right. */
export function youtubePage(rows = '', { composer = false, style = '', head = '', after = '' } = {}) {
  return `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>kt fixture</title>
<style>*{box-sizing:border-box}html,body{margin:0;background:#161823;color:#fff;font:14px/22px system-ui}
/* The chat docked to the right edge, its foot at the bottom, as on a live page. */
.webcast-chatroom{position:fixed;top:0;right:0;bottom:0;width:340px;display:flex;flex-direction:column;word-break:break-all}
.pZzS8QUV{flex:1;min-height:0}.Y3jYZAlL,.webcast-chatroom___list{height:100%}.webcast-chatroom___list{overflow:auto;position:relative}
.webcast-chatroom___item{padding:2px 12px}.v8LY0gZF{color:#8ce7ff}
.webcast-chatroom___content-with-emoji-emoji{display:inline-block}
.Iz6UoXRy,.webcast-chatroom___input-container{padding:8px;min-height:48px}
.webcast-chatroom___textarea{width:100%;min-height:40px;background:#252632;color:#fff;border:1px solid #444}${style}</style>${head}</head>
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
