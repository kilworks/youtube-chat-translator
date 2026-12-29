/**
 * "Translate slang", on the real built extension: the switch of the real popup and of the real options page, moved with
 * the keyboard, changes what leaves for the engine without a reload, for the line on screen and for the next ones.
 * The engine is a local echo, so the translation shown is the text that was sent.
 *
 *   node test/e2e/slang-switch.mjs [--shots <dir>]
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
const at = process.argv.indexOf('--shots');
const SHOTS = at > 0 ? process.argv[at + 1] : undefined;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

const ROW = 'yt-live-chat-text-message-renderer';
const LIST = '#items';
const TR = '.kt-translation, .kt-translation-inline, .kt-translation-replace';
/** As typed, and as the engine must get them while the switch is on. The last two hold no slang. */
const LINES = [
  ['tysm for the sub', 'thank you so much for the subscription'],
  ['idgaf what he says', "I don't give a fuck what he says"],
  ['stop yapping bro', 'stop talking nonstop bro'],
  ['I bet 5 bucks on this game', 'I bet 5 bucks on this game'],
  ['this music is really good tonight', 'this music is really good tonight'],
];

const results = [];
const check = (name, ok, seen) => {
  results.push(ok);
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${ok ? '' : ` : ${JSON.stringify(seen)}`}`);
};

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'kt-slang-'));
const ctx = await chromium.launchPersistentContext(profile, {
  headless: false,
  viewport: { width: 1200, height: 900 },
  args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--window-position=-2400,-2400', '--host-resolver-rules=MAP * ~NOTFOUND', '--no-first-run', '--no-default-browser-check'],
});
try {
  await routeYouTube(ctx, { page: () => youtubePage(messageRow('hello everyone in the chat')) });
  await ctx.route('**://translate.googleapis.com/**', (r) => {
    const q = r.request();
    const post = q.method() === 'POST';
    const lines = post ? new URLSearchParams(q.postData() ?? '').getAll('q') : [new URL(q.url()).searchParams.get('q') ?? ''];
    const body = post ? lines.map((l) => ['ECHO:' + l, 'en']) : [lines.map((l) => ['ECHO:' + l, l, null, null, 10]), null, 'en'];
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });
  const sw = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker', { timeout: 20000 }));
  const own = `chrome-extension://${new URL(sw.url()).host}/src`;
  const opt = await ctx.newPage();
  await opt.goto(`${own}/options/index.html`);
  await opt.evaluate((m) => chrome.runtime.sendMessage(m), { type: 'settings.set', payload: { targetLang: 'fr', uiLang: 'en' } });
  await opt.reload();
  await opt.locator('#tab-filters').click();
  const inOptions = opt.getByRole('switch', { name: /^Translate slang/ });
  check('on for a new install', await inOptions.isChecked());
  check('the options say what it does, with an example, to a screen reader too', await inOptions.evaluate((el) => document.getElementById(el.getAttribute('aria-describedby'))?.textContent.includes('tysm for the sub') === true));

  const chat = await ctx.newPage();
  await chat.goto(roomUrl(), { waitUntil: 'domcontentloaded' });
  await chat.waitForFunction(({ ROW, TR }) => document.querySelector(ROW)?.querySelector(TR), { ROW, TR }, { timeout: 20000 });
  const add = (t) => chat.evaluate(({ LIST, html }) => document.querySelector(LIST).insertAdjacentHTML('beforeend', html), { LIST, html: messageRow(t) });
  /** The translation under the last line that says `typed`, once it is `want`. */
  const reads = async (typed, want) => {
    const last = ({ ROW, TR, typed }) => [...document.querySelectorAll(ROW)].filter((r) => r.textContent.includes(typed)).at(-1)?.querySelector(TR)?.textContent ?? null;
    await chat.waitForFunction(`(${last})(${JSON.stringify({ ROW, TR, typed })})?.includes(${JSON.stringify('ECHO:' + want)})`, undefined, { timeout: 12000 }).catch(() => undefined);
    const seen = await chat.evaluate(last, { ROW, TR, typed });
    return { ok: seen?.includes('ECHO:' + want) === true, seen };
  };
  const all = async (state, want) => {
    for (const [typed, plain] of LINES) {
      const { ok, seen } = await reads(typed, want === 'plain' ? plain : typed);
      check(`${state}: "${typed}"`, ok, seen);
    }
  };
  const shoot = async (page, name) => SHOTS && page.screenshot({ path: path.join(SHOTS, `${name}.png`) });

  for (const [typed] of LINES) await add(typed);
  await all('on', 'plain');
  await shoot(chat, 'chat-on');

  const popup = await ctx.newPage();
  await popup.setViewportSize({ width: 340, height: 600 });
  await popup.goto(`${own}/popup/index.html`);
  const inPopup = popup.getByRole('switch', { name: 'Translate slang', exact: true });
  await inPopup.waitFor({ state: 'attached', timeout: 10000 });
  await shoot(popup, 'popup-on');
  await inPopup.focus();
  await popup.keyboard.press('Space');
  await popup.waitForTimeout(400);
  check('the popup switch goes off with the keyboard', !(await inPopup.isChecked()));
  await shoot(popup, 'popup-off');
  await chat.bringToFront();
  await all('off, the same lines, no reload', 'typed');
  await shoot(chat, 'chat-off');

  await opt.bringToFront();
  await opt.waitForFunction(() => [...document.querySelectorAll('[role=switch]')].length > 0);
  await opt.reload();
  await opt.locator('#tab-filters').click();
  check('the options page shows it off', !(await inOptions.isChecked()));
  await shoot(opt, 'options-off');
  await inOptions.focus();
  await opt.keyboard.press('Space');
  await opt.waitForTimeout(400);
  check('the options switch goes back on', await inOptions.isChecked());
  await shoot(opt, 'options-on');
  await chat.bringToFront();
  await all('on again', 'plain');
} catch (e) {
  check(`no exception: ${String(e.stack ?? e).slice(0, 400)}`, false);
} finally {
  await ctx.close().catch(() => undefined);
  fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
}
console.log(`${results.filter(Boolean).length}/${results.length}`);
process.exit(results.length > 0 && results.every(Boolean) ? 0 : 1);
