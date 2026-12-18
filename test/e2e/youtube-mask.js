() => {
  // Names are masked before a capture goes anywhere. Leaves only: a name is a span with no child.
  const SAID = '(?:来了|为主播点赞了|关注了|推荐.*|点赞.*|送出.*)';
  const ONLY_SAID = new RegExp('^[：:]?\\s*' + SAID + '$');
  const NAME_SAID = new RegExp('^(.+?)\\s*[：:]\\s*(' + SAID + ')$|^(.+?)\\s+(' + SAID + ')$');
  const NOTICE = '.webcast-chatroom___bottom-message, .webcast-chatroom___bottom_message';
  for (const s of document.querySelectorAll('.webcast-chatroom span, .webcast-chatroom a')) {
    if (s.closest('[class*="kt-"]') || s.children.length) continue;
    const t = s.textContent.trim();
    if (!t) continue;
    const notice = !!s.closest(NOTICE);
    const m = (notice || /[：:]/.test(t)) && t.match(NAME_SAID);
    if (m) s.textContent = '*** ' + (m[2] || m[4]);
    else if (notice) { if (!ONLY_SAID.test(t)) s.textContent = '***'; }
    else if (/[：:]$/.test(t)) s.textContent = '***：';
    else if (/^@/.test(t)) s.textContent = '@***';
  }
}
