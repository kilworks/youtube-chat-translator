/**
 * What the extension costs a chat drowned in emoji, with the built extension in a real browser.
 *
 *   node test/e2e/emoji-flood.mjs                     the gate: spam against real sentences, same run
 *   node test/e2e/emoji-flood.mjs --measure A,B 10,50,200 before=distA after=distB [--seconds 8] [--out f.json]
 *   node test/e2e/emoji-flood.mjs --memory before=distA after=distB
 *
 * The chat is `src/test/emojiFlood.ts` (fixed seed) in the site's own list, `src/test/floodSite.ts`.
 * The page is served here and every translation engine is faked: nothing leaves the machine.
 *
 * The gate never compares with milliseconds written in advance. The reference is the same extension
 * on the same number of real sentences, played at the same moment in the browser beside it: a spam
 * line must cost less than a sentence, whatever the machine. A run where the sentences are not translated is
 * a failure, not a fast run.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { chromium } from './playwright.mjs';
import { flood } from '../../src/test/emojiFlood.ts';
import { BODY, CSS, LIST, PAGE_URL, ROW, chatHtml, lateBodyHtml, mountChat, rowHtml } from '../../src/test/floodSite.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const argv = process.argv.slice(2);
const option = (name, fallback) => {
  const i = argv.indexOf(name);
  return i < 0 ? fallback : argv.splice(i, 2)[1];
};
const SECONDS = Number(option('--seconds', 8));
const OUT = option('--out');
const REPEAT = Number(option('--repeat', 1));
const ENGINE_MS = 150;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const quantile = (xs, q) => (xs.length ? Math.round([...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(q * xs.length))]) : null);

const amorce = { user: 'viewer_first', parts: [{ text: 'buenos dias a todos' }], late: false };
const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>flood</title><style>body{margin:0;background:#0b0e0f;color:#fff;font:14px sans-serif}${CSS}</style></head><body>${chatHtml(rowHtml(amorce, 0))}</body></html>`;

/** Runs in the page: plays the lines at their due time and watches what lands in the rows. */
function play({ lines, rate, total, list, row, body, mountSource }) {
  const holder = document.querySelector(list);
  const chat = new Function(`return (${mountSource})`)()(holder);
  const seen = { shown: 0, sentences: 0, writes: 0, delays: [], long: 0, longMs: 0 };
  const due = new WeakMap();
  const shownAt = new WeakMap();
  const tasks = new PerformanceObserver((l) => l.getEntries().forEach((e) => { seen.long++; seen.longMs += e.duration; }));
  tasks.observe({ type: 'longtask' });
  const watcher = new MutationObserver((records) => {
    for (const r of records) {
      // The page itself writes `style` and `data-index`, the extension `title`, `data-kt-*` and its own nodes.
      if (r.type === 'attributes') { if (r.attributeName !== 'data-index') seen.writes++; continue; }
      for (const n of [...r.addedNodes, ...r.removedNodes]) if (n.nodeType === 1 && /(^| )kt-/.test(n.className)) seen.writes++;
      for (const n of r.addedNodes) {
        if (n.nodeType !== 1 || !/(^| )kt-translation/.test(n.className)) continue;
        const line = n.closest(row);
        if (line && shownAt.has(line)) { seen.delays.push(performance.now() - shownAt.get(line)); shownAt.delete(line); }
      }
    }
  });
  watcher.observe(holder, { childList: true, subtree: true, attributes: true, attributeFilter: ['title', 'data-kt-id', 'data-kt-tr', 'data-index'] });
  const added = (rows) => {
    for (const el of rows) {
      const line = el.matches(row) ? el : el.querySelector(row);
      const spec = lines[Number(el.dataset.flood)];
      seen.shown++;
      if (spec.sentence) { seen.sentences++; shownAt.set(line, performance.now()); }
      if (spec.late) setTimeout(() => { if (el.isConnected) el.querySelector(body).innerHTML = spec.late; }, spec.after);
    }
  };
  return new Promise((done) => {
    const t0 = performance.now();
    let n = 0;
    const timer = setInterval(() => {
      while (n < total && t0 + (n * 1000) / rate <= performance.now()) {
        const i = n++ % lines.length;
        added(chat(lines[i].html.replace(/^<\w+/, `$& data-flood="${i}"`)));
      }
      added(chat(''));
      if (n < total) return;
      clearInterval(timer);
      // The last lines get the time their translation takes.
      setTimeout(() => { added(chat('')); setTimeout(() => { watcher.disconnect(); tasks.disconnect(); done(seen); }, 1500); }, 600);
    }, 4);
  });
}

const htmlOf = (lines) => lines.map((l, i) => ({
  html: rowHtml(l, i),
  sentence: Boolean(l.sentence),
  late: l.late ? lateBodyHtml(l) : '',
  after: 40 + ((i * 37) % 260),
}));

