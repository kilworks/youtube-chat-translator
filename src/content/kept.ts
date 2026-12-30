/**
 * Messages deleted by a moderator, kept on screen when the reader asks for it
 * (setting `keepDeleted`, off by default).
 *
 * Comes from the source common to every site's extension (shared.sha256). The site's own
 * observer says when a line it handed on was deleted; this module remembers what
 * that line said and draws what is kept. Nothing of the site's markup is copied:
 * the block is built from text alone (textContent), so a deleted line cannot
 * bring a link, an image or a script back with it.
 *
 * Two cases, because sites delete in two ways:
 * - the line is marked or emptied where it stands: the block goes into that
 *   line (`keepHere`);
 * - the line is taken off the page: the block, with the author's name, goes
 *   under the previous line still there (`keepGone`). A line taken from the top
 *   of the list (the site trimming its oldest lines), from its bottom (a list
 *   that only draws what is in view, unless `newestLast`) or from a list left
 *   empty (chat cleared) keeps nothing: it has no line left on one of its sides.
 *
 * Only lines read while the option was on are remembered: a line deleted
 * before it was read, or before the page was opened, has nothing to show.
 */
import { setChatWords } from './bidi';
import { chatLang, msg } from './msg';

export const KEPT_CLASS = 'kt-kept';
const KEPT_ATTR = 'data-kt-kept';
/** Who said it: only the block of a line that left the page shows a name. */
const USER_ATTR = 'data-kt-kept-by';
type Kind = 'here' | 'gone';

/** Our own translation in a line, whatever the display style, or the one it kept once deleted. The badges carry no `dir`. */
const TRANSLATION_WORDS = '.kt-kept[data-kt-kept="here"] > .kt-kept-tr, .kt-translation > [dir], .kt-translation-inline > [dir], .kt-translation-replace > [dir]';

interface Line {
  text: string;
  user: string;
}

/** The block drawn for a row, for a translation still on its way when the line was deleted. */
const drawn = new WeakMap<Element, HTMLElement>();

export class KeptLines {
  private on = false;
  private lines = new WeakMap<Element, Line>();

  /** `newestLast`: the site only takes a line off the bottom of its list to delete it, never because it is out of view. */
  constructor(private readonly newestLast = false) {}

  get enabled(): boolean {
    return this.on;
  }

  /** Turned off, every kept block under `root` goes and nothing is remembered any more. */
  setEnabled(on: boolean, root: ParentNode = document): void {
    if (this.on === on) return;
    this.on = on;
    if (on) return;
    this.lines = new WeakMap();
    removeKept(root);
  }

  /** A line read again, unchanged: a pause forgot it. The row is still its own, so what hangs under it stays. */
  rememberAgain(row: Element, text: string, user: string): void {
    if (this.on && !this.lines.has(row)) this.lines.set(row, { text, user });
  }

  /**
   * A line handed on for translation. Nothing is held while the option is off.
   * A row written again (the same words back, or a recycled row carrying another
   * message) loses the block of what it used to say.
   */
  remember(row: Element, target: Element, text: string, user: string): void {
    if (!this.on) return;
    const was = this.lines.get(row);
    clear(target, 'here');
    // A row not known yet may be a recycled one read while the option was off: what hangs under it is not its own.
    if (!was || was.text !== text || was.user !== user) clear(target, 'gone');
    this.lines.set(row, { text, user });
  }

  /** The row now carries a message without words: what it kept belonged to the one before. */
  forget(row: Element, target: Element): void {
    // A row that never had words was not recycled, so what hangs under it stays.
    if (!this.lines.delete(row)) return;
    clear(target, 'here');
    clear(target, 'gone');
  }

  /**
   * The line was deleted where it stands. Called before anything takes our
   * translation out of it, so the translation can still be read. `user`, when the
   * site still shows it, must be the author remembered. True when the line has its
   * block.
   */
  keepHere(row: Element, target: Element, user?: string): boolean {
    const line = this.lines.get(row);
    if (!line) return false;
    // Forgotten for good: the row may already hold the block of its line before.
    if (user && user !== line.user) {
      this.forget(row, target);
      return false;
    }
    if (has(target, 'here')) return true;
    // For good too, or it would come back once its row is shown again. What hangs under it is not its own.
    if (hidden(row)) {
      this.lines.delete(row);
      return false;
    }
    target.insertBefore(block(row, line, 'here'), firstKept(target));
    return true;
  }

