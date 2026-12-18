/**
 * YouTube live chat rows for unit tests, cut from captures taken signed out on 2026-12-14,
 * badge images emptied and names replaced. The hashed classes (`NkS2Invn`, `v8LY0gZF`,
 * `cL385mHb`...) are kept as captured so a selector that leans on them would pass here and
 * break on the next YouTube build: the selectors must only read `webcast-chatroom*` and structure.
 */

const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

let nextIndex = 0;

const BADGES =
  '<span style="cursor: pointer; display: inline-block; height: 20px; vertical-align: middle;"><span class="eReAkD7x"><span class="uVbVarFF"><img alt="" src="data:," height="18"></span><span class="uVbVarFF"><img src="data:," height="18"></span></span></span>';

/** An emoji as YouTube draws it in a message body: a block holding the image, beside the text runs. */
export function emoji(alt = '[赞]'): string {
  return `<div class="webcast-chatroom___content-with-emoji-emoji "><img draggable="false" src="data:," alt="${esc(alt)}"></div>`;
}

/** A viewer's message: badges, then the name with its full-width colon, then the body. */
export function messageRow(text: string, user = '观众甲', extra = ''): string {
  const body = text ? `<span class="webcast-chatroom___content-with-emoji-text">${esc(text)}</span>` : '';
  return `<div data-index="${nextIndex++}"><div class="webcast-chatroom___item webcast-chatroom___item_new"><div class="Cl4EfhXg webcast-chatroom___item-wrapper"><div class="NkS2Invn">${BADGES}<span class="v8LY0gZF">${esc(user)}：</span><span class="cL385mHb">${body}${extra}</span></div></div></div></div>`;
}

/**
 * A message that names another viewer: YouTube wraps the body one level deeper, the mention
 * first (`.hts-live-text-user`), then the text run (live capture, 2026-12-14).
 */
export function mentionRow(text: string, mentioned: string, user = '观众甲'): string {
  return `<div data-index="${nextIndex++}"><div class="webcast-chatroom___item webcast-chatroom___item_new"><div class="Cl4EfhXg webcast-chatroom___item-wrapper"><div class="NkS2Invn">${BADGES}<span class="v8LY0gZF">${esc(user)}：</span><span class="cL385mHb"><span class="_whhxXln"><span class="hts-live-text-user">@${esc(mentioned)}</span><span class="webcast-chatroom___content-with-emoji-text"> ${esc(text)}</span></span></span></div></div></div></div>`;
}

/** The like and arrival notices, shown one at a time under the list. */
export function bottomRow(kind: 'like' | 'enter', user = '@*****'): string {
  const said = kind === 'like' ? '为主播点赞了' : '来了';
  return `<div class="webcast-chatroom___item webcast-chatroom___item_new webcast-chatroom___bottom_message fade fade-enter-done" data-id="7719193530019876402"><div class="NkS2Invn">${BADGES}<span class="v8LY0gZF">${esc(user)}：</span><span class="cL385mHb">${said}</span></div></div>`;
}

/** A system line of the room (rules, announcements), wrapped like a viewer's row. */
export function roomMessage(text: string): string {
  return `<div data-index="${nextIndex++}"><div class="webcast-chatroom___item webcast-chatroom___item_new"><div class="Cl4EfhXg webcast-chatroom___item-wrapper"><div class="webcast-chatroom__room-message">${esc(text)}</div></div></div></div>`;
}

/** The chat column around the rows, as an anonymous viewer gets it: no composer. */
export function youtubeChat(rows: string, opts: { composer?: boolean; bottom?: string } = {}): string {
  const composer = opts.composer
    ? '<div class="webcast-chatroom___input-container"><textarea class="webcast-chatroom___textarea"></textarea><button class="webcast-chatroom___send-btn">发送</button></div>'
    : '<div class="Iz6UoXRy">需先登录，才能开始聊天</div>';
  return `<div class="webcast-chatroom U2qEGdDQ"><div class="pZzS8QUV"><div class="Y3jYZAlL HAgZv_dK"><div class="S3vewJ9R Ij9il8sm webcast-chatroom___list"><div class="gOr3NRD4" style="height: 1168px; width: 100%; position: relative;"><div style="position: absolute; top: 0px; left: 0px; width: 100%; transform: translateY(330px);">${rows}</div></div><div class="webcast-chatroom___bottom-message">${opts.bottom ?? ''}</div></div></div></div>${composer}</div>`;
}
