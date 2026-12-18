/**
 * A Cantonese chat, on demand.
 *
 * Paste this into the console of a YouTube live chat (the pop-out, or the chat frame) with the extension
 * running. It appends synthetic message rows to the live chat list, shaped the
 * way YouTube shapes its own, so the extension's observer picks them up and runs
 * the whole real path on them: detection, source-language hint, provider chain,
 * injected translation, flag, cache.
 *
 * Why it exists: every other language in this product was measured on harvested
 * lines, on Kick before this port. Cantonese cannot be, because there are next to no Hong Kong
 * channels and waiting for one is not a plan. The
 * detection rule has a bench of its own in test/e2e/canto-bench.mjs;
 * what a bench cannot show is the extension actually reading a line off a page
 * and putting a translation under it. This does that.
 *
 * What it does NOT do: it does not send anything to YouTube. The rows exist in your
 * DOM and nowhere else, nobody in the channel sees them, and a refresh removes
 * every trace. It posts nothing, stores nothing, and transmits nothing.
 *
 *   1. open the pop-out chat of a YouTube live (www.youtube.com/live_chat?is_popout=1&v=...)
 *   2. paste this whole file, press enter
 *   3. watch the rows arrive and the translations appear under them
 *
 *   ktFakeChat.stop()          stop the stream
 *   ktFakeChat.burst()         send the whole corpus at once
 *   ktFakeChat.send('你好')     send one line of your own
 *   ktFakeChat.clear()         remove every row this script added
 *   ktFakeChat.start(1500)     restart at a different interval, in ms
 */
