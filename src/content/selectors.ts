/**
 * Chat DOM access, built on the platform layer (`./platform`). The function names are the
 * ones the Kick code used, so observer, pipeline and injector did not have to change; what
 * they find is YouTube's live chat, described in `platform/youtube.ts`.
 *
 * YouTube appends rows to a plain list and drops the oldest: a row node is never filled with
 * another message (recon 2026-12-18).
 */
import {
  CHAT_PANEL_SELECTOR as PANEL,
  COMPOSE_SELECTORS as COMPOSERS,
  DELETED_SELECTOR,
  EMOTE_SELECTOR,
  EMOTE_TYPED_ATTR,
  INJECTION_TARGETS,
  isReplayPage,
  LIST_SELECTORS,
  NOTICE_TEXT,
  REPLAY_ROW_SELECTOR,
  ROW_SELECTOR,
  TEXT_SELECTOR,
  USERNAME_ATTRS,
  USERNAME_SELECTORS,
} from './platform';
import { asRead } from '~/shared/normalize';

export const SELECTORS = {
  containers: LIST_SELECTORS,
  messageRows: [ROW_SELECTOR],
} as const;

export const COMPOSE_SELECTORS = COMPOSERS;

/** Find the chat composer element, or null when not present (e.g. not on a channel page). */
export function findComposer(root: ParentNode = document): HTMLElement | null {
  const el = pickFirst(root, COMPOSE_SELECTORS);
  return el instanceof HTMLElement ? el : null;
}

export function pickFirst(root: ParentNode, list: readonly string[]): Element | null {
  for (const sel of list) {
    try {
      const found = root.querySelector(sel);
      if (found) return found;
    } catch {
      /* invalid selector, ignore */
    }
  }
  return null;
}

/**
 * The chat list: the first candidate that actually holds message rows.
 *
 * Returns null while no candidate holds a row yet (chat still empty), so the caller keeps
 * polling rather than binding to the wrong element for good. A list on screen wins over
 * one that is not: a page may keep a list it no longer shows.
 */
export function findChatContainer(root: ParentNode = document): Element | null {
  let hidden: Element | null = null;
  for (const sel of SELECTORS.containers) {
    let nodes: NodeListOf<Element>;
    try {
      nodes = root.querySelectorAll(sel);
    } catch {
      continue; // invalid selector, ignore
    }
    for (const el of nodes) {
      if (!el.querySelector(ROW_SELECTOR)) continue;
      if (isShown(el)) return el;
      hidden ??= el;
    }
  }
  return hidden;
}

/**
 * Laid out on screen: `display: none` on it or any ancestor leaves no box.
 *
 * `checkVisibility` answers from computed style alone; `getClientRects` forces layout on
 * a dirty page. Browsers without it (Firefox before 106) keep the box count.
 */
export function isShown(el: Element): boolean {
  const v = el as Element & { checkVisibility?: () => boolean };
  if (typeof v.checkVisibility === 'function') return v.checkVisibility();
  return el.getClientRects().length > 0;
}

/** The message row a mutation happened inside, if any. */
export function enclosingMessageRow(node: Node): Element | undefined {
  const el = node instanceof Element ? node : node.parentElement;
  return el?.closest(ROW_SELECTOR) ?? undefined;
}

export function findAllRows(container: ParentNode): Element[] {
  return Array.from(container.querySelectorAll(ROW_SELECTOR));
}

/**
 * The chat panel on screen: the one holding rows, else the one with a box, else the first.
 */
export function findChatPanel(root: ParentNode = document): Element | null {
  const panels = Array.from(root.querySelectorAll(CHAT_PANEL_SELECTOR));
  const hasRows = (p: Element) => p.querySelector(ROW_SELECTOR) !== null;
  return (
    panels.find((p) => hasRows(p) && isShown(p)) ??
    panels.find(hasRows) ??
    panels.find((p) => p.getBoundingClientRect().height > 0) ??
    panels[0] ??
    null
  );
}

export const CHAT_PANEL_SELECTOR = PANEL;

/** A row whose message was deleted by a moderator, a timeout or a ban. */
export function isDeletedRow(row: Element): boolean {
  return row.matches(DELETED_SELECTOR) || row.querySelector(DELETED_SELECTOR) !== null;
}

/** A line of a recorded chat played back: a clip loops, and its lines come back as the same message. */
export const isReplayRow = (row: Element): boolean => isReplayPage() || row.matches(REPLAY_ROW_SELECTOR);