/** Time the profiler gives to the extension's scripts, the browser work they called included. */
function extensionMs(profile) {
  const nodes = new Map(profile.nodes.map((n) => [n.id, n]));
  const parent = new Map();
  for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
  const owner = new Map();
  const ownerOf = (id) => {
    if (owner.has(id)) return owner.get(id);
    const frame = nodes.get(id).callFrame;
    const up = parent.get(id);
    const mine = frame.url ? (frame.url.startsWith('chrome-extension://') ? `${frame.functionName || '(anonymous)'}:${frame.lineNumber + 1}` : null) : up === undefined || frame.functionName.startsWith('(') ? null : ownerOf(up);
    owner.set(id, mine);
    return mine;
  };
  let us = 0;
  const top = {};
  profile.samples.forEach((id, i) => {
    const f = ownerOf(id);
    if (f === null) return;
    const dt = profile.timeDeltas[i + 1] ?? 0;
    us += dt;
    top[f] = (top[f] ?? 0) + dt / 1000;
  });
  return { ms: us / 1000, top: Object.entries(top).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([f, ms]) => `${ms.toFixed(1)} ${f}`) };
}

/** One browser with one build (`none` for the page alone). */
async function open(ext) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'kt-flood-'));
  const args = ['--no-first-run', '--no-default-browser-check', '--window-position=-2400,-2400', '--disable-backgrounding-occluded-windows', '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND'];
  if (ext) args.push(`--disable-extensions-except=${ext}`, `--load-extension=${ext}`);
  const ctx = await chromium.launchPersistentContext(profile, { headless: false, locale: 'en-US', viewport: { width: 1200, height: 800 }, args });
  const engine = { calls: 0, lines: 0, texts: [] };
  await ctx.route('**/*', (route) => {
    const req = route.request();
    if (req.url().startsWith('chrome-extension://')) return route.continue();
    if (req.resourceType() === 'document') return route.fulfill({ contentType: 'text/html', body: PAGE });
    return route.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' }, body: '' });
  });
  await ctx.route('**://translate.googleapis.com/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const post = req.method() === 'POST';
    const texts = post ? new URLSearchParams(req.postData() ?? '').getAll('q') : [url.searchParams.get('q') ?? ''];
    engine.calls++;
    engine.lines += texts.length;
    engine.texts.push(...texts);
    await wait(ENGINE_MS);
    const sl = url.searchParams.get('sl');
    const json = post
      ? texts.map((t) => (sl && sl !== 'auto' ? `EN ${t}` : [`EN ${t}`, 'es']))
      : [[[`EN ${texts[0]}`, texts[0], null, null, 10]], null, 'es'];
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify(json) }).catch(() => {});
  });
  const page = ctx.pages()[0] ?? (await ctx.newPage());
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Performance.enable');
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
  const close = async () => {
    await ctx.close().catch(() => {});
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  };
  return { ext, page, cdp, engine, close };
}

/** A fresh page, so every run starts from the same state: nothing remembered in the tab. */
async function load(b) {
  await b.page.goto(PAGE_URL, { waitUntil: 'domcontentloaded' });
  if (b.ext) await b.page.waitForSelector('.kt-translation', { state: 'attached', timeout: 20000 });
  await wait(300);
}