(() => {
  const MARK = 'data-kt-fake';

  // Vernacular Cantonese, the register a Hong Kong chat types. Deliberately
  // mixed: lines carrying an obvious marker, lines carrying only a two-character
  // one, lines code-mixed with English, and a few in standard traditional
  // Chinese so the difference in what the extension does with them is visible on
  // the same screen.
  const LINES = [
    ['yue', '佢哋去咗邊度呀'],
    ['yue', '你唔好玩啦'],
    ['yue', '呢個位好正'],
    ['yue', '有冇人喺度'],
    ['yue', '點解唔開槍'],
    ['yue', '我哋而家真係好攰'],
    ['yue', '邊個贏咗'],
    ['yue', '好嘢'],
    ['yue', '唔該晒老細'],
    ['yue', '睇到我眼瞓'],
    ['yue', '佢真係好搞笑㗎'],
    ['yue', '屋企人嗌我食飯'],
    ['yue', '咁都俾佢贏'],
    ['yue', '我諗住瞓覺先'],
    ['yue', '嗰個位我試過'],
    ['mix', 'push 啦唔好等'],
    ['mix', 'clutch 到癲咗'],
    ['mix', '呢個 skin 幾靚喎'],
    ['mix', 'lag 到我唔想玩'],
    // Cantonese the rule does not catch, and they are here on purpose. Every one
    // of these is written with characters standard Chinese also uses, so nothing
    // in the text distinguishes it, and the extension will send it off with no
    // source language rather than guess. Watching them scroll past untranslated
    // next to the ones that work is the honest picture of what this feature
    // does; a corpus of only the wins would show a better product than exists.
    ['miss', '個 mic 好細聲呀'],
    ['miss', '收皮啦你'],
    ['miss', '幾時再開台'],
    // Controls. These are standard written Chinese, not Cantonese, and the
    // extension should treat them exactly as it did before this feature existed.
    ['zh-tw', '這個位置真的很好'],
    ['zh-tw', '他們去哪裡了'],
    ['zh-tw', '主播今天狀態不錯'],
    ['zh-tw', '反而家裡更安靜'],
    ['zh-tw', '小羊咩咩叫'],
  ];

  // Synthetic handles. No real account, no real channel, nothing that could be
  // mistaken for somebody's name.
  const HANDLES = ['hk_test_01', 'hk_test_02', 'hk_test_03', 'canto_probe', 'yue_fixture'];
  const COLOURS = ['#53fc18', '#ff9d00', '#00d4ff', '#ff5ec7', '#ffd400'];

  // The list the extension binds to (src/content/platform/youtube.ts).
  const SELECTORS = ['yt-live-chat-item-list-renderer #item-scroller'];
  const ROW = 'yt-live-chat-text-message-renderer, yt-live-chat-paid-message-renderer';

  /** The same list the extension binds to: the first candidate holding a row. */
  function findContainer() {
    for (const sel of SELECTORS) {
      for (const el of document.querySelectorAll(sel)) {
        if (el.querySelector(ROW)) return el;
      }
    }
    return null;
  }

  let sent = 0;

  const esc = (t) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

  /**
   * A row shaped the way YouTube draws a viewer's message (recon 2026-12-18): the tag the
   * extension matches, `#content` holding timestamp, `#author-name` and `#message`. Getting it
   * wrong produces a row that looks right and is silently skipped, which is the failure mode this
   * comment exists to prevent. On a real chat YouTube's own element may redraw a row it did not
   * fill: that page was not tried, the offline fake chat was.
   */
  function buildRow(text) {
    const handle = HANDLES[sent % HANDLES.length];
    const colour = COLOURS[sent % COLOURS.length];
    sent += 1;
    const holder = document.createElement('div');
    holder.innerHTML = `<yt-live-chat-text-message-renderer id="kt-fake-${sent}" author-type=""><div id="content"><span id="timestamp"></span><yt-live-chat-author-chip><span id="author-name" dir="auto">@${handle}</span></yt-live-chat-author-chip><span id="message-container"><span id="message" dir="auto">${esc(text)}</span></span></div></yt-live-chat-text-message-renderer>`;
    const row = holder.firstElementChild;
    row.setAttribute(MARK, '1');
    row.querySelector('#author-name').style.color = colour;
    row.style.padding = '4px 24px';
    row.style.display = 'block';
    // A left edge so a fake line is never mistaken for a real one on a busy chat.
    row.style.borderLeft = '3px solid #8b5cf6';
    return row;
  }

  function send(text) {
    const container = findContainer();
    if (!container) {
      console.warn('[ktFakeChat] no chat container yet: is a live chat open with messages in it?');
      return false;
    }
    const row = buildRow(text);
    // Beside the rows YouTube placed, at the end of `#items`.
    (container.querySelector('#items') ?? container).append(row);
    row.scrollIntoView({ block: 'nearest' });
    return true;
  }

  let timer;
  let cursor = 0;

  function start(intervalMs = 2500) {
    stop();
    timer = setInterval(() => {
      const entry = LINES[cursor % LINES.length];
      cursor += 1;
      send(entry[1]);
    }, intervalMs);
    console.log(`[ktFakeChat] streaming ${LINES.length} lines every ${intervalMs}ms. ktFakeChat.stop() to end.`);
  }

  function stop() {
    if (timer) clearInterval(timer);
    timer = undefined;
  }

  function burst() {
    let ok = 0;
    for (const [, text] of LINES) if (send(text)) ok += 1;
    console.log(`[ktFakeChat] sent ${ok} / ${LINES.length}`);
  }

  function clear() {
    const rows = document.querySelectorAll(`[${MARK}]`);
    for (const r of rows) r.remove();
    console.log(`[ktFakeChat] removed ${rows.length} row(s)`);
  }

  window.ktFakeChat = { start, stop, burst, send, clear, corpus: LINES };

  if (!findContainer()) {
    console.warn('[ktFakeChat] chat container not found. Open a live page, wait for chat, then ktFakeChat.start()');
  } else {
    start();
  }

  console.log(
    '[ktFakeChat] ready. Nothing is sent to YouTube: these rows live in your DOM only and vanish on refresh.',
  );
})();
