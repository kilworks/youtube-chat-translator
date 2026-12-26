import {
  buildSyntheticId,
  enclosingMessageRow,
  extractMessageText,
  extractUsername,
  findAllRows,
  findChatContainer,
  isDeletedRow,
  isShown,
  matchesMessageRow,
  pickInjectionTarget,
} from './selectors';
import { followBottom } from './followBottom';
import { markSkipped, removeAllArtifacts } from './injector';
import { DELETED_SELECTOR, TEXT_SELECTOR } from './platform';
import { noteGone, type Gone, type KeptLines } from './kept';
import { rootLogger } from '~/shared/logger';
import { createMetrics } from '~/shared/metrics';

const log = rootLogger.child('observer');
const metrics = createMetrics('content');

export interface DomMessage {
  /** The row element (`div[data-index]`). */
  rowElement: Element;
  /** Container we should append translations into (kept INSIDE the message bubble). */
  injectionTarget: Element;
  id: string;
  text: string;
  usernameGuess: string | undefined;
}

type Callback = (msg: DomMessage) => void;

const PROCESSED_MARK = 'data-kt-id';
const POLL_HIDDEN_MS = 2000;

/**
 * Signe la marque de CETTE instance du script.
 *
 * Une mise a jour de l'extension laisse l'ancien script dans la page, coupe de
 * `chrome.runtime` mais toujours observateur. Son MutationObserver a ete cree
 * le premier, donc il marque chaque nouvelle ligne avant le nouveau script, qui
 * la prenait pour deja traitee : l'onglet ne traduisait plus rien. Les versions
 * deja publiees ecrivent l'id nu ; une marque prefixee par instance ne peut pas
 * leur etre egale.
 */
export const INSTANCE = Math.random().toString(36).slice(2, 8);

/** The stamp inject() puts on a line that holds a translation: without one, nothing may hide the original. */
function dropStaleStamp(target: Node): void {
  if (!(target instanceof Element) || !target.hasAttribute('data-kt-tr')) return;
  for (const child of target.children) if (child.className.toString().startsWith('kt-translation')) return;
  target.removeAttribute('data-kt-tr');
}

export class ChatObserver {
  private listObserver: MutationObserver | undefined;
  private containerWatcher: MutationObserver | undefined;
  private container: Element | undefined;
  /** Outlives a reset or a hidden tab on the same list: read again then, "at the end" is wrong while the translations are out, or once one landed. */
  private followed: { list: Element; stop: () => void } | undefined;
  private pollHandle: ReturnType<typeof setTimeout> | undefined;
  private misses = 0;
  private cb: Callback;
  private running = false;

  /** True while a hidden tab should still be translated: "pause when hidden" is off. */
  private attachWhenHidden: () => boolean;

  /** Deleted lines kept on screen, when the reader asked for it. */
  private kept: KeptLines | undefined;

  /** A row with no new words to read (a lone emote, a deleted line, one read again unchanged). True back: read it as a new message all the same. */
  private onUntold: ((row: Element, deleted: boolean) => boolean | void) | undefined;

  constructor(
    cb: Callback,
    attachWhenHidden: () => boolean = () => false,
    kept?: KeptLines,
    onUntold?: (row: Element, deleted: boolean) => boolean | void,
  ) {
    this.cb = cb;
    this.attachWhenHidden = attachWhenHidden;
    this.kept = kept;
    this.onUntold = onUntold;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.tryAttach();
  }

  /** The tab is hidden: the list is still followed, a translation asked before can land under its last line. */
  pause(): void {
    this.running = false;
    this.detach();
  }

  stop(): void {
    this.pause();
    this.followed?.stop();
    this.followed = undefined;
  }

  reset(): void {
    this.detach();
    if (this.running) this.tryAttach();
  }

  /** Single teardown path: both observers are dropped together or neither is. */
  private detach(): void {
    // A pending poll is part of what is attached: left running, it attaches a
    // second pair of observers beside the next one (two reset() calls while the
    // list is missing, measured: three pairs left connected).
    clearTimeout(this.pollHandle);
    this.pollHandle = undefined;
    this.misses = 0;
    this.listObserver?.disconnect();
    this.listObserver = undefined;
    this.containerWatcher?.disconnect();
    this.containerWatcher = undefined;
    this.container = undefined;
  }

