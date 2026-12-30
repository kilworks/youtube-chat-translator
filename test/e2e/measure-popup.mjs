/**
 * Popup height, measured by rendering the built popup in every interface
 * language.
 *
 * Why a script and not a vitest case: the constraint is "does it fit without a
 * scrollbar", which only a layout engine can answer. A unit test on string
 * length would be a proxy, and a bad one: CJK characters are twice as wide as
 * Latin ones, so the same length behaves differently in ja and in es.
 *
 * The failure this exists for: Spanish rendered at 606px against a 600px
 * budget, because "mantener original" and "insignia de idioma" both wrapped to
 * a second line. Nine other languages fitted, so anything short of measuring
 * all ten would have missed it.
 *
 * Usage, after `npm run build`:
 *   node test/e2e/measure-popup.mjs
 * Exits 1 if any state x language overflows, in height or out of a card's side, or draws a control under 24px,
 * 2 if a state's required card did not render (that state was not measured).
 *
 * Needs playwright, which lives with the UX kit rather than in this repo:
 *   node --experimental-default-type=module ... or run from the kit directory.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from './playwright.mjs';
import { build } from 'esbuild';

/**
 * playwright is not a dependency of this extension: it belongs to the UX kit
 * that runs the design gates. Resolve it from there rather than adding a
 * 300MB devDependency for one script.
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DIST = path.join(ROOT, 'dist');
const BUDGET = 600;
// `--langs en,ar,th` narrows the run; `--shots <dir>` also saves one PNG per
// state and language, for the before/after comparison a gate cannot make.
const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
// Every interface language by default. Ten were measured until 2026-11-19 and
// the other 33 were assumed to fit: Tamil was at 760px, Greek at 636.
const ALL = ['en', ...fs.readdirSync(path.join(ROOT, 'src/shared/i18n'))
  .filter((f) => /^[a-z]{2,3}(-[a-z]{2})?\.ts$/.test(f)).map((f) => f.slice(0, -3))];
const LOCALES = arg('--langs')?.split(',') ?? ALL;
const SHOTS = arg('--shots');

const TYPES = {
  '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html',
  '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml',
};

// file:// resolves the built absolute asset paths against the drive root, so
// the page loads nothing. A throwaway server is the shortest way past that.
const srv = http.createServer((q, r) => {
  const f = path.join(DIST, decodeURIComponent(q.url.split('?')[0]));
  fs.readFile(f, (e, d) => {
    if (e) { r.writeHead(404); r.end(); return; }
    r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
    r.end(d);
  });
});
await new Promise((r) => srv.listen(0, r));
const port = srv.address().port;

/**
 * Worst-case states a real install produces. `needs` lists what must be on
 * screen for the measure to mean anything; a state whose card did not mount
 * measured a shorter popup than the one users see, so it fails the run.
 *   live     on a YouTube live, stats question not answered yet
 *   usual    on a YouTube live, question answered, stats block shown
 *   paused   on a paused YouTube live (resume row)
 *   firstrun off YouTube, nothing translated yet, question not answered: the
 *            first opening after install. "Open YouTube" only: the stats
 *            question waits for the next opening (`bans`), both together
 *            measured 649 to 681px.
 */
