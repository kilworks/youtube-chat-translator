"""A real YouTube live, signed out, with the built extension: are viewers' messages translated in
each reading language, and YouTube's own notices left alone?

    py -X utf8 test/e2e/youtube_live.py [--langs fr,en,ja,ar] [--minutes 5] [--video ID]
                                       [--page watch|popout] [--dist dist] [--out .agent/RECON/live]

`--page watch` (the default) reads the chat where most viewers have it, in the iframe of the watch
page; `popout` opens the chat in its own window. The reading language is changed the way a viewer
does it, from the flag in the bar. Per language: the messages that arrived, how many were
translated, the notices that arrived, how many of those were (must be 0), and a capture of the chat
with the viewers' names masked. `--out` also gets `dom.html` and `measure.json`, which
scripts/dom-drift.ts reads. The welcome notice on screen at entry counts as a notice. Exit 1 when a
language got no translation, when a notice was translated, or when no notice came by at all
(nothing was proven).

Python because CloakBrowser, which YouTube does not turn away, is a Python package here. Not a
gate: it needs the network and a busy live.
"""
import argparse
import datetime
import json
import re
import sys
import tempfile
import time
from pathlib import Path

from cloakbrowser import launch_persistent_context

TEXT = "#message"
TRANSLATION = ".kt-translation, .kt-translation-inline"
ROW = "yt-live-chat-text-message-renderer, yt-live-chat-paid-message-renderer"
SYSTEM = "yt-live-chat-viewer-engagement-message-renderer, yt-live-chat-membership-item-renderer"

# The extension's own rule, read from its source so this tool cannot count by another one.
NOTICE = re.search(r"NOTICE_TEXT = (/.+/);", (Path(__file__).parents[2] / "src/content/platform/youtube.ts").read_text(encoding="utf-8")).group(1)

# One entry per row node, kept up to date while the row is on screen: YouTube drops the oldest rows.
WATCH = """([TEXT, TR, ROW, SYSTEM]) => {
  if (window.__kt) return; const seen = new Map(); window.__kt = {log: []}; const ANY = ROW + ', ' + SYSTEM;
  const add = (el) => { const text = el.querySelector(TEXT)?.textContent.trim() ?? '';
    const system = el.matches(SYSTEM) || NOTICE_TEXT.test(text);
    if (!system && !text) return; const e = {system, paid: el.matches('yt-live-chat-paid-message-renderer'), translated: !!el.querySelector(TR)}; seen.set(el, e); window.__kt.log.push(e); };
  document.querySelectorAll(ANY).forEach(add);
  new MutationObserver((ms) => {
    for (const m of ms) for (const n of m.addedNodes) { if (n.nodeType !== 1) continue; if (n.matches(ANY)) add(n); else n.querySelectorAll(ANY).forEach(add); }
    for (const [el, e] of seen) { if (!el.isConnected) seen.delete(el); else if (el.querySelector(TR)) e.translated = true; }
  }).observe(document.body, {childList: true, subtree: true});
}""".replace("NOTICE_TEXT", NOTICE)

# Viewers' messages only.
COUNT_ROWS = """(ROW) => { window.__n = 0; new MutationObserver((ms) => { for (const m of ms) for (const x of m.addedNodes)
  if (x.nodeType === 1 && x.matches(ROW)) window.__n++; }).observe(document.body, {childList: true, subtree: true}); }"""

# The masking is a file of its own so src/content/youtubeLiveMask.test.ts can run it offline on an invented chat.
MASK = (Path(__file__).parent / "youtube-mask.js").read_text(encoding="utf-8")

# Run after MASK only: the page's own rows, without anything of ours.
SNAPSHOT = """() => { const c = document.querySelector('yt-live-chat-app').cloneNode(true);
  c.querySelectorAll('[class^="kt-"], [class*=" kt-"], [id^="kt-"], script, style, iron-iconset-svg, yt-live-chat-ticker-renderer').forEach((e) => e.remove());
  for (const e of [c, ...c.querySelectorAll('*')]) for (const a of [...e.attributes]) if (a.name.startsWith('data-kt') || ['src', 'href', 'srcset'].includes(a.name)) e.removeAttribute(a.name);
  return c.outerHTML; }"""


def launch(dist):
    for left in range(5, -1, -1):
        try:
            return launch_persistent_context(tempfile.mkdtemp(prefix="yct-live-"), headless=True, extension_paths=[dist],
                                             ignore_default_args=["--disable-extensions"])
        except Exception as e:
            if "session limit" not in str(e) or not left:
                raise
            print("browser seat taken, retry in 60 s", file=sys.stderr, flush=True)
            time.sleep(60)


def consent(page):
    """The cookie page of an EU address: refuse, like any other visitor may."""
    for label in ("Reject all", "Tout refuser"):
        # By its text: in the watch page's dialog the accessible name is a longer sentence.
        button = page.locator(f'button:visible:has-text("{label}")')
        if button.count():
            button.first.click()
            page.wait_for_timeout(3000)
            return