  /**
   * Lines left the page. Called once the site's batch of changes is over, with
   * what `noteGone` wrote down as each went. A line is drawn only if it is still
   * off the page (not moved), has a line left on both sides once the others of the
   * batch are skipped (not a list trimmed or emptied), and was not drawn again in
   * a new row. `targetOf` is where a line takes its translation, `added` the rows
   * the batch put on the page.
   */
  keepGone(gone: Gone, isRow: (el: Element) => boolean, targetOf: (row: Element) => Element, added: ReadonlySet<Element> = new Set()): void {
    if (!this.on) return;
    const left = new Map(gone);
    const keep = (row: Element, at: Neighbours): void => {
      if (!left.delete(row)) return;
      // The one before goes first, so that a ban reads in the order it was said.
      const before = at.prev && gone.get(at.prev as Element);
      if (before) keep(at.prev as Element, before);
      if (row.isConnected) return;
      const prev = stillThere(at, 'prev', gone);
      const next = stillThere(at, 'next', gone);
      if (!prev || !isRow(prev)) return;
      if (!this.newestLast && (!next || !isRow(next))) return;
      const line = this.lines.get(row);
      const again = line && this.sameLine(line, prev, next, added);
      const target = targetOf(again ?? shownNear(prev, isRow));
      // What hung under the line, read first: it was said after it.
      const hung = Array.from(row.querySelectorAll(`.${KEPT_CLASS}[${KEPT_ATTR}="gone"]`));
      if (line && !again && !hidden(row)) target.appendChild(block(row, line, 'gone'));
      target.append(...hung);
      this.lines.delete(row);
    };
    for (const [row, at] of gone) keep(row, at);
  }

  /** The row between `prev` and `next`, or `added` by the batch right beside them, that says `line` again: the site drew it anew. */
  private sameLine(line: Line, prev: Element, next: Element | null, added: ReadonlySet<Element>): Element | undefined {
    let from: Element | null = prev;
    while (from && added.has(from)) from = from.previousElementSibling;
    let to = next;
    while (to && added.has(to)) to = to.nextElementSibling;
    for (let el = from ? from.nextElementSibling : prev.parentElement?.firstElementChild; el && el !== to; el = el.nextElementSibling) {
      const other = this.lines.get(el);
      if (other?.text === line.text && other.user === line.user) return el;
    }
    return undefined;
  }
}

/** `row`, or the nearest line no filter hides, above it first: a block under a hidden line could not be seen. */
function shownNear(row: Element, isRow: (el: Element) => boolean): Element {
  for (const side of ['previousElementSibling', 'nextElementSibling'] as const) {
    for (let el: Element | null = row; el && isRow(el); el = el[side]) if (!hidden(el)) return el;
  }
  return row;
}

/** `row` was just hidden for its own words: what hangs under it is others', and moves to a line that is shown. */
export function moveKept(row: Element, isRow: (el: Element) => boolean, targetOf: (row: Element) => Element): void {
  const hung = Array.from(row.querySelectorAll(`.${KEPT_CLASS}[${KEPT_ATTR}="gone"]`));
  const host = hung.length ? shownNear(row, isRow) : row;
  if (!hidden(host)) targetOf(host).append(...hung);
}

/** What a removed row sat between when it went. */
interface Neighbours {
  prev: Node | null;
  next: Node | null;
}

/** The rows taken off in one batch of changes, each with what it sat between. */
export type Gone = Map<Element, Neighbours>;

/** Writes down the rows a change took off the page, for `keepGone` once the batch is over. */
export function noteGone(gone: Gone, rec: MutationRecord, isRow: (el: Element) => boolean): void {
  for (const node of rec.removedNodes) {
    if (node instanceof Element && isRow(node)) gone.set(node, { prev: rec.previousSibling, next: rec.nextSibling });
  }
}

/** The nearest line on one side that is still on the page, past those that left in the same batch. */
function stillThere(at: Neighbours, side: 'prev' | 'next', gone: Gone): Element | null {
  let node = at[side];
  // Bounded: a row taken off twice in a batch could name a neighbour that names it back.
  for (let i = 0; i <= gone.size && node instanceof Element; i++) {
    if (node.isConnected) return node;
    node = gone.get(node)?.[side] ?? null;
  }
  return null;
}

