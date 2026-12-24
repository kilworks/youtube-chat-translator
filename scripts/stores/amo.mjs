/**
 * addons.mozilla.org API v5: the same release as the browser walk in SKILL.md,
 * without a browser.
 *
 *   node scripts/stores/amo.mjs status
 *   node scripts/stores/amo.mjs release <firefox.zip> <source.zip> <amo-notes.json>
 *   node scripts/stores/amo.mjs create <firefox.zip> <source.zip> <amo-notes.json> <amo-listing.json>
 *   node scripts/stores/amo.mjs listing <amo-listing.json>
 *
 * `release` uploads the package, waits for validation, creates the version
 * with its source archive, then sets the release notes and reviewer notes.
 * `listing` sets the name, summary and description in every locale of the JSON.
 * Both JSON files come from payloads.mjs.
 *
 * Reads, outside the repository:
 *   ~/.config/youtube-chat-translator/amo-api.json   {"issuer": "...", "secret": "..."} (AMO_API_KEY overrides the path)
 * and AMO_SLUG, the listing's slug, which has no default until the add-on exists.
 * The secret and the tokens are never printed.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { endpoint } from './endpoint.mjs';
import { sisterListing } from './sisters.mjs';

const SLUG = process.env.AMO_SLUG;
const KEY_FILE = process.env.AMO_API_KEY ?? path.join(os.homedir(), '.config', 'youtube-chat-translator', 'amo-api.json');
const API = endpoint('AMO_API', 'https://addons.mozilla.org/api/v5');
// Sent with every version: without it AMO keeps the previous version's licence.
const LICENCE = {
  name: { 'en-US': 'MIT + NO CLAUDE License (MITNC-1.0)' },
  text: { 'en-US': fs.readFileSync(new URL('../../LICENSE', import.meta.url), 'utf8') },
};

const die = (msg) => {
  console.error('amo: ' + msg);
  process.exit(1);
};

// AMO allows five minutes at most; a fresh token per request stays well inside.
function auth() {
  if (!fs.existsSync(KEY_FILE)) die(`cle d API absente : ${KEY_FILE}`);
  const { issuer, secret } = JSON.parse(fs.readFileSync(KEY_FILE, 'utf8'));
  if (!issuer || !secret) die(`${KEY_FILE} doit contenir issuer et secret`);
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ iss: issuer, jti: crypto.randomUUID(), iat: now, exp: now + 60 })}`;
  return `JWT ${unsigned}.${crypto.createHmac('sha256', secret).update(unsigned).digest('base64url')}`;
}

async function call(method, url, body, quiet = false) {
  const headers = { Authorization: auth() };
  if (body && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(body);
  }
  let r = await fetch(url, { method, headers, body });
  // AMO throttles bursts and says when to come back: wait that long, then
  // retry, a few times at most, with a fresh token since the old one is short.
  for (let tries = 0; r.status === 429 && tries < 5; tries++) {
    const wait = Number((await r.text()).match(/available in (\d+)/)?.[1] ?? 30) + 1;
    console.log(`${method} ${url.replace(API, '')} -> 429, waiting ${wait}s`);
    await new Promise((ok) => setTimeout(ok, wait * 1000));
    headers.Authorization = auth();
    r = await fetch(url, { method, headers, body });
  }
  const text = await r.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text.slice(0, 500) };
  }
  if (!quiet || !r.ok) console.log(`${method} ${url.replace(API, '')} -> ${r.status}`);
  if (!r.ok) {
    console.log(JSON.stringify(json, null, 2).slice(0, 3000));
    process.exit(1);
  }
  return json;
}

// The devhub forms say en-us, the API wants en-US.
const apiLocale = (l) => l.replace(/-([a-z]+)$/, (_, r) => '-' + r.toUpperCase());
const localised = (o) => Object.fromEntries(Object.entries(o).map(([l, t]) => [apiLocale(l), t]));
const file = (p) => {
  if (!p || !fs.existsSync(p)) die(`fichier introuvable : ${p ?? '(aucun)'}`);
  return new Blob([fs.readFileSync(p)]);
};

if (!SLUG) die('AMO_SLUG absent : le slug de la fiche Firefox de ce produit, jamais celui de Kick ou de Twitch');
const [cmd, ...args] = process.argv.slice(2);
if (sisterListing(SLUG)) die('AMO_SLUG est la fiche d une extension soeur (' + sisterListing(SLUG) + '), refuse');
const addon = `${API}/addons/addon/${SLUG}`;

if (cmd === 'previews') {
  // previews <dir> <previews.json>: replace the listing's screenshots. The new
  // images go up first, in order, with their captions; the old ones are
  // deleted only once all of them are in, so a failure never leaves the page
  // without screenshots. previews.json maps each file name to its captions.
  const [dir, spec] = args;
  if (!dir || !spec) die('usage: amo.mjs previews <dir> <previews.json>');
  const captions = JSON.parse(fs.readFileSync(spec, 'utf8'));
  const before = (await call('GET', `${addon}/`, undefined, true)).previews ?? [];
  const added = [];
  let position = 1;
  for (const [name, caption] of Object.entries(captions)) {
    const fd = new FormData();
    fd.append('image', file(path.join(dir, name)), name);
    fd.append('position', String(position++));
    const p = await call('POST', `${addon}/previews/`, fd);
    await call('PATCH', `${addon}/previews/${p.id}/`, { caption: localised(caption) }, true);
    added.push(p.id);
  }
  for (const p of before) await call('DELETE', `${addon}/previews/${p.id}/`, undefined, true);
  const after = (await call('GET', `${addon}/`, undefined, true)).previews ?? [];
  console.log(`previews: ${before.length} removed, ${added.length} added, ${after.length} on the page`);
  if (after.length !== added.length || !added.every((id) => after.some((p) => p.id === id))) die('the page does not hold exactly the new previews');
} else if (cmd === 'status') {
  const a = await call('GET', `${addon}/`);
  const v = a.current_version ?? {};
  console.log(JSON.stringify({ current: v.version, file: v.file?.status, status: a.status }, null, 2));
} else if (cmd === 'release' || cmd === 'create') {
  // create <firefox.zip> <source.zip> <amo-notes.json> <amo-listing.json>: the first version
  // of an add-on that does not exist yet. AMO creates the add-on and its version in one call;
  // the source archive and the notes go on the version afterwards, as in `release`.
  const [zip, source, notesFile, listingFile] = args;
  const pkg = file(zip);
  const src = file(source);
  const { notes, rev } = JSON.parse(fs.readFileSync(notesFile ?? die('amo-notes.json manquant'), 'utf8'));

  const fd = new FormData();
  fd.set('upload', pkg, path.basename(zip));
  fd.set('channel', 'listed');
  let up = await call('POST', `${API}/addons/upload/`, fd);
  for (let i = 0; !up.processed && i < 60; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    up = await call('GET', `${API}/addons/upload/${up.uuid}/`, undefined, true);
  }
  if (!up.processed) die('validation toujours en cours apres 5 minutes');
  const v = up.validation ?? {};
  console.log(`validation : ${v.errors ?? '?'} erreur(s), ${v.warnings ?? '?'} avertissement(s), version ${up.version}`);
  if (!up.valid) die('le paquet ne passe pas la validation');

  let version;
  if (cmd === 'create') {
    const { name, summary } = JSON.parse(fs.readFileSync(listingFile ?? die('amo-listing.json manquant'), 'utf8'));
    const created = await call('POST', `${API}/addons/addon/`, {
      slug: SLUG,
      categories: ['social-communication'],
      name: localised(name),
      summary: localised(summary),
      version: { upload: up.uuid, custom_license: LICENCE },
    });
    console.log(`add-on cree : ${created.slug}, id ${created.id}`);
    version = created.current_version ?? created.latest_unlisted_version ?? (await call('GET', `${addon}/versions/`, undefined, true)).results?.[0];
    const sf = new FormData();
    sf.set('source', src, path.basename(source));
    await call('PATCH', `${addon}/versions/${version.id}/`, sf);
  } else {
    const vf = new FormData();
    vf.set('upload', up.uuid);
    vf.set('source', src, path.basename(source));
    version = await call('POST', `${addon}/versions/`, vf);
  }
  await call('PATCH', `${addon}/versions/${version.id}/`, { release_notes: localised(notes), approval_notes: rev, custom_license: LICENCE });
  const after = await call('GET', `${addon}/versions/${version.id}/`, undefined, true);
  console.log(JSON.stringify({
    version: after.version,
    file: after.file?.status,
    source: Boolean(after.source),
    release_notes: Object.keys(after.release_notes ?? {}).length,
  }, null, 2));
} else if (cmd === 'notes') {
  // notes <amo-notes.json>: release and reviewer notes on the add-on's latest version.
  const { notes, rev } = JSON.parse(fs.readFileSync(args[0] ?? die('amo-notes.json manquant'), 'utf8'));
  const latest = (await call('GET', `${addon}/versions/?filter=all_with_unlisted`, undefined, true)).results?.[0] ?? die('aucune version');
  await call('PATCH', `${addon}/versions/${latest.id}/`, { release_notes: localised(notes), approval_notes: rev });
  const after = await call('GET', `${addon}/versions/${latest.id}/`, undefined, true);
  console.log(JSON.stringify({ version: after.version, release_notes: Object.keys(after.release_notes ?? {}).length, source: Boolean(after.source) }));
} else if (cmd === 'listing') {
  const { name, summary, description } = JSON.parse(fs.readFileSync(args[0] ?? die('amo-listing.json manquant'), 'utf8'));
  const sent = localised(summary);
  await call('PATCH', `${addon}/`, { name: localised(name), summary: sent, description: localised(description) });
  // Without `lang`, translated fields come back as {locale: text}: compare them all.
  // AMO serves descriptions with URLs turned into outgoing links, even with
  // wrap_outgoing_links=false, renders "1." lines as an <ol> (numbers and line
  // breaks gone) and drops the zero-width non-joiner Persian writes, so the
  // markup, numbering, ZWNJ and whitespace are set aside before comparing.
  const flat = (s) => s.replace(/^\d+\.\s+/gm, '').replace(/[\s‌]+/g, '');
  const plain = (s) => (s ?? '').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  const a = await call('GET', `${addon}/`, undefined, true);
  const same = Object.keys(sent).filter((l) =>
    a.name?.[l] === localised(name)[l] && a.summary?.[l]?.replace(/‌/g, '') === sent[l].replace(/‌/g, '') && flat(plain(a.description?.[l])) === flat(localised(description)[l]));
  console.log(`fiche : ${same.length}/${Object.keys(sent).length} locales relues identiques`);
  if (same.length !== Object.keys(sent).length) die(`differentes : ${Object.keys(sent).filter((l) => !same.includes(l)).join(' ')}`);
} else {
  console.error('usage: amo.mjs status | release <firefox.zip> <source.zip> <amo-notes.json> | listing <amo-listing.json>');
  process.exit(2);
}