def busiest(page):
    """The live, out of a few searches, where the most messages came by in ten seconds."""
    videos = []
    for query in ("live+stream+chat", "news+live", "live+gaming"):
        page.goto(f"https://www.youtube.com/results?search_query={query}&sp=EgJAAQ%253D%253D", wait_until="domcontentloaded", timeout=60000)
        page.wait_for_timeout(4000)
        consent(page)
        page.wait_for_timeout(2000)
        videos += page.evaluate(r"""() => [...new Set([...document.querySelectorAll('a[href*="watch?v="]')].map((a) => (a.href.match(/v=([\w-]{11})/) ?? [])[1]).filter(Boolean))].slice(0, 6)""")
    best = (0, None)
    for video in dict.fromkeys(videos):
        try:
            page.goto(f"https://www.youtube.com/live_chat?is_popout=1&v={video}", wait_until="domcontentloaded", timeout=60000)
            page.wait_for_timeout(5000)
            page.evaluate(COUNT_ROWS, ROW)
            page.wait_for_timeout(10000)
            n = page.evaluate("() => window.__n") or 0
            if n > best[0]:
                best = (n, video)
        except Exception as e:
            print("skipped a live:", str(e)[:80], file=sys.stderr)
        if best[0] >= 15:
            break
    if not best[1]:
        sys.exit("no live with a chat in the searches")
    return best[1]


def open_chat(page, video, kind):
    """The document the chat is in: the pop-out itself, or the iframe of the watch page."""
    if kind == "popout":
        url = f"https://www.youtube.com/live_chat?is_popout=1&v={video}"
        page.goto(url, wait_until="domcontentloaded", timeout=60000)
        page.wait_for_timeout(3000)
        if "/live_chat" not in page.url:  # sent to the cookie page first
            consent(page)
            page.goto(url, wait_until="domcontentloaded", timeout=60000)
        return page.main_frame
    page.goto(f"https://www.youtube.com/watch?v={video}", wait_until="domcontentloaded", timeout=60000)
    # The watch page asks again, in a dialog over the chat, a few seconds after the load.
    for second in range(60):
        consent(page)
        frame = next((f for f in page.frames if "/live_chat" in f.url), None)
        if frame and second >= 10 and not page.locator("tp-yt-iron-overlay-backdrop.opened").count():
            return frame
        page.wait_for_timeout(1000)
    sys.exit("the watch page has no chat iframe, or a dialog still covers it")


def pick_language(chat, code):
    chat.locator(".kt-float-lang").first.click()
    chat.locator(f'#kt-float-lang-menu [data-code="{code}"]').first.click()
    chat.wait_for_function("(c) => document.querySelector('#kt-floating-bar')?.dataset.lang === c", arg=code, timeout=10000)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--langs", default="fr,en,ja,ar")
    p.add_argument("--minutes", type=float, default=5)
    p.add_argument("--video")
    p.add_argument("--page", choices=("watch", "popout"), default="watch")
    p.add_argument("--dist", default="dist")
    p.add_argument("--out", default=".agent/RECON/live")
    a = p.parse_args()
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    langs = a.langs.split(",")
    results, failures = [], []
    browser = launch(str(Path(a.dist).resolve()))
    try:
        page = browser.new_page()
        video = a.video or busiest(page)
        chat = open_chat(page, video, a.page)
        chat.locator("#kt-floating-bar").wait_for(timeout=60000)
        chat.evaluate(WATCH, [TEXT, TRANSLATION, ROW, SYSTEM])
        # YouTube's welcome is on screen once, at entry: read it before the log is reset per language.
        page.wait_for_timeout(5000)
        before = chat.evaluate("() => window.__kt.log.filter((e) => e.system)")
        if any(e["translated"] for e in before):
            failures.append("welcome notice translated before any language was picked")
        for code in langs:
            pick_language(chat, code)
            chat.evaluate("() => { window.__kt.log.length = 0; }")
            share, start, shot = a.minutes * 60 / len(langs), time.time(), False
            # A quiet spell proves nothing: a language nobody wrote under yet gets up to three shares.
            while time.time() < start + share or (
                time.time() < start + 3 * share and not chat.evaluate("() => window.__kt.log.some((e) => !e.system && e.translated)")
            ):
                page.wait_for_timeout(1000)
                if not shot and chat.locator(f":is({TRANSLATION})").count() >= 3:
                    chat.evaluate(MASK)
                    chat.locator("yt-live-chat-app").first.screenshot(path=str(out / f"live-{code}.png"))
                    shot = True
            log = chat.evaluate("() => window.__kt.log")
            r = {"lang": code, "rows": sum(not e["system"] for e in log), "translated": sum(e["translated"] and not e["system"] for e in log),
                 "system": sum(e["system"] for e in log), "systemTranslated": sum(e["translated"] and e["system"] for e in log),
                 "paid": sum(e["paid"] and not e["system"] for e in log), "paidTranslated": sum(e["paid"] and e["translated"] for e in log), "capture": shot}
            results.append(r)
            print(json.dumps(r), flush=True)
            if not r["translated"]:
                failures.append(f"{code}: nothing translated")
            if r["systemTranslated"]:
                failures.append(f"{code}: {r['systemTranslated']} notices translated")
        if not before and not sum(r["system"] for r in results):
            failures.append("no notice came by: their skipping is not proven")
        scheme = chat.evaluate("() => ({dark: document.documentElement.hasAttribute('dark'), ours: document.documentElement.getAttribute('data-kt-scheme')})")
        chat.evaluate(MASK)
        (out / "dom.html").write_text(chat.evaluate(SNAPSHOT), encoding="utf-8", newline="\n")
        (out / "measure.json").write_text(json.dumps({"date": datetime.datetime.now(datetime.timezone.utc).date().isoformat(), "page": a.page, "scheme": scheme, "entryNotices": len(before), "results": results}, indent=1) + "\n",
                                          encoding="utf-8", newline="\n")
    finally:
        browser.close()
    for f in failures:
        print("x", f)
    print(f"{len(langs) - len({f.split(':')[0] for f in failures} & set(langs))}/{len(langs)} languages translated a live chat" + ("" if not failures else ", see above"))
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