async function run(b, kind, rate, seconds, seed) {
  await load(b);
  const total = Math.round(rate * seconds);
  const lines = htmlOf(flood(kind, total, seed));
  Object.assign(b.engine, { calls: 0, lines: 0, texts: [] });
  const metrics = async () => Object.fromEntries((await b.cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
  const before = await metrics();
  await b.cdp.send('Profiler.start');
  const seen = await b.page.evaluate(`(${play})(${JSON.stringify({ lines, rate, total, list: LIST, row: ROW, body: BODY, mountSource: String(mountChat) })})`);
  const { profile } = await b.cdp.send('Profiler.stop');
  const after = await metrics();
  const own = extensionMs(profile);
  const spent = (k) => Math.round((after[k] - before[k]) * 1000);
  return {
    kind, rate, messages: total, shown: seen.shown,
    extMs: +own.ms.toFixed(1), scriptMs: spent('ScriptDuration'), taskMs: spent('TaskDuration'),
    long: seen.long, longMs: Math.round(seen.longMs), writes: seen.writes,
    engineCalls: b.engine.calls, engineLines: b.engine.lines,
    sentences: seen.sentences, translated: seen.delays.length, p50: quantile(seen.delays, 0.5), p95: quantile(seen.delays, 0.95),
    top: own.top, texts: b.engine.texts.slice(0, 40),
  };
}

const builds = argv.filter((a) => /^\w+=/.test(a)).map((a) => { const [label, dir] = a.split('='); return { label, dir: dir === 'none' ? null : path.resolve(dir) }; });

async function measure(kinds, rates) {
  const rows = [];
  let seed = 1;
  for (let again = 0; again < REPEAT; again++) for (const kind of kinds) for (const rate of rates) {
    seed++;
    // The builds play the same case at the same moment, so they share the machine's mood. A new browser
    // each time: the worker remembers translations and what is left of the channel's budget.
    const got = await Promise.all(builds.map(async ({ dir }) => {
      const b = await open(dir);
      try {
        return await run(b, kind, rate, SECONDS, seed);
      } finally {
        await b.close();
      }
    }));
    got.forEach((r, i) => {
      rows.push({ build: builds[i].label, ...r });
      console.log(`${kind} ${String(rate).padStart(3)}/s ${builds[i].label.padEnd(9)} shown ${r.shown}/${r.messages} ext ${r.extMs} script ${r.scriptMs} task ${r.taskMs} long ${r.long}/${r.longMs} writes ${r.writes} engine ${r.engineLines} in ${r.engineCalls} translated ${r.translated}/${r.sentences} p50 ${r.p50} p95 ${r.p95}`);
    });
  }
  if (OUT) fs.writeFileSync(OUT, JSON.stringify(rows, null, 1));
}

/** The heap once 10,000 mixed messages went through, garbage collected, against the heap before them. */
async function memory() {
  await Promise.all(builds.map(async ({ label, dir }) => {
    const b = await open(dir);
    try {
      await load(b);
      const heap = async () => {
        await b.cdp.send('HeapProfiler.collectGarbage');
        return (await b.cdp.send('Runtime.getHeapUsage')).usedSize / 1048576;
      };
      const lines = htmlOf(flood('C', 2000, 1));
      const before = await heap();
      const seen = await b.page.evaluate(`(${play})(${JSON.stringify({ lines, rate: 200, total: 10000, list: LIST, row: ROW, body: BODY, mountSource: String(mountChat) })})`);
      await wait(2000);
      const after = await heap();
      console.log(`memory ${label}: ${before.toFixed(1)} MB before, ${after.toFixed(1)} MB after 10000 messages (${seen.shown} rows shown, ${seen.delays.length} translated)`);
    } finally {
      await b.close();
    }
  }));
}

/**
 * What each flood may cost, as a share of the same number of real sentences: `ext` is the extension's own
 * script time, `p95` the wait for a translation, and `translated` the least part of them that gets one. Measured shares and what a relapse gives are in the PR.
 */
const LIMITS = {
  // The sentences alone. Kick takes the line off after 550 ms and a slow CI machine answers in 537: 275 of 294 made it there, 294 on a PC.
  E: { translated: 0.85 },
  A: { ext: 0.3 },
  B: { ext: 0.5 },
  C: { ext: 0.8, p95: 1.6, translated: 0.95 },
  // Kick takes a line off the page 550 ms after a fast chat drew it, a few before their second answer.
  D: { ext: 1.2, p95: 2, translated: 0.85 },
};

async function gate() {
  const dist = process.env.KT_EXT ?? path.join(ROOT, 'dist');
  if (!fs.existsSync(path.join(dist, 'manifest.json'))) {
    console.error('dist/manifest.json is missing. Run `npm run build` first.');
    process.exit(2);
  }
  const faults = [];
  const expect = (ok, what) => {
    console.log(`${ok ? 'ok   ' : 'WRONG'} ${what}`);
    if (!ok) faults.push(what);
  };
  for (const kinds of [['A', 'B'], ['C', 'D']]) {
    const [ref, ...floods] = await Promise.all(['E', ...kinds].map(async (kind) => {
      const b = await open(dist);
      try {
        return await run(b, kind, 50, 6, 1);
      } finally {
        await b.close();
      }
    }));
    const perLine = (r) => r.extMs / r.shown;
    expect(ref.shown > 200 && ref.translated >= LIMITS.E.translated * ref.sentences, `E: ${ref.translated} of ${ref.sentences} sentences translated, ${ref.extMs} ms for ${ref.shown} lines`);
    for (const r of floods) {
      const limit = LIMITS[r.kind];
      const share = perLine(r) / perLine(ref);
      expect(r.shown > 200, `${r.kind}: ${r.shown} lines shown`);
      expect(share <= limit.ext, `${r.kind}: a line costs ${share.toFixed(2)} of a sentence, at most ${limit.ext}`);
      if (r.sentences === 0) {
        expect(r.engineLines === 0, `${r.kind}: ${r.engineLines} lines sent to the engine, spam is never sent`);
        continue;
      }
      expect(r.translated >= limit.translated * r.sentences, `${r.kind}: ${r.translated} of ${r.sentences} sentences translated amid the spam`);
      // A line drawn a second time without the names of its emotes is another text: it may be asked twice.
      const most = r.kind === 'D' ? 2 * r.sentences : r.sentences;
      expect(r.engineLines <= most, `${r.kind}: ${r.engineLines} lines sent to the engine for ${r.sentences} sentences`);
      expect(r.p95 <= limit.p95 * ref.p95, `${r.kind}: 95 % of the sentences translated within ${r.p95} ms, ${ref.p95} ms without spam, at most ${limit.p95} times`);
    }
  }
  if (faults.length) {
    console.error(`emoji-flood: ${faults.length} wrong\n${faults.join('\n')}`);
    process.exit(1);
  }
  console.log('emoji-flood: OK');
}

if (argv.includes('--measure')) {
  const [kinds, rates] = argv.slice(argv.indexOf('--measure') + 1);
  await measure(kinds.split(','), rates.split(',').map(Number));
} else if (argv.includes('--memory')) await memory();
else await gate();