  private tryAttach(): void {
    if (!this.running) return;
    // A tab nobody looks at does not scan the document for a chat that has no rows yet.
    // Unless the reader turned "pause when hidden" off: a chat opened in a background tab then
    // translates without waiting for the tab to be shown.
    if (document.hidden && !this.attachWhenHidden()) {
      this.pollHandle = setTimeout(() => this.tryAttach(), POLL_HIDDEN_MS);
      return;
    }
    const container = findChatContainer(document);
    if (container) {
      if (__KT_METRICS__) metrics.count('dom.attach');
      this.attach(container);
      return;
    }
    // Selector health, the early warning for a Kick redesign. Today the only
    // signal is a toast the user sees once the extension is already broken; this
    // is the same fact, an hour earlier, in a number that can be read on demand.
    if (__KT_METRICS__) metrics.count('dom.container.miss');
    // A chat that stays empty (offline, followers-only) was scanned twice a second for the life of
    // the tab: slow down, 0.5 s for the first 10 s, then 1 s, 2 s and 5 s.
    this.misses += 1;
    const delay = this.misses <= 20 ? 500 : this.misses <= 40 ? 1000 : this.misses <= 60 ? 2000 : 5000;
    this.pollHandle = setTimeout(() => this.tryAttach(), delay);
  }

  private attach(container: Element): void {
    log.debug('attached to', container.tagName, container.className);
    this.container = container;
    if (this.followed?.list !== container) {
      this.followed?.stop();
      this.followed = { list: container, stop: followBottom(container as HTMLElement) };
    }

    // Virtual scrollers recycle DOM nodes: when a row is reused its inner content
    // is REPLACED (a childList mutation on the subtree), or a lone text node is rewritten
    // where it stands (characterData: React writes it through nodeValue). We deliberately do
    // NOT watch attributes across the subtree: on a fast chat, classes changing on hover,
    // focus and animation fire constantly and would thrash the callback for no gain.
    this.listObserver = new MutationObserver((mutations) => {
      const candidates = new Set<Element>();
      const gone: Gone = new Map();
      const added = new Set<Element>();
      for (const mut of mutations) {
        // Only the words of a message: our own translation lives in the row too.
        if (mut.type === 'characterData' && !mut.target.parentElement?.closest(TEXT_SELECTOR)) continue;
        // A translation taken out by the site (the row drawn again)
        // leaves the stamp that hides the original behind: take it off.
        if (mut.removedNodes?.length) {
          dropStaleStamp(mut.target);
          // A line taken off the page from between two others was removed by a moderator
          // (removeChatItemAction): kept, when asked, under the one before.
          if (this.kept?.enabled) noteGone(gone, mut, matchesMessageRow);
        }
        for (const node of mut.addedNodes) {
          if (!(node instanceof Element)) continue;
          if (matchesMessageRow(node)) {
            candidates.add(node);
            added.add(node);
          } else {
            for (const row of findAllRows(node)) candidates.add(row);
          }
        }
        // Upward, for the recycling case the comment above describes. Replacing
        // a row's contents makes the row the mutation TARGET and never an added
        // node, so the loop above walks past it: measured with the extension
        // loaded, eight recycled rows were left untranslated, with no reason on
        // the line and no provider call. Re-processing a row whose text has not
        // changed costs nothing, since `process` returns on the id it already
        // carries, which is what keeps our own insertions from looping.
        // YouTube marks a deleted message with an attribute and leaves its words in place, so that
        // attribute is watched too, and only a row that carries it becomes a candidate.
        if (mut.type === 'attributes' && !(mut.target instanceof Element && mut.target.matches(DELETED_SELECTOR))) continue;
        const row = enclosingMessageRow(mut.target);
        if (row) candidates.add(row);
      }
      for (const row of candidates) this.process(row);
      // Last, once the batch is over: a line moved rather than removed, a chat emptied or the oldest
      // lines trimmed from the top in the same batch keep nothing (keepGone checks).
      if (gone.size) this.kept?.keepGone(gone, matchesMessageRow, pickInjectionTarget, added);
    });
    this.listObserver.observe(container, { childList: true, characterData: true, subtree: true });

    // Detect re-mount of the container (channel switch) at the document level.
    //
    // Removal is one way to lose it, hiding is the other: on a channel switch
    // Kick keeps the previous chat as a hidden copy and never removes it, so a
    // watcher that only checked `document.contains` stayed on a list that would
    // never receive another message. Checked at most twice a second, because
    // reading the layout on every mutation of a fast chat is not free.
    let lastShownCheck = 0;
    this.containerWatcher = new MutationObserver(() => {
      if (!document.contains(container)) {
        log.debug('container removed, rescanning');
        if (__KT_METRICS__) metrics.count('dom.container.remount');
        this.reset();
        return;
      }
      const now = Date.now();
      if (now - lastShownCheck < 500) return;
      lastShownCheck = now;
      if (isShown(container)) return;
      const onScreen = findChatContainer(document);
      if (onScreen && onScreen !== container && isShown(onScreen)) {
        log.debug('container hidden, moving to the one on screen');
        if (__KT_METRICS__) metrics.count('dom.container.hidden');
        this.reset();
      }
    });
    this.containerWatcher.observe(document.body, { childList: true, subtree: true });

    // Last: a line can reset this observer from its callback (room change), which must find both observers to drop.
    for (const row of findAllRows(container)) this.process(row);
  }