export function matchesMessageRow(el: Element): boolean {
  return el instanceof HTMLElement && el.matches(ROW_SELECTOR);
}

/**
 * The text of a fragment, each image read as a space. YouTube draws an emoji as an `<img>`
 * between two runs of text, and textContent glued the words on either side into one.
 */
function textWithImageGaps(el: Element): string {
  let out = '';
  // 3 is Node.TEXT_NODE and 1 Node.ELEMENT_NODE, written as numbers: scripts/dom-drift.ts runs
  // this file under Node.js, where no DOM global such as NodeFilter exists.
  for (const n of Array.from(el.childNodes)) {
    if (n.nodeType === 3) out += n.textContent ?? '';
    else if (n.nodeType === 1) out += (n as Element).localName === 'img' ? ' ' : textWithImageGaps(n as Element);
  }
  return out;
}

/**
 * The message body as text: fragments, mentions and links, without the username, badges,
 * timestamp, separator or emote images. Nothing inside our own artifacts is read. Empty for a
 * notice of the site, which is nobody speaking.
 */
export function extractMessageText(row: Element): string {
  const all = Array.from(row.querySelectorAll<HTMLElement>(TEXT_SELECTOR));
  const matched = new Set<Element>(all);
  // Walks from each fragment up to the row, not to the document root: `closest` on a
  // miss, the usual case, climbed the site's whole DOM twice per fragment.
  // A class token starting with kt- is ours; YouTube's classes never start so. A fragment inside another one is read through its parent.
  const parts = all.filter((el) => {
    for (let p: Element | null = el; p; p = p.parentElement) {
      if (p !== el && matched.has(p)) return false;
      const c = p.getAttribute('class');
      if (c && (c.startsWith('kt-') || c.includes(' kt-'))) return false;
      if (p === row) break;
    }
    return true;
  });
  const text = asRead(parts.map(textWithImageGaps).join(' '));
  return NOTICE_TEXT.test(text) ? '' : text;
}

/**
 * The emoji of the message, by name: "stayhome" and, as it is typed, ":stayhome:". A standard one
 * is its character and nothing else, or the word "fire" would hide every 🔥.
 */
export function extractEmoteNames(row: Element): string[] {
  return Array.from(row.querySelectorAll(EMOTE_SELECTOR))
    .flatMap((img) => {
      const name = img.getAttribute('alt')?.trim() ?? '';
      return /\p{L}/u.test(name) ? [name, img.getAttribute(EMOTE_TYPED_ATTR)?.trim() ?? ''] : [name];
    })
    .filter(Boolean);
}

/** The author as the row shows them, capitals included, without the at sign nor the badges drawn beside it. */
export function extractDisplayName(row: Element): string | undefined {
  for (const sel of USERNAME_SELECTORS) {
    const el = row.querySelector(sel);
    if (!el) continue;
    const own = Array.from(el.childNodes)
      .filter((n) => n.nodeType === Node.TEXT_NODE)
      .map((n) => n.textContent ?? '')
      .join('')
      .trim()
      .replace(/^@/, '');
    if (own) return own;
  }
  return undefined;
}

/**
 * The author of a row: the text of `#author-name` itself, without the badges YouTube nests in it.
 * Names are handles (`@name`, 2026-12-18): read without the `@`, lowercased.
 */
export function extractUsername(row: Element): string | undefined {
  for (const attr of USERNAME_ATTRS) {
    const v = row.getAttribute(attr)?.trim();
    if (v) return v.toLowerCase();
  }
  return extractDisplayName(row)?.toLowerCase();
}

/** Where a translation goes: inside the message's own container, or the row itself. */
export function pickInjectionTarget(row: Element): Element {
  for (const sel of INJECTION_TARGETS) {
    const t = row.querySelector(sel);
    if (t) return t;
  }
  return row;
}

const rowSerial = new WeakMap<Element, number>();
let nextSerial = 0;

/**
 * An id for the row: a serial per node, plus a hash of author and text. YouTube rows do carry
 * their own id attribute; the node serial needs none and a node is never refilled.
 */
export function buildSyntheticId(row: Element, username: string, text: string): string {
  const seed = `${username}::${text}`;
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = (h * 31 + seed.charCodeAt(i)) | 0;
  }
  const hash = (h >>> 0).toString(36);
  let serial = rowSerial.get(row);
  if (serial === undefined) {
    serial = nextSerial++;
    rowSerial.set(row, serial);
  }
  return `n${serial}_h${hash}`;
}
