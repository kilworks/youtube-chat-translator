"""A real YouTube live, signed out, with the built extension: are viewers' messages translated in
each reading language, and YouTube's own notices left alone?

    py -X utf8 test/e2e/youtube_live.py [--langs fr,en,ja,ar] [--minutes 5] [--room URL]
                                       [--dist dist] [--out .agent/RECON/live]

The reading language is changed the way a viewer does it, from the flag in the bar. Per language:
the messages that arrived, how many were translated, the notices that arrived, how many of those
were (must be 0), and a capture of the chat with the viewers' names masked. `--out` also gets
`dom.html` and `measure.json`, which scripts/dom-drift.ts reads. The room announcement seen at entry counts as a
notice. Exit 1 when a language got no translation, when a notice was translated, or when no notice came by at all
(nothing was proven).

Python because CloakBrowser, which YouTube does not turn away, is a Python package here. Not a
gate: it needs the network and a busy room.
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

TEXT = ".webcast-chatroom___content-with-emoji-text"
TRANSLATION = ".kt-translation, .kt-translation-inline"

# The extension's own rule, read from its source so this tool cannot count by another one.
NOTICE = re.search(r"NOTICE_TEXT = (/.+/);", (Path(__file__).parents[2] / "src/content/platform/youtube.ts").read_text(encoding="utf-8")).group(1)

# One entry per row node, kept up to date while the row is on screen: a busy room replaces about twenty in 30 s.
WATCH = """([TEXT, TR]) => {
  if (window.__kt) return; const seen = new Map(); window.__kt = {log: []};
  const add = (el) => { const texts = [...el.querySelectorAll(TEXT)].map((t) => t.textContent.trim());
    const system = !!el.querySelector('.webcast-chatroom___bottom-message, .webcast-chatroom__room-message, .webcast-chatroom___bottom_message') || texts.some((t) => NOTICE_TEXT.test(t));
    if (!system && !texts.join('')) return; const e = {system, translated: false}; seen.set(el, e); window.__kt.log.push(e); };
  document.querySelectorAll('.webcast-chatroom [data-index]').forEach(add);
  new MutationObserver((ms) => {
    for (const m of ms) for (const n of m.addedNodes) { if (n.nodeType !== 1) continue; if (n.matches('[data-index]')) add(n); else n.querySelectorAll('[data-index]').forEach(add); }
    for (const [el, e] of seen) { if (!el.isConnected) seen.delete(el); else if (el.querySelector(TR)) e.translated = true; }
  }).observe(document.body, {childList: true, subtree: true});
}""".replace("NOTICE_TEXT", NOTICE)

# Viewers' messages only: a room full of follow notices looked busy and had nobody talking.
COUNT_ROWS = """(TEXT) => { window.__n = 0; new MutationObserver((ms) => { for (const m of ms) for (const x of m.addedNodes)
  if (x.nodeType === 1 && x.matches('[data-index]') && x.querySelector(TEXT) && ![...x.querySelectorAll(TEXT)].some((t) => NOTICE_TEXT.test(t.textContent.trim()))) window.__n++; }).observe(document.body, {childList: true, subtree: true}); }""".replace("NOTICE_TEXT", NOTICE)

# The masking is a file of its own so src/content/youtubeLiveMask.test.ts can run it offline on an invented chat.
MASK = (Path(__file__).parent / "youtube-mask.js").read_text(encoding="utf-8")

SNAPSHOT = """() => { const c = document.querySelector('.webcast-chatroom').cloneNode(true);
  c.querySelectorAll('[class^="kt-"], [class*=" kt-"], [id^="kt-"]').forEach((e) => e.remove());
  for (const e of [c, ...c.querySelectorAll('*')]) for (const a of [...e.attributes]) if (a.name.startsWith('data-kt')) e.removeAttribute(a.name);
  return c.outerHTML; }"""


def launch(dist):
    for left in range(5, -1, -1):
        try:
            return launch_persistent_context(tempfile.mkdtemp(prefix="dct-live-"), headless=True, extension_paths=[dist],
                                             ignore_default_args=["--disable-extensions"])
        except Exception as e:
            if "session limit" not in str(e) or not left:
                raise
            print("browser seat taken, retry in 60 s", file=sys.stderr, flush=True)
            time.sleep(60)


def busiest(page):
    """The room of the home page where the most messages came by in ten seconds."""
    page.goto("https://www.youtube.com/", wait_until="domcontentloaded", timeout=60000)
    page.wait_for_timeout(8000)
    rooms = page.evaluate(r"""() => [...new Set([...document.querySelectorAll('a[href]')].map((a) => a.href.split('?')[0])
      .filter((h) => /^https:\/\/live\.youtube\.com\/\d{6,}$/.test(h)))].slice(0, 10)""")
    best = (0, None)
    for room in rooms:
        try:
            page.goto(room, wait_until="domcontentloaded", timeout=60000)
            page.wait_for_timeout(8000)
            page.evaluate(COUNT_ROWS, TEXT)
            page.wait_for_timeout(10000)
            n = page.evaluate("() => window.__n") or 0
            if n > best[0]:
                best = (n, room)
        except Exception as e:
            print("skipped a room:", str(e)[:80], file=sys.stderr)
        if best[0] >= 15:
            break
    if not best[1]:
        sys.exit("no room with a chat on the home page")
    return best[1]


def pick_language(page, code):
    page.locator(".kt-float-lang").first.click()
    page.locator(f'#kt-float-lang-menu [data-code="{code}"]').first.click()
    page.wait_for_function("(c) => document.querySelector('#kt-floating-bar')?.dataset.lang === c", arg=code, timeout=10000)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--langs", default="fr,en,ja,ar")
    p.add_argument("--minutes", type=float, default=5)
    p.add_argument("--room")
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
        room = a.room or busiest(page)
        page.goto(room, wait_until="domcontentloaded", timeout=60000)
        page.locator("#kt-floating-bar").wait_for(timeout=60000)
        page.evaluate(WATCH, [TEXT, TRANSLATION])
        # The room's announcement is on screen once, at entry: read it before the log is reset per language.
        page.wait_for_timeout(5000)
        before = page.evaluate("() => window.__kt.log.filter((e) => e.system)")
        if any(e["translated"] for e in before):
            failures.append("room announcement translated before any language was picked")
        for code in langs:
            pick_language(page, code)
            page.evaluate("() => { window.__kt.log.length = 0; }")
            share, start, shot = a.minutes * 60 / len(langs), time.time(), False
            # A quiet spell proves nothing: a language nobody wrote under yet gets up to three shares.
            while time.time() < start + share or (
                time.time() < start + 3 * share and not page.evaluate("() => window.__kt.log.some((e) => !e.system && e.translated)")
            ):
                page.wait_for_timeout(1000)
                if not shot and page.locator(f".webcast-chatroom :is({TRANSLATION})").count() >= 3:
                    page.evaluate(MASK)
                    page.locator(".webcast-chatroom").first.screenshot(path=str(out / f"live-{code}.png"))
                    shot = True
            log = page.evaluate("() => window.__kt.log")
            r = {"lang": code, "rows": sum(not e["system"] for e in log), "translated": sum(e["translated"] and not e["system"] for e in log),
                 "system": sum(e["system"] for e in log), "systemTranslated": sum(e["translated"] and e["system"] for e in log), "capture": shot}
            results.append(r)
            print(json.dumps(r), flush=True)
            if not r["translated"]:
                failures.append(f"{code}: nothing translated")
            if r["systemTranslated"]:
                failures.append(f"{code}: {r['systemTranslated']} notices translated")
        if not before and not sum(r["system"] for r in results):
            failures.append("no notice came by: their skipping is not proven")
        (out / "dom.html").write_text(page.evaluate(SNAPSHOT), encoding="utf-8", newline="\n")
        (out / "measure.json").write_text(json.dumps({"date": datetime.datetime.now(datetime.timezone.utc).date().isoformat(), "roomNotices": len(before), "results": results}, indent=1) + "\n",
                                          encoding="utf-8", newline="\n")
    finally:
        browser.close()
    for f in failures:
        print("x", f)
    print(f"{len(langs) - len({f.split(':')[0] for f in failures} & set(langs))}/{len(langs)} languages translated a live chat" + ("" if not failures else ", see above"))
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
