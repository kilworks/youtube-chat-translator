/**
 * DOM drift gate: does every selector of the platform layer still find what it is for, in the
 * latest snapshot of a real YouTube live?
 *
 *   npx tsx scripts/dom-drift.ts [RECON dir, default .agent/RECON] [--fresh]
 *
 * Reads `live/dom.html` and `live/measure.json`, written by `test/e2e/youtube_live.py`, and asks
 * the real functions of src/content/selectors.ts for a list holding rows, then each row's text,
 * author and injection target. `--fresh` also fails a snapshot that was not taken today. No
 * snapshot fails too: a gate that read nothing must not pass. Exit 1 on any failure.
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { Window } from 'happy-dom';

const args = process.argv.slice(2);
const dir = path.join(args.find((a) => !a.startsWith('--')) ?? '.agent/RECON', 'live');
const today = new Date().toISOString().slice(0, 10);
const file = path.join(dir, 'dom.html');
const measured = path.join(dir, 'measure.json');
const date = existsSync(measured) ? (JSON.parse(readFileSync(measured, 'utf8')) as { date?: string }).date : undefined;

const miss: string[] = [];
if (!existsSync(file)) miss.push(`no snapshot at ${file}`);
else if (args.includes('--fresh') && date !== today) miss.push(`snapshot dated ${date ?? 'never'}, not ${today}`);
else {
  const win = new Window();
  Object.assign(globalThis, { document: win.document, Node: win.Node, Element: win.Element, HTMLElement: win.HTMLElement });
  const sel = await import('../src/content/selectors');
  win.document.body.innerHTML = readFileSync(file, 'utf8');
  const list = sel.findChatContainer(win.document as unknown as Document);
  const rows = list ? sel.findAllRows(list) : [];
  const spoken = rows.filter((r) => sel.extractMessageText(r));
  // A masked name reads as '': the author was found. Only undefined means it was not.
  const authors = spoken.filter((r) => sel.extractUsername(r) !== undefined).length;
  const targets = spoken.filter((r) => sel.pickInjectionTarget(r) !== r).length;
  if (!list) miss.push('no list');
  if (spoken.length < 3) miss.push(`${spoken.length} rows with text out of ${rows.length}`);
  if (authors < spoken.length * 0.9) miss.push(`author on ${authors}/${spoken.length}`);
  if (targets < spoken.length * 0.9) miss.push(`injection target on ${targets}/${spoken.length}`);
  console.info(`rows ${rows.length}, text ${spoken.length}, author ${authors}, target ${targets}, taken ${date ?? 'never'}`);
  await win.happyDOM.close();
}
console.info(miss.length ? `FAIL ${miss.join(', ')}` : 'ok');
process.exit(miss.length ? 1 : 0);
