#!/usr/bin/env node
// Files kept byte for byte identical in Kick Chat Translator and Twitch Chat Translator.
//
//   node scripts/sister.mjs check <sister checkout>   exit 1 if any listed file differs or is missing
//   node scripts/sister.mjs copy <sister checkout>    write this repository's version into the sister
//
// The list is sister.txt, which lists itself. A fix to a listed file is made once and copied, and a
// file that has to differ between the two platforms leaves the list in both repositories.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const [mode, sister] = process.argv.slice(2);
if (!['check', 'copy'].includes(mode) || !sister || !existsSync(join(sister, 'package.json'))) {
  console.error('usage: node scripts/sister.mjs check|copy <path to the other extension>');
  process.exit(2);
}

const files = readFileSync('sister.txt', 'utf8')
  .split('\n')
  .map((l) => l.trim())
  .filter((l) => l && !l.startsWith('#'));
const read = (p) => (existsSync(p) ? readFileSync(p) : null);

let off = 0;
for (const f of files) {
  const here = read(f);
  const there = read(join(sister, f));
  if (here && there && here.equals(there)) continue;
  off += 1;
  if (mode === 'copy' && here) {
    mkdirSync(dirname(join(sister, f)), { recursive: true });
    writeFileSync(join(sister, f), here);
    console.log(`copied  ${f}`);
  } else {
    console.log(`${!here ? 'missing here ' : !there ? 'missing there' : 'differs      '} ${f}`);
  }
}
console.log(`${files.length - off}/${files.length} shared files identical`);
if (mode === 'check' && off > 0) process.exit(1);
