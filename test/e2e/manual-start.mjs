/**
 * Manual start on YouTube, on the real built extension: in manual mode a fresh channel stays silent, the chat tab
 * answers the popup's `start.state`, `start.set` (the message behind the popup's Resume button) starts it,
 * and the next line is translated. Auto mode is the control. Everything is served locally.
 *
 *   node test/e2e/manual-start.mjs
 */
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { chromium } from './playwright.mjs';
import { youtubePage, messageRow, roomUrl, routeYouTube } from './youtube-dom.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EXT = process.env.KT_EXT ?? path.resolve(HERE, '../../dist');
if (!fs.existsSync(path.join(EXT, 'manifest.json'))) {
  console.error('dist/manifest.json missing. Run `npm run build` first.');
  process.exit(2);
}

const ROW = 'yt-live-chat-text-message-renderer';
const LIST = '#items';
const TR = '.kt-translation, .kt-translation-inline, .kt-translation-replace';
const rowHtml = (t) => messageRow(t);

const results = [];
const check = (name, ok) => {
  results.push(ok);
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}`);
};

/**
 * Whether `probe` says yes within `ms`, counted in pauses of 100 ms with a trip to the page after each. A clock runs
 * out while a busy machine keeps the browser frozen; here the freeze costs one pause.
 */
async function within(ms, probe) {
  for (let left = ms; left > 0; left -= 100) {
    if (await probe()) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  return probe();
}

async function run(mode) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'dct-manual-'));
  const ctx = await chromium.launchPersistentContext(profile, {
    headless: false,
    viewport: { width: 1200, height: 800 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--window-position=-2400,-2400', '--host-resolver-rules=MAP * ~NOTFOUND', '--no-first-run', '--no-default-browser-check'],
  });
  const out = {};
  try {
    await routeYouTube(ctx, { page: () => youtubePage(rowHtml('大家晚上好')) });
    await ctx.route('**://translate.googleapis.com/**', (r) => {
      const q = r.request();
      const post = q.method() === 'POST';
      const lines = post ? new URLSearchParams(q.postData() ?? '').getAll('q') : [new URL(q.url()).searchParams.get('q') ?? ''];
      const body = post ? lines.map((l) => ['ZZTRADUIT:' + l, 'zh-CN']) : [lines.map((l) => ['ZZTRADUIT:' + l, l, null, null, 10]), null, 'zh-CN'];
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    });
    const sw = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker', { timeout: 20000 }));
    const id = new URL(sw.url()).host;
    const opt = await ctx.newPage();
    await opt.goto(`chrome-extension://${id}/src/options/index.html`);
    await opt.evaluate((m) => chrome.runtime.sendMessage(m), { type: 'settings.set', payload: { targetLang: 'en', ignoreEnglish: true, showFloatingBar: true, startMode: mode } });
    const ask = (type) =>
      opt.evaluate(async (type) => {
        const [t] = await chrome.tabs.query({ url: 'https://www.youtube.com/*' });
        return chrome.tabs.sendMessage(t.id, { type });
      }, type);
    const shown = (p, text) =>
      p.evaluate(({ ROW, TR, text }) => [...document.querySelectorAll(ROW)].some((r) => r.textContent.includes(text) && r.querySelector(TR)?.textContent.includes('ZZTRADUIT')), { ROW, TR, text });
    const add = (p, t) => p.evaluate(({ LIST, html }) => document.querySelector(LIST).insertAdjacentHTML('beforeend', html), { LIST, html: rowHtml(t) });
    const page = await ctx.newPage();
    await page.goto(roomUrl(), { waitUntil: 'domcontentloaded' });
    await page.bringToFront();
    const label = () => page.evaluate(() => document.querySelector('#kt-floating-bar .kt-float-label')?.textContent ?? null);
    // Started: its bar is up and the tab answers the popup. A fixed pause of 3 s took that for granted.
    const started = async () => (await label()) !== null && typeof (await ask('start.state').catch(() => null))?.waiting === 'boolean';
    if (!(await within(20000, started))) throw new Error('the extension did not start in the chat tab');
    await add(page, '主播今天唱什么歌啊');
    out.before = await within(5000, () => shown(page, '主播今天唱什么歌啊'));
    out.labelBefore = await label();
    out.askBefore = (await ask('start.state'))?.waiting;
    out.set = (await ask('start.set'))?.waiting;
    out.askAfter = (await ask('start.state'))?.waiting;
    await within(500, async () => (await label()) === 'Translating');
    out.labelAfter = await label();
    await add(page, '这首歌真的很好听');
    out.after = await within(6000, () => shown(page, '这首歌真的很好听'));
  } finally {
    await ctx.close().catch(() => undefined);
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  }
  return out;
}

try {
  const man = await run('manual');
  const aut = await run('auto');
  check('manual: the tab says it is waiting', man.askBefore === true);
  check('manual: the bar says the translation is paused, then that it translates', man.labelBefore === 'Translation paused' && man.labelAfter === 'Translating');
  check('manual: a line before the start is not translated', man.before === false);
  check('manual: start.set answers that it no longer waits', man.set === false && man.askAfter === false);
  check('manual: the next line is translated after start.set', man.after === true);
  check('auto control: not waiting, first line translated at once', aut.askBefore === false && aut.before === true);
} catch (e) {
  check(`no exception: ${String(e.stack ?? e).slice(0, 300)}`, false);
}
console.log(`${results.filter(Boolean).length}/${results.length}`);
process.exit(results.every(Boolean) ? 0 : 1);
