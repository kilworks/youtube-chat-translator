/**
 * The options page at 320 px, which is 400% zoom on a 1280 px window (WCAG 1.4.10), and at 640 px, 200%.
 *
 * Nothing measured it, and three things broke there: an engine's name squeezed
 * to one letter by its three buttons, every language chip cut to a letter or
 * two, and the seven days of the cache chart pushing the page sideways. In
 * Korean 95 words were cut in the middle, and the language button wrote its
 * name one character per line there and in Japanese.
 *
 * After `npm run build`:  node test/e2e/options-reflow.mjs
 * Exit 1 when a tab scrolls sideways or a name is cut, 2 when a tab drew nothing to measure.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from './playwright.mjs';
import { build } from 'esbuild';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DIST = path.join(ROOT, 'dist');
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };

const srv = http.createServer((q, r) => {
  if (q.url === '/favicon.ico') { r.writeHead(204); r.end(); return; }
  const f = path.resolve(DIST, `.${decodeURIComponent(q.url.split(/[?#]/)[0])}`);
  // Only what the build holds: the path comes from the request.
  if (!f.startsWith(DIST + path.sep)) { r.writeHead(404); r.end(); return; }
  fs.readFile(f, (e, d) => {
    if (e) { r.writeHead(404); r.end(); return; }
    r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
    r.end(d);
  });
});
await new Promise((r) => srv.listen(0, r));

const settingsJs = await build({
  entryPoints: [path.join(ROOT, 'src/shared/settings.ts')],
  bundle: true, format: 'esm', platform: 'neutral', write: false, logLevel: 'silent',
});
const { defaultSettings } = await import(
  'data:text/javascript;base64,' + Buffer.from(settingsJs.outputFiles[0].text).toString('base64'));
const DEFAULTS = defaultSettings();

function shim([settings]) {
  const noop = { addListener() {}, removeListener() {} };
  const day = (i) => ({ day: `2026-12-2${i}`, requests: 1000, cacheHits: 120 * i });
  const stats = { totalRequests: 48213, totalCacheHits: 9001, totalErrors: 0, byLang: { ko: 8012 }, byProvider: {}, byChannel: {},
    charsSent: 0, todayKey: '2026-12-27', history: [1, 2, 3, 4, 5, 6].map(day) };
  const reply = (m) => {
    if (m?.type === 'settings.get') return { type: 'settings', payload: settings };
    if (m?.type === 'providers.status') return { type: 'providers', payload: settings.providerOrder.map((id) => ({ id, available: true })) };
    if (m?.type === 'stats.get') return { type: 'stats', payload: stats };
    return { type: 'ack' };
  };
  globalThis.chrome = {
    runtime: { getManifest: () => ({ version: '0.0.0' }), getURL: (p) => `chrome-extension://kt/${p}`, onMessage: noop,
      sendMessage: (m, cb) => { if (typeof cb !== 'function') return Promise.resolve(reply(m)); cb(reply(m)); } },
    storage: { sync: { get: async () => ({}), set: async () => {} }, local: { get: async () => ({}), set: async () => {} }, onChanged: noop },
    i18n: { getUILanguage: () => settings.uiLang, getMessage: () => '' },
    permissions: { getAll: async () => ({}) },
    tabs: { query: async () => [], sendMessage: async () => undefined, create: async () => {} },
  };
}

// The longest names, the right-to-left ones, and the two that a browser cuts between any two characters.
const LOCALES = ['en', 'ar', 'de', 'el', 'ru', 'ta', 'ja', 'ko'];
const TABS = ['display', 'providers', 'filters', 'advanced', 'activity', 'about'];
/** What must stay whole, per tab. */
const WHOLE = { providers: '#panel-providers li span[title]', filters: '#panel-filters button[aria-pressed] span.truncate' };

const WIDTHS = [320, 640];

const browser = await chromium.launch();
const failures = [];
const empty = [];
for (const [uiLang, width] of LOCALES.flatMap((l) => WIDTHS.map((w) => [l, w]))) {
  const page = await browser.newPage({ viewport: { width, height: 800 }, colorScheme: 'dark' });
  page.on('pageerror', (e) => empty.push(`${uiLang}/${width}: ${e.message}`));
  await page.addInitScript(shim, [{ ...DEFAULTS, uiLang, providerOrder: ['google', 'deepl', 'mymemory', 'lingva'] }]);
  await page.goto(`http://localhost:${srv.address().port}/src/options/index.html`);
  for (const tab of TABS) {
    await page.locator(`#tab-${tab}`).click();
    await page.waitForTimeout(200);
    const seen = await page.evaluate((selector) => ({
      over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      cards: document.querySelectorAll('[role=tabpanel] section').length,
      names: selector ? [...document.querySelectorAll(selector)].map((e) => ({ text: e.textContent, cut: e.scrollWidth > e.clientWidth + 1 })) : null,
      broken: (() => {
        const found = [];
        const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        for (let n; (n = texts.nextNode()); ) {
          if (!n.parentElement.checkVisibility()) continue;
          // A Korean word, the Japanese name on the language button, or any word of a name that must stay whole.
          const name = selector && n.parentElement.matches(selector);
          for (const word of n.data.matchAll(n.parentElement.closest('[aria-haspopup=listbox]') ? /\S+/g : name ? /[\p{L}\p{M}]+/gu : /[\uAC00-\uD7A3]+/g)) {
            // Written without spaces, these break anywhere.
            if (name && /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u.test(word[0])) continue;
            const at = document.createRange();
            at.setStart(n, word.index);
            at.setEnd(n, word.index + word[0].length);
            if (new Set([...at.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top))).size > 1) found.push(word[0]);
          }
        }
        return found;
      })(),
    }), WHOLE[tab] ?? null);
    if (!seen.cards || (seen.names && !seen.names.length)) empty.push(`${uiLang}/${width}/${tab}`);
    if (seen.over > 0) failures.push(`${uiLang}/${width}/${tab} scrolls sideways by ${seen.over}px`);
    if (seen.broken.length) failures.push(`${uiLang}/${width}/${tab} breaks ${seen.broken.length} word(s) in the middle, first "${seen.broken[0]}"`);
    const cut = (seen.names ?? []).filter((n) => n.cut);
    if (cut.length) failures.push(`${uiLang}/${width}/${tab} cuts ${cut.length} name(s), first "${cut[0].text}"`);
  }
  await page.close();
}
await browser.close();
srv.close();

if (empty.length) {
  console.error(`SILENT PROBE: nothing to measure in ${empty.join(', ')}`);
  process.exit(2);
}
if (failures.length) {
  console.error(`options-reflow: ${failures.length} failure(s)\n  ${failures.join('\n  ')}`);
  process.exit(1);
}
console.log(`options-reflow: OK, ${LOCALES.length} languages x ${TABS.length} tabs at ${WIDTHS.join(' and ')}px.`);