const STATES = {
  live: { url: 'https://www.youtube.com/watch?v=kTestLive01', asked: false, paused: false, fresh: false, needs: ['ask'] },
  usual: { url: 'https://www.youtube.com/watch?v=kTestLive01', asked: true, paused: false, fresh: false, needs: [] },
  paused: { url: 'https://www.youtube.com/watch?v=kTestLive01', asked: true, paused: true, fresh: false, needs: ['resume'] },
  firstrun: { url: 'https://example.com/', asked: false, paused: false, fresh: true, needs: ['openYouTube'], bans: ['ask'] },
  // A channel list keeps this channel out. Like the pause, its card takes the
  // place of the stats question and of the day's numbers (both together: 652
  // to 664px).
  blocked: { url: 'https://www.youtube.com/watch?v=kTestLive01', asked: false, paused: false, fresh: false, blocked: true, needs: ['filters'], bans: ['ask'] },
  blockedasked: { url: 'https://www.youtube.com/watch?v=kTestLive01', asked: true, paused: false, fresh: false, blocked: true, needs: ['filters'] },
  // The language allowlist left lines of this chat untranslated: one line with
  // a link to its Options card, on top of the usual cards (a working allowlist
  // gives nothing up), and beside the stats question when that is asked.
  langblocked: { url: 'https://www.youtube.com/watch?v=kTestLive01', asked: true, paused: false, fresh: false, langBlocked: 4, needs: ['langs'] },
  langblockedask: { url: 'https://www.youtube.com/watch?v=kTestLive01', asked: false, paused: false, fresh: false, langBlocked: 4, needs: ['ask', 'langs'] },
  // An update is offered: its link takes the place of the day's numbers (the
  // engines stay), and the stats question waits (both on top: 612 to 642px).
  update: { url: 'https://www.youtube.com/watch?v=kTestLive01', asked: false, paused: false, fresh: false, update: true, needs: [], bans: ['ask'] },
  // A saved DeepL key: its quota adds a row under the engines (up to 624px).
  deepl: { url: 'https://www.youtube.com/watch?v=kTestLive01', asked: true, paused: false, fresh: false, deepl: true, needs: ['quota'] },
  // The other text of the kept-out card: on the blocked list. Then the other text of the pause
  // card: manual start, this channel not started.
  blacklisted: { url: 'https://www.youtube.com/watch?v=kTestLive01', asked: true, paused: false, fresh: false, blacklisted: true, needs: ['filters'] },
  waiting: { url: 'https://www.youtube.com/watch?v=kTestLive01', asked: true, paused: false, fresh: false, waiting: true, needs: ['start'] },
  // The same key and an update, on a page that is kept out or paused (up to 648px).
  blockedupdate: { url: 'https://www.youtube.com/watch?v=kTestLive01', asked: true, paused: false, fresh: false, blocked: true, deepl: true, update: true, needs: ['filters'] },
  pausedupdate: { url: 'https://www.youtube.com/watch?v=kTestLive01', asked: true, paused: true, fresh: false, deepl: true, update: true, needs: ['resume'] },
};

// Every key the schema defines, from the schema itself, as snapshot.mjs does:
// the hand-typed list lacked sourceLangAllowlist, the popup threw on it, and
// three states were measured on the frame left from before the throw.
const settingsJs = await build({
  entryPoints: [path.join(ROOT, 'src/shared/settings.ts')],
  bundle: true, format: 'esm', platform: 'neutral', write: false, logLevel: 'silent',
});
const { defaultSettings } = await import(
  'data:text/javascript;base64,' + Buffer.from(settingsJs.outputFiles[0].text).toString('base64'));
const DEFAULTS = defaultSettings();

