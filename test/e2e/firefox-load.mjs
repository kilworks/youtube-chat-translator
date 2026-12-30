/**
 * The Firefox build in a release Firefox, headless: every other gate runs in Chromium. The content
 * script translates a message, the options tabs and the popup draw, and no script of the extension
 * throws. Only uncaught errors are seen: Firefox keeps `console.error` in the extension's own process.
 *
 *   npm run build:firefox && node test/e2e/firefox-load.mjs      (KT_EXT=<dir> for another build)
 *
 * It talks to geckodriver directly, so it needs no package: Firefox, geckodriver (GECKOWEBDRIVER or
 * the PATH) and openssl, all three on GitHub's Linux image. Firefox goes through a local proxy that
 * answers for the site and for Google, and nothing leaves the machine.
 */
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { youtubePage, messageRow, roomUrl } from './youtube-dom.mjs';

const EXT = path.resolve(process.env.KT_EXT ?? 'dist');
const manifest = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8'));
const id = manifest.browser_specific_settings?.gecko?.id;
if (!id) {
  console.error('FAIL: this is not the Firefox build. Run `npm run build:firefox` first.');
  process.exit(1);
}
const UUID = '7f3c1f7e-5a51-4a0e-9a41-0c1d2e3f4a5b';
const LANG = 'zh-CN';
const LINE = '今天的直播真的很好看';
const ROWS = '#items';
const ANSWER = 'une phrase traduite par la porte';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kt-firefox-'));
const [key, cert] = ['key.pem', 'cert.pem'].map((f) => path.join(tmp, f));
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=gate.local', '-keyout', key, '-out', cert], { stdio: 'ignore' });

const listen = (server) => new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(server.address().port)));
let asked = 0;
async function answer(req, res) {
  const url = new URL(req.url, `https://${req.headers.host}`);
  let body = '';
  for await (const part of req) body += part;
  if (url.host === 'translate.googleapis.com' && url.searchParams.get('tl') === 'fr') {
    asked++;
    const lines = [...url.searchParams.getAll('q'), ...new URLSearchParams(body).getAll('q')];
    res.setHeader('content-type', 'application/json');
    // A group of lines is asked at /t, one line at /single, and each has its own shape.
    return res.end(JSON.stringify(url.pathname.endsWith('/t') ? lines.map(() => [ANSWER, LANG]) : [[[ANSWER, lines[0]]], null, LANG]));
  }
  if (url.href === roomUrl()) {
    res.setHeader('content-type', 'text/html; charset=utf-8');
    return res.end(youtubePage(messageRow(LINE)));
  }
  res.statusCode = 204;
  res.end();
}
// A request Firefox gives up halfway is no failure of the gate.
const site = https.createServer({ key: fs.readFileSync(key), cert: fs.readFileSync(cert) }, (req, res) => answer(req, res).catch(() => res.destroy()));
const sitePort = await listen(site);
const proxy = http.createServer((_, res) => res.writeHead(502).end());
proxy.on('connect', (_, socket) => {
  const to = net.connect(sitePort, '127.0.0.1', () => {
    socket.write('HTTP/1.1 200 OK\r\n\r\n');
    to.pipe(socket).pipe(to);
  });
  for (const s of [to, socket]) s.on('error', () => { to.destroy(); socket.destroy(); });
});
const proxyPort = await listen(proxy);

const free = net.createServer();
const port = await listen(free);
await new Promise((ok) => free.close(ok));
const exe = process.env.GECKOWEBDRIVER ? path.join(process.env.GECKOWEBDRIVER, 'geckodriver') : 'geckodriver';
const driver = spawn(exe, ['--port', String(port), '--allow-system-access', '--profile-root', tmp], { stdio: 'ignore' });
driver.on('error', (e) => {
  console.error(`FAIL: geckodriver did not start (${e.message})`);
  process.exit(1);
});

let session = '';
async function call(method, route, body) {
  const res = await fetch(`http://127.0.0.1:${port}${session}${route}`, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
  const { value } = await res.json();
  if (!res.ok) throw new Error(`${route}: ${value.message}`);
  return value;
}
const run = (script, ...args) => call('POST', '/execute/sync', { script, args });
async function until(what, probe) {
  let last = '';
  for (const end = Date.now() + 20_000; Date.now() < end; await new Promise((ok) => setTimeout(ok, 200))) {
    const found = await probe().catch((e) => void (last = `, ${e.message}`));
    if (found) return found;
  }
  throw new Error(`${what}: not seen in 20 s${last}`);
}

const failures = [];
try {
  await until('geckodriver', () => call('GET', '/status').then((s) => s.ready));
  const started = await call('POST', '/session', { capabilities: { alwaysMatch: {
    browserName: 'firefox',
    acceptInsecureCerts: true,
    proxy: { proxyType: 'manual', httpProxy: `127.0.0.1:${proxyPort}`, sslProxy: `127.0.0.1:${proxyPort}` },
    'moz:firefoxOptions': { args: ['-headless'], prefs: { 'extensions.webextensions.uuids': JSON.stringify({ [id]: UUID }) } },
  } } });
  session = `/session/${started.sessionId}`;
  await call('POST', '/moz/addon/install', { path: EXT, temporary: true });
  const page = (name) => call('POST', '/url', { url: `moz-extension://${UUID}/src/${name}/index.html` });

  await page('options');
  const tabs = await until('the options tabs', () => run('return document.querySelectorAll("[role=tab]").length'));
  for (let i = 0; i < tabs; i++) {
    await run('document.querySelectorAll("[role=tab]")[arguments[0]].click()', i);
    await until(`options tab ${i + 1}`, () => run('return document.querySelectorAll("[role=tab]")[arguments[0]].ariaSelected === "true" && document.querySelector("[role=tabpanel]").innerText.length > 50', i));
  }
  const saved = await run('return chrome.runtime.sendMessage({ type: "settings.set", payload: { targetLang: "fr", usageStatsAsked: true } })');
  if (saved?.payload?.targetLang !== 'fr') throw new Error(`the settings were not saved: ${JSON.stringify(saved)}`);

  await call('POST', '/url', { url: roomUrl() });
  const count = 'return [...document.querySelectorAll(".kt-translation")].filter((e) => e.textContent.includes(arguments[0])).length';
  await until('the translation of the first message', () => run(count, ANSWER));
  await run('document.querySelector(arguments[0]).insertAdjacentHTML("beforeend", arguments[1])', ROWS, messageRow(`${LINE} 2027`, 'viewer2'));
  await until('the translation of a message that arrives', async () => (await run(count, ANSWER)) === 2);

  await page('popup');
  await until('the popup', () => run('return document.body.innerText.length > 50'));

  await call('POST', '/moz/context', { context: 'chrome' });
  failures.push(...(await run(`return Services.console.getMessageArray().filter((m) => m instanceof Ci.nsIScriptError && !(m.flags & Ci.nsIScriptError.warningFlag)
    && (m.sourceName + m.errorMessage).includes(arguments[0])).map((m) => m.errorMessage + " " + m.sourceName)`, UUID)));
  console.log(`Firefox ${started.capabilities.browserVersion}: ${tabs} options tabs, popup, 2 messages translated, ${asked} calls to the engine, ${failures.length} uncaught errors`);
} catch (e) {
  failures.push(e.message);
}
if (session) await call('DELETE', '').catch(() => undefined);
for (const f of failures) console.error(`FAIL: ${f}`);
await new Promise((ok) => driver.once('exit', ok).kill());
try {
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
} catch {
  // A file Firefox still holds stays in the temp folder.
}
process.exit(failures.length ? 1 : 0);
