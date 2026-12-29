/**
 * What a newcomer sees in the first minutes, drawn by the real injector and stylesheet in a chat as narrow as
 * the site's, with a mouse. Two things nobody could see in the unit tests, which have no layout:
 *
 * A. a translation takes the height of its words. The hidden retry arrow kept 30px at the end of the text: when
 *    they did not fit, it went to a line of its own and the translation ended with a blank line. Nor may it
 *    cover the words, or take a click meant for the message while nobody sees it.
 * B. when no service answers, the bar's own words can be read whole. With the on-device button beside them,
 *    a Russian reader got "Не…".
 *
 *   node test/e2e/first-day.mjs
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { chromium } from './playwright.mjs';
import { feuille } from './feuille.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const esbuild = await import(pathToFileURL(path.join(ROOT, 'node_modules/esbuild/lib/main.js')).href);
const built = await esbuild.build({
  stdin: {
    contents: `export * from '~/content/injector'; export { sayOnBar } from '~/content/barNews';
export { setChatTable, setContentLocale } from '~/content/msg'; export { CHAT_MESSAGES } from '~/content/i18n';`,
    resolveDir: ROOT,
    loader: 'ts',
  },
  bundle: true,
  write: false,
  format: 'iife',
  globalName: 'Kt',
  define: { __KT_METRICS__: 'false' },
  loader: { '.css': 'text' },
  alias: { '~': path.join(ROOT, 'src') },
});

const failures = [];
const browser = await chromium.launch({
  // A mouse. Headless Chromium says it has none, and the arrow is then drawn at rest, on purpose.
  args: ['--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4'],
});
try {
  const page = await browser.newPage({ viewport: { width: 700, height: 700 } });
  await page.setContent(`<!doctype html><html data-kt-scheme="dark"><head><style>${feuille()}</style>
<style>body{margin:0;font:14px/1.45 system-ui,sans-serif}#channel-chatroom{width:340px}.row{padding:3px 10px}</style></head>
<body><div id="channel-chatroom"><div id="list"></div></div><script>${built.outputFiles[0].text}</script></body></html>`);
  if (!(await page.evaluate(() => matchMedia('(hover: hover)').matches))) failures.push('no mouse in this browser: A would prove nothing');

  for (const dir of ['ltr', 'rtl']) {
    // Every length from one word to two full lines: the arrow falls off the end of some of them, whatever the font.
    const { rows, blank, outside, hidden, over, taken } = await page.evaluate((dir) => {
      const list = document.querySelector('#list');
      list.textContent = '';
      const words = dir === 'rtl' ? 'شكرا على البث سأعود غدا ' : 'merci pour le live je reviens demain ';
      let blank = 0;
      let outside = 0;
      let hidden = 0;
      let over = 0;
      let taken = 0;
      for (let n = 4; n <= 90; n++) {
        const row = document.createElement('div');
        row.className = 'row';
        row.textContent = 'x';
        list.appendChild(row);
        const settings = { displayStyle: 'below', showOriginal: true, showSourceBadge: true, showProviderBadge: false, targetLang: dir === 'rtl' ? 'ar' : 'fr' };
        window.Kt.inject(row, { messageId: String(n), translatedText: words.repeat(4).slice(0, n).trim(), detectedLang: 'es', provider: 'google', cached: false }, settings, () => undefined, 'x');
        const block = row.querySelector('.kt-translation');
        const box = block.getBoundingClientRect();
        const text = [...block.children].find((c) => !c.classList.contains('kt-src-flag') && !c.classList.contains('kt-retry'));
        const range = document.createRange();
        range.selectNodeContents(text);
        const last = Math.max(...[...range.getClientRects()].map((r) => r.bottom));
        if (box.bottom - last > 12) blank++;
        for (const b of block.querySelectorAll('.kt-retry')) {
          const r = b.getBoundingClientRect();
          if (r.left < box.left - 1 || r.right > box.right + 1) outside++;
          if (r.width < 24 || r.height < 24) hidden++;
          if ([...range.getClientRects()].some((t) => t.right > r.left + 1 && t.left < r.right - 1 && t.bottom > r.top + 3 && t.top < r.bottom - 3)) over++;
          b.scrollIntoView();
          const now = b.getBoundingClientRect();
          if (b.contains(document.elementFromPoint(now.left + 12, now.top + 12))) taken++;
        }
      }
      return { rows: list.children.length, blank, outside, hidden, over, taken };
    }, dir);
    console.log(`${dir}: ${rows} translations, ${blank} end with a blank line, ${outside} buttons out of the block, ${hidden} under 24px, ${over} over the words, ${taken} unseen but clickable`);
    if (over) failures.push(`${dir}: ${over} buttons cover the words of their translation`);
    if (taken) failures.push(`${dir}: ${taken} buttons nobody sees take the click`);
    // The same arrow after "Translation failed", which sits on the message's own line.
    const lost = await page.evaluate(() => {
      const list = document.querySelector('#list');
      let lost = 0;
      for (let n = 4; n <= 90; n++) {
        list.textContent = '';
        const row = document.createElement('div');
        row.className = 'row';
        row.textContent = 'merci pour le live je reviens demain '.repeat(4).slice(0, n).trim();
        list.appendChild(row);
        window.Kt.showError(row, 'Translation failed', () => undefined);
        const tall = row.getBoundingClientRect().height;
        row.querySelector('.kt-retry').remove();
        if (tall - row.getBoundingClientRect().height > 12) lost++;
      }
      return lost;
    });
    console.log(`${dir}: ${lost} failed lines are a line taller for their hidden arrow`);
    if (lost) failures.push(`${dir}: ${lost} failed lines are a line taller for their hidden arrow`);
    if (blank) failures.push(`${dir}: ${blank} of ${rows} translations end with a blank line`);
    if (outside) failures.push(`${dir}: ${outside} buttons are drawn outside their translation`);
    if (hidden) failures.push(`${dir}: ${hidden} buttons are under 24px`);
  }

  for (const lang of ['en', 'es', 'pt', 'ar', 'ja', 'ko', 'ru', 'fr', 'de', 'ta', 'hu', 'vi']) {
    const label = await page.evaluate((lang) => {
      const { Kt } = window;
      Kt.unmountFloatingBar();
      Kt.setChatTable(Kt.CHAT_MESSAGES[Kt.setContentLocale(lang)]);
      const settings = { enabled: true, targetLang: 'auto', favoriteLangs: [], usageStatsAsked: true, helpAsked: true, whitelistChannels: [], blacklistChannels: [] };
      const none = () => undefined;
      Kt.sayOnBar(undefined);
      Kt.mountFloatingBar(document.querySelector('#list'), settings, { onToggle: none, onTargetLang: none, onOpenOptions: none, onEnableLocal: none });
      for (let i = 0; i < 12; i++) Kt.incrementFloatingCount();
      Kt.updateLocalChip({ kind: 'download', label: 'JA' });
      Kt.sayOnBar('down');
      const bar = document.querySelector('#kt-floating-bar');
      const el = bar.querySelector('.kt-float-label');
      const box = bar.getBoundingClientRect();
      const out = [...bar.children].filter((c) => c.getBoundingClientRect().right > box.right + 1 || c.getBoundingClientRect().left < box.left - 1).length;
      return { text: el.textContent, shown: el.clientWidth, needs: el.scrollWidth, out };
    }, lang);
    console.log(`${lang.padEnd(5)} "${label.text}" ${label.shown}px for ${label.needs}`);
    if (label.needs > label.shown) failures.push(`${lang}: "${label.text}" is cut, ${label.shown}px for ${label.needs}`);
    if (label.out) failures.push(`${lang}: ${label.out} controls are out of the bar`);
  }
} finally {
  await browser.close();
}

if (failures.length) {
  console.error(`\nfirst-day: ${failures.length} failure(s)`);
  for (const f of failures) console.error('  x ' + f);
  process.exit(1);
}
console.log('\nfirst-day: OK');