function shim([locale, st, defaults]) {
  const noop = { addListener() {}, removeListener() {} };
  // What the buttons did when clicked after the measure: proof of which cards mounted.
  const seen = (globalThis.__ktSeen = []);
  const settings = {
    ...defaults,
    enabled: true, targetLang: 'auto', displayStyle: 'below', showOriginal: true,
    showSourceBadge: true, showProviderBadge: false, showFloatingBar: true,
    showComposerChip: true, composeEnabled: true, composeTargetLang: 'auto',
    composeInsertMode: 'insert', popupShowsStats: true, uiLang: locale,
    providerOrder: st.deepl ? ['google', 'deepl', 'mymemory', 'lingva'] : ['google', 'mymemory', 'lingva'], favoriteLangs: [],
    deeplApiKey: st.deepl ? 'kt:fx' : '', deeplPlan: 'free',
    usageStats: false, usageStatsAsked: st.asked,
    sourceLangAllowlist: st.langBlocked ? ['ko'] : [],
    startMode: st.waiting ? 'manual' : defaults.startMode,
    pausedChannels: st.paused ? ['kTestLive01'] : [],
    whitelistChannels: st.blocked ? ['kTestLive02'] : [], blacklistChannels: st.blacklisted ? ['kTestLive01'] : [],
  };
  const stats = st.fresh
    ? { totalRequests: 0, totalCacheHits: 0, totalErrors: 0, byLang: {}, byProvider: {},
      byChannel: {}, charsSent: 0, todayKey: 'today', history: [] }
    : { totalRequests: 1124, totalCacheHits: 214, totalErrors: 0, byLang: { ko: 80 },
      byProvider: {}, byChannel: {}, charsSent: 0, todayKey: 'today',
      history: [{ day: 'today', requests: 1124, cacheHits: 214 }] };
  const reply = (m) => {
    switch (m?.type) {
      case 'settings.get': return { type: 'settings', payload: settings };
      case 'settings.set':
        if (m.payload && 'usageStatsAsked' in m.payload) seen.push('ask');
        if (m.pause) seen.push('resume');
        return { type: 'ok' };
      case 'providers.status': return { type: 'providers', payload: [
        { id: 'google', available: true }, { id: 'mymemory', available: true }, { id: 'lingva', available: false, lastError: 'cooldown' }] };
      case 'stats.get': return { type: 'stats', payload: stats };
      case 'deepl.usage': return { type: 'deepl.usage', payload: st.deepl
        ? { configured: true, count: 487654, limit: 500000 } : { configured: false, count: 0, limit: 0 } };
      case 'update.status': return st.update
        ? { type: 'update.info', payload: { current: '3.6.0', latest: '3.6.1', updateAvailable: true, releaseUrl: 'https://example.com/r' } }
        : { type: 'ok' };
      default: return { type: 'ok' };
    }
  };
  globalThis.chrome = {
    runtime: { getManifest: () => ({ version: '0.0.0' }), openOptionsPage() {}, getURL: (p) => `chrome-extension://kt/${p}`,
      lastError: undefined, onMessage: noop,
      sendMessage: (m, cb) => { const r = reply(m); if (typeof cb === 'function') { cb(r); return; } return Promise.resolve(r); } },
    storage: { sync: { get: async () => ({}), set: async () => {} },
      local: { get: async () => ({}), set: async () => {} }, onChanged: noop },
    i18n: { getUILanguage: () => locale, getMessage: () => '' },
    tabs: {
      query: async () => [{ id: 1, url: st.url }],
      // The popup asks the tab's content script only once it has read a
      // YouTube room from the URL: proof that an on-site state was measured on site.
      sendMessage: async (_id, m) => {
        seen.push('onsite');
        if (m?.type === 'start.set') seen.push('start');
        if (m?.type === 'start.state') return { waiting: !!st.waiting };
        return m?.type === 'filter.langBlocked' ? { count: st.langBlocked ?? 0 } : undefined;
      },
      create: async (o) => {
        if (/youtube\.com/.test(o?.url ?? '')) seen.push('openYouTube');
        if (/#filters$/.test(o?.url ?? '')) seen.push('filters');
        if (/#filters-langs$/.test(o?.url ?? '')) seen.push('langs');
      },
    },
  };
}

/** What sticks out sideways: a control out of its card (or of the page's margins), a text out of its control or card. */
function outside() {
  const page = document.querySelector('header').parentElement;
  const found = [];
  const check = (what, rects, box) => {
    const b = box.getBoundingClientRect();
    const css = getComputedStyle(box);
    // A control holds its text up to its border, a card and the page up to their padding.
    const inner = box.matches('button, a') ? [0, 0] : [parseFloat(css.paddingLeft), parseFloat(css.paddingRight)];
    const by = Math.max(...[...rects].map((r) => Math.max(b.left + inner[0] - r.left, r.right - b.right + inner[1])));
    if (by > 1) found.push(`"${what.trim().slice(0, 30)}" by ${Math.round(by)}px`);
  };
  for (const e of page.querySelectorAll('button, a, select, .kt-switch-rail')) {
    if (e.checkVisibility()) check(e.textContent || e.getAttribute('aria-label') || e.tagName, [e.getBoundingClientRect()], e.parentElement.closest('.kt-card') ?? page);
  }
  const texts = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
  for (let n; (n = texts.nextNode()); ) {
    const at = n.parentElement;
    // An ellipsis and a text for screen readers only are clipped on purpose.
    if (!n.data.trim() || !at.checkVisibility() || at.closest('select, .truncate, .sr-only')) continue;
    const range = document.createRange();
    range.selectNodeContents(n);
    check(n.data, range.getClientRects(), at.closest('button, a, .kt-card') ?? page);
  }
  return found;
}

/** Runs in the page: every control under 24px tall or wide (WCAG 2.5.8), its label counted. A link inside a sentence is exempt. */
function tooSmall() {
  const found = [];
  for (const e of document.querySelectorAll('button, a, select, input')) {
    const box = (e.closest('label') ?? e).getBoundingClientRect();
    const inSentence = [...e.parentNode.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.data.trim());
    if (!e.checkVisibility() || inSentence || (box.width >= 24 && box.height >= 24)) continue;
    found.push(`"${(e.textContent || e.closest('label')?.textContent || e.getAttribute('aria-label') || e.tagName).trim().slice(0, 30)}" at ${Math.round(box.width)}x${Math.round(box.height)}px, too small for a finger`);
  }
  return found;
}

const browser = await chromium.launch();
const over = [];
const muettes = [];
const crashed = [];
const table = Object.fromEntries(Object.keys(STATES).map((n) => [n, {}]));
const jobs = Object.entries(STATES).flatMap(([name, st]) => LOCALES.map((locale) => [name, st, locale]));
// Eight pages at a time: every state x 43 languages one by one took minutes.
async function measure([name, st, locale]) {
  {
    const page = await browser.newPage({ viewport: { width: 360, height: 1200 }, colorScheme: 'dark' });
    // A render that throws leaves the previous frame on screen: the height
    // read would be of a state the user never sees.
    page.on('pageerror', (e) => crashed.push(`${name}/${locale}: ${e.message}`));
    await page.addInitScript(shim, [locale, st, DEFAULTS]);
    await page.goto(`http://localhost:${port}/src/popup/index.html`);
    await page.waitForTimeout(1300);
    const h = await page.evaluate(() => document.body.scrollHeight);
    const small = await page.evaluate(tooSmall);
    for (const o of new Set(await page.evaluate(outside))) over.push(`${name}/${locale} lets out ${o}`);
    // The quota has no button to press: its bar on screen is the proof the state was measured.
    if (await page.locator('.h-1\\.5').count()) await page.evaluate(() => globalThis.__ktSeen.push('quota'));
    if (SHOTS) {
      fs.mkdirSync(SHOTS, { recursive: true });
      await page.mouse.move(0, 1199);
      await page.screenshot({ path: path.join(SHOTS, `${name}-${locale}.png`), clip: { x: 0, y: 0, width: 360, height: h } });
    }
    // Height is taken; now press every button and see which cards answered.
    const seen = await page.evaluate(async () => {
      for (const b of document.querySelectorAll('button')) b.click();
      await new Promise((r) => setTimeout(r, 150));
      return globalThis.__ktSeen;
    });
    // Every state but the off-site first run must have been rendered on site (T-1:
    // a kick.com URL here measured the off-site popup from 1.0.0 to 1.0.4).
    const needs = /^https:\/\/example\.com\//.test(st.url) ? st.needs : [...st.needs, 'onsite'];
    const missing = needs.filter((n) => !seen.includes(n));
    if (missing.length) muettes.push(`${name}/${locale} (${missing.join('+')})`);
    const banned = (st.bans ?? []).filter((n) => seen.includes(n));
    if (banned.length) over.push(`${name}/${locale} shows ${banned.join('+')}`);
    for (const o of small) over.push(`${name}/${locale} has ${o}`);
    if (h > BUDGET) over.push(`${name}/${locale} ${h}px`);
    table[name][locale] = h;
    await page.close();
  }
}
for (let i = 0; i < jobs.length; i += 8) await Promise.all(jobs.slice(i, i + 8).map(measure));
if (Object.values(table).some((row) => Object.keys(row).length !== LOCALES.length)) {
  console.error('SILENT PROBE: a state/language pair was not measured');
  process.exit(2);
}
await browser.close();
srv.close();

console.log(`popup height, state x interface language, 360px wide (budget ${BUDGET}px)`);
console.log(`  ${'state'.padEnd(9)}${LOCALES.map((l) => l.padStart(5)).join('')}   max`);
for (const [name, row] of Object.entries(table)) {
  const hs = LOCALES.map((l) => row[l]);
  const cells = hs.map((h) => `${h}${h > BUDGET ? '!' : ' '}`.padStart(5)).join('');
  console.log(`  ${name.padEnd(9)}${cells}   ${Math.max(...hs)}`);
}
console.log('  (! = over budget)');

if (crashed.length) {
  console.error(`\nSILENT PROBE: the popup threw, state not measured: ${crashed.join(', ')}`);
  process.exit(2);
}
if (muettes.length) {
  console.error(`\nSILENT PROBE: required card missing, state not measured: ${muettes.join(', ')}`);
  process.exit(2);
}
if (over.length) {
  console.error(`\nFAIL: ${over.length} overflow(s) in height or width, or control(s) under 24px:\n  ${over.join('\n  ')}`);
  process.exit(1);
}
console.log('\nOK: every state fits without a scrollbar or a control under 24px in every interface language.');
