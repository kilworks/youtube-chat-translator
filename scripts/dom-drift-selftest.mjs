/**
 * Checks scripts/dom-drift.ts without a browser: a snapshot built from the recon's own rows is
 * green, and each thing YouTube could change turns it red by name. No snapshot, or one dated
 * before today under --fresh, is red too.
 *
 *   node scripts/dom-drift-selftest.mjs
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { youtubeChat, messageRow, roomMessage } from '../test/e2e/youtube-dom.mjs';

const run = (recon, ...flags) =>
  spawnSync('npx', ['tsx', 'scripts/dom-drift.ts', recon, ...flags], { encoding: 'utf8', shell: process.platform === 'win32' });

const dir = mkdtempSync(path.join(tmpdir(), 'drift-'));
const snapshot = (name, html, date = new Date().toISOString().slice(0, 10)) => {
  const d = path.join(dir, name);
  mkdirSync(path.join(d, 'live'), { recursive: true });
  writeFileSync(path.join(d, 'live', 'dom.html'), html);
  writeFileSync(path.join(d, 'live', 'measure.json'), JSON.stringify({ date }));
  return d;
};

try {
  const good = youtubeChat(
    roomMessage('欢迎来到直播间') + ['九万', '主播好', '这把稳了', '太慢了吧'].map((t, i) => messageRow(t, i % 2 ? 'Y*****' : '观众甲')).join(''),
  );
  let r = run(snapshot('good', good), '--fresh');
  assert.equal(r.status, 0, r.stdout + r.stderr);

  const red = (name, html, what, date) => {
    r = run(snapshot(name, html, date), '--fresh');
    assert.equal(r.status, 1, `${name} stayed green: ${r.stdout}`);
    assert.match(r.stdout, what, name);
  };
  red('stale', good, /snapshot dated 2000-01-01/, '2000-01-01');
  red('list', good.replaceAll('webcast-chatroom___list', 'x1'), /no list/);
  red('text', good.replaceAll('webcast-chatroom___content-with-emoji-text', 'x2'), /0 rows with text/);
  red('author', good.replaceAll('：', ''), /author on 0\/4/);
  red('target', good.replaceAll('webcast-chatroom___item-wrapper', 'x3'), /injection target on 0\/4/);

  const empty = path.join(dir, 'empty');
  mkdirSync(empty);
  r = run(empty);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /no snapshot/);
  console.log('dom-drift selftest ok (7)');
} finally {
  rmSync(dir, { recursive: true, force: true });
}