  private process(row: Element): void {
    if (__KT_METRICS__) metrics.count('dom.row.seen');
    // Deleted by a moderator, a timeout or a ban: the translation goes too, and the row is
    // never translated again.
    if (isDeletedRow(row)) {
      const target = pickInjectionTarget(row);
      // Kept, when asked, before the translation it shows is taken out. YouTube marks the line
      // where it stands (is-deleted), so the block goes into the line.
      this.kept?.keepHere(row, target, extractUsername(row));
      removeAllArtifacts(target);
      row.setAttribute(PROCESSED_MARK, `${INSTANCE}:deleted`);
      this.onUntold?.(row, true);
      return;
    }
    this.watchDeletion(row);
    const text = extractMessageText(row);
    const prev = row.getAttribute(PROCESSED_MARK);
    if (!text) {
      // The row now holds a message without words: what it kept belonged to the one before.
      if (this.kept?.enabled) this.kept.forget(row, pickInjectionTarget(row));
      if (prev !== null) {
        this.clearLine(row);
        row.removeAttribute(PROCESSED_MARK);
      }
      // A row the observer matched but whose text selector returned nothing. A
      // handful is normal (system lines, emote-only rows). A ratio climbing
      // toward dom.row.seen means the message selectors stopped matching, which
      // is exactly what a Kick markup change looks like from in here.
      if (__KT_METRICS__) metrics.count('dom.row.textEmpty');
      this.onUntold?.(row, false);
      return;
    }
    const username = extractUsername(row) ?? '';
    if (__KT_METRICS__ && !username) metrics.count('dom.row.noUsername');
    const id = buildSyntheticId(row, username, text);

    // If the row already carries our id mark AND it matches, we already processed it.
    const mark = `${INSTANCE}:${id}`;
    // No mark is a row drawn in a new node, another mark a row that now holds another message:
    // both are delivered, even with a text seen before.
    if (prev === mark) {
      // Read before a pause, which forgets every line: known again, or its deletion would keep nothing.
      this.kept?.rememberAgain(row, text, username);
      // Its emotes are not in the mark: one drawn after the words may be blocked. Hidden for one that
      // is gone, the same words were never translated: they go as a new message.
      if (this.onUntold?.(row, false) === true) {
        this.cb({ rowElement: row, injectionTarget: pickInjectionTarget(row), id, text, usernameGuess: username || undefined });
      }
      return;
    }
    if (prev !== null) this.clearLine(row);
    row.setAttribute(PROCESSED_MARK, mark);
    const target = pickInjectionTarget(row);
    this.kept?.remember(row, target, text, username);

    this.cb({
      rowElement: row,
      injectionTarget: target,
      id,
      text,
      usernameGuess: username || undefined,
    });
  }

  /** Takes off what the previous message of this row left: the pipeline leaves it on a line it skips. */
  private clearLine(row: Element): void {
    const target = pickInjectionTarget(row);
    removeAllArtifacts(target);
    markSkipped(target, '');
    // Hidden by the pipeline for a blocked word; a notice never reaches it to be shown again.
    (row as HTMLElement).style.display = '';
  }

  /**
   * YouTube marks a deleted message with an attribute on the row (DELETED_SELECTOR): the
   * row is watched for it, not the whole subtree.
   * Observing a node again with the same options changes nothing, so every pass may call this.
   */
  private watchDeletion(row: Element): void {
    const o = this.listObserver;
    if (!o) return;
    const opts = { attributes: true, attributeFilter: ['is-deleted'] };
    o.observe(row, opts);
  }
}