/** Our own lines go before the kept ones, or a late translation would read as that of the deleted line. */
export function firstKept(target: Element): Element | null {
  for (const child of target.children) if (child.classList.contains(KEPT_CLASS)) return child;
  return null;
}

/** A translation that came back after its line was deleted. `text` is what was sent: the row may be on another line by now. */
export function translateKept(row: Element, text: string, translation: string, lang: string): void {
  const el = drawn.get(row);
  if (!el || translation === text || el.querySelector('.kt-kept-tr')) return;
  if (el.querySelector('.kt-kept-text')?.textContent === text) el.appendChild(part('kt-kept-tr', translation, lang));
}

/** Every kept block under `root`. */
export function removeKept(root: ParentNode): void {
  for (const el of Array.from(root.querySelectorAll(`.${KEPT_CLASS}`))) el.remove();
}

/** Hides each kept block whose words or author the reader blocks, and shows again those they no longer do. */
export function filterKept(root: ParentNode, blocked: (text: string, user: string) => boolean): void {
  for (const el of root.querySelectorAll<HTMLElement>(`.${KEPT_CLASS}`)) {
    el.style.display = blocked(el.querySelector('.kt-kept-text')?.textContent ?? '', el.getAttribute(USER_ATTR) ?? '') ? 'none' : '';
  }
}

/** The reader reads another language: the kept translations go, the messages stay. */
export function dropKeptTranslations(root: ParentNode): void {
  for (const el of Array.from(root.querySelectorAll('.kt-kept-tr'))) el.remove();
}

/** The interface changed language: the label of each kept block is written again. */
export function relabelKept(root: ParentNode): void {
  for (const el of root.querySelectorAll<HTMLElement>('.kt-kept-mark')) {
    el.lang = chatLang();
    el.textContent = deletedLabel();
  }
}

function deletedLabel(): string {
  return msg('keptDeleted', 'Deleted');
}

/** A line the reader's filters hide (a blocked keyword or user) is not brought back by its deletion. */
function hidden(row: Element): boolean {
  return (row as HTMLElement).style?.display === 'none';
}

/** The translation drawn on a line, and the language it says it is in. */
function translationIn(row: Element): { words: string; lang: string } {
  const el = row.querySelector(TRANSLATION_WORDS);
  return { words: el?.textContent?.trim() ?? '', lang: el?.getAttribute('lang') ?? '' };
}

function has(target: Element, kind: Kind): boolean {
  for (const child of target.children) if (child.getAttribute(KEPT_ATTR) === kind) return true;
  return false;
}

function clear(target: Element, kind: Kind): void {
  for (const child of Array.from(target.children)) if (child.getAttribute(KEPT_ATTR) === kind) child.remove();
}

/** `wordsIn` is for chat words: their language, or '' when nothing says it. */
function part(className: string, text: string, wordsIn?: string): HTMLElement {
  const el = document.createElement('span');
  el.className = className;
  if (wordsIn !== undefined) setChatWords(el, text, wordsIn);
  else el.textContent = text;
  return el;
}

function block(row: Element, line: Line, kind: Kind): HTMLElement {
  const translation = translationIn(row);
  const el = document.createElement('div');
  el.className = KEPT_CLASS;
  el.setAttribute(KEPT_ATTR, kind);
  if (line.user) el.setAttribute(USER_ATTR, line.user);
  const mark = el.appendChild(part('kt-kept-mark', deletedLabel()));
  mark.lang = chatLang();
  if (kind === 'gone' && line.user) el.appendChild(part('kt-kept-user', line.user));
  el.appendChild(part('kt-kept-text', line.text, ''));
  if (translation.words && translation.words !== line.text) el.appendChild(part('kt-kept-tr', translation.words, translation.lang));
  // Drawn again, or elsewhere, while a filter hides it: filterKept only sees the blocks already there.
  const before = drawn.get(row);
  if (before && hidden(before) && before.querySelector('.kt-kept-text')?.textContent === line.text) el.style.display = 'none';
  drawn.set(row, el);
  return el;
}
