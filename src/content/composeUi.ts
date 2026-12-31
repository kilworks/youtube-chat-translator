/**
 * Compose preview panel, the floating box above the chat composer that shows a
 * live translation of what the user is typing.
 *
 * Positioned `fixed` and tracked to the composer's bounding box so it never
 * mutates Kick's layout (zero layout shift) and never reflows the input. All
 * state transitions keep the previous text on screen until the next one is ready,
 * so the panel never flashes empty while a request is in flight.
 */
import { setWordsWithHandles } from './handle';
import { getLang } from '~/shared/languages';
import { flagEl } from '~/shared/flags';
import { COMPOSE_PANEL_GAP, computePanelGeom, emotesEnNoms, overlayCoversPanel, WRITE_UNANSWERED_MS } from './composeLogic';
import { send } from '~/shared/messages';
import { showToast } from './injector';
import { chatLang, msg } from './msg';

const COMPOSE_ID = 'kt-compose-bar';

export type ComposeUiState =
  | { kind: 'hidden' }
  | { kind: 'loading' }
  | { kind: 'ready'; text: string; provider: string };

export interface ComposeUiHandlers {
  /** User clicked the translation to insert it into the chat box. */
  onInsert: () => void;
}

interface ComposeUi {
  panel: HTMLElement;
  textEl: HTMLElement;
  targetEl: HTMLElement;
  composer: HTMLElement;
  reposition: () => void;
  resizeObs: ResizeObserver | undefined;
}

let ui: ComposeUi | undefined;
/** The language of the message in the preview, which its badge shows. */
let writingIn = '';

/** Read the plain text currently in the composer (textarea/input value or contenteditable text). */
export function readComposerText(el: HTMLElement): string {
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) return el.value;
  // An editor's own zero-width marks, never typed. The joiners (200C, 200D) are real text.
  return readEditable(el).replace(/[\u200B\uFEFF]/g, '');
}

/** Read in YouTube's own script (2026-12-24): only a custom emoji carries this, a standard one is its character in `alt`. */
const CUSTOM_EMOJI = 'img[data-emoji-id]';
/** The channel that owns the emoji YouTube offers everywhere. */
const YOUTUBE_EMOJI_OWNER = 'UCkszU2WH9gy1mb0dV-11UJg/';

/**
 * What YouTube turns back into the emoji when it is pasted. The image holds the bare name: a
 * channel's emoji is typed `:_name:`, YouTube's own `:name:` (seen in live chat data, 2026-12-24).
 */
function shortcut(img: HTMLImageElement): string {
  const name = img.alt.replace(/[\]\s]+/g, '-') || 'emoji';
  if (name.startsWith(':')) return name;
  return img.dataset.emojiId?.startsWith(YOUTUBE_EMOJI_OWNER) ? `:${name}:` : `:_${name}:`;
}

function readEditable(el: HTMLElement): string {
  // innerText preserves line breaks for multi-line messages; textContent collapses them.
  // innerText puts a blank line between an editor's blocks: one line per block,
  // or a two-line message came back from Tab with an empty line inside (measured).
  if (!el.querySelector('img[alt]')) return (el.innerText ?? el.textContent ?? '').replace(/\n\n/g, '\n');
  // An emote drawn in the box is an image innerText skips, so a translation written
  // back would drop it. On Twitch an emote IS its name, so the name is spelled out.
  // A detached clone has no layout, so innerText is gone: the editor's blocks are the lines.
  const clone = el.cloneNode(true) as HTMLElement;
  // A custom emoji (a channel's, or YouTube's own) has a name made of words ("hand-pink-waving"),
  // which the engine would translate: spelled as markup that motsPourMoteur keeps out.
  clone.querySelectorAll<HTMLImageElement>(CUSTOM_EMOJI).forEach((img, i) => img.replaceWith(`[emote:${i}:${shortcut(img)}]`));
  for (const img of clone.querySelectorAll<HTMLImageElement>('img[alt]')) img.replaceWith(img.alt);
  // textContent drops a line break and glues the words around it. The last one of a line only holds it open.
  for (const br of clone.querySelectorAll('br')) if (br.nextSibling) br.replaceWith('\n');
  const lines = clone.querySelectorAll(':scope > [data-slate-node="element"], :scope > p');
  return lines.length ? [...lines].map((p) => p.textContent ?? '').join('\n') : (clone.textContent ?? '');
}

export function mountComposePreview(
  composer: HTMLElement,
  targetLang: string,
  handlers: ComposeUiHandlers,
): void {
  // Re-mount cleanly if the composer node changed (SPA swap).
  if (ui && ui.composer === composer && document.getElementById(COMPOSE_ID)) return;
  unmountComposePreview();
  loadInsertHint();

  const panel = document.createElement('div');
  panel.id = COMPOSE_ID;
  panel.className = 'kt-compose';
  panel.dataset.state = 'hidden';
  panel.lang = chatLang();

  // Read-only badge of the auto-detected output language (the channel's language).
  // No manual picker, the target is detected, not configured.
  const targetEl = document.createElement('span');
  targetEl.className = 'kt-compose-target';
  setTargetBadge(targetEl, targetLang);
  panel.appendChild(targetEl);

  // The translation, the hero of the chip, full width.
  const textEl = document.createElement('span');
  textEl.className = 'kt-compose-text';
  textEl.dir = 'auto'; // render RTL languages (Arabic/Hebrew/Persian) correctly
  // Announced when it changes. The panel is not focusable (it would take the composer's focus), so
  // this is the only way a screen reader learns what Tab is about to insert.
  textEl.setAttribute('role', 'status');
  panel.appendChild(textEl);

  // Subtle insert cue. The whole chip is clickable; this just signals the action.
  const insert = document.createElement('span');
  insert.className = 'kt-compose-insert';
  marquerInsertion(insert);
  panel.appendChild(insert);

  // Clicking the translation inserts it (mousedown, so the composer doesn't lose
  // focus to a real click first, keeps the caret where the user expects).
  panel.addEventListener('mousedown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    // The left button only, which with Ctrl is a Mac's right button.
    if (e.button === 0 && !(e.ctrlKey && isMac())) handlers.onInsert();
  });

  document.body.appendChild(panel);

  const reposition = (): void => {
    if (panel.dataset.state === 'hidden') return; // no layout work while not shown
    positionPanel(panel, composer);
  };

  // Track the composer's box so the panel stays glued to it when the input grows
  // to multiple lines, fires only on a real size change, never on the keystroke path.
  let resizeObs: ResizeObserver | undefined;
  if (typeof ResizeObserver !== 'undefined') {
    resizeObs = new ResizeObserver(reposition);
    resizeObs.observe(composer);
  }

  ui = { panel, textEl, targetEl, composer, reposition, resizeObs };

  window.addEventListener('scroll', reposition, { passive: true, capture: true });
  window.addEventListener('resize', reposition, { passive: true });
  // The on-screen keyboard / pinch-zoom move the visual viewport without firing a
  // window resize, track it so the panel stays put above the keyboard.
  window.visualViewport?.addEventListener('resize', reposition);
  window.visualViewport?.addEventListener('scroll', reposition);
  reposition();
}

function positionPanel(panel: HTMLElement, composer: HTMLElement): void {
  const r = composer.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return; // composer detached / hidden
  // Track the *visual* viewport so the panel rides above the on-screen keyboard
  // (which shrinks visualViewport without touching innerHeight) instead of hiding
  // behind it. Falls back to the layout viewport on desktop.
  const vv = window.visualViewport;
  const keyboardInset = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
  const chip = chipTopAbove(r.top);
  const overlay = findOverlayTopAbove(composer, r, (chip ?? r.top) - COMPOSE_PANEL_GAP - panel.offsetHeight);
  const geom = computePanelGeom(
    { left: r.left, top: r.top, width: r.width },
    { innerWidth: window.innerWidth, innerHeight: window.innerHeight, keyboardInset },
    overlay === undefined ? chip : chip === undefined ? overlay : Math.min(overlay, chip),
  );
  panel.style.left = `${geom.left}px`;
  panel.style.width = `${geom.width}px`;
  panel.style.bottom = `${geom.bottom}px`;
  // The key name beside the glyph gives way first on a narrow column: there it
  // took the width the translation needs (the glyph's title still names it).
  panel.dataset.narrow = String(geom.width < HINT_MIN_WIDTH);
}

/**
 * Our own language chip, in the row just above the composer. The panel sat on
 * the composer's top edge and covered 18 of its 24px: the control that sets
 * this preview's language was out of reach while typing, and the bottom 6px of
 * its outline showed under the panel.
 */
function chipTopAbove(composerTop: number): number | undefined {
  const chip = document.querySelector<HTMLElement>('.kt-chip');
  if (!chip) return undefined;
  const box = chip.getBoundingClientRect();
  if (box.height === 0) return undefined;
  return box.top < composerTop && box.bottom <= composerTop + 8 ? box.top : undefined;
}

// Completion popups over the composer, where Tab completes and our preview must
// not cover. Open = has height. 7TV opens `.floating-container` on Tab
// (RECON/<7tv configs>/compose); BTTV completes inline with no popup. Twitch's own
// list, signed in, is `.autocomplete-match-list` for both `:emote` (314x252) and
// `@mention` (RECON/k01/measure.json).
const SUGGESTION_PANELS = '.autocomplete-match-list, .seventv-autocomplete-list, .floating-container';

export function isSuggestionOpen(): boolean {
  return [...document.querySelectorAll<HTMLElement>(SUGGESTION_PANELS)].some(
    (el) => el.getBoundingClientRect().height > 0,
  );
}

// Overlays Kick pops up over the composer (emote / emoji picker, autocomplete) that
// our panel must not overlap. Selector-light + size-gated so it ignores the small
// toggle buttons and never dodges ordinary chat content.
const OVERLAY_SELECTORS = [
  '[data-testid*="emote" i]',
  '[data-testid*="emoji" i]',
  '[class*="emote-picker" i]',
  '[class*="emoji-picker" i]',
  '[role="dialog"]',
  '[role="listbox"]',
];

/**
 * Viewport-relative top of an overlay that opens *above* the composer, or undefined
 * when none is open, so the panel can sit above the overlay rather than under it.
 */
function findOverlayTopAbove(
  composer: HTMLElement,
  rect: DOMRect,
  panelTop: number,
): number | undefined {
  for (const sel of OVERLAY_SELECTORS) {
    let nodes: NodeListOf<HTMLElement>;
    try {
      nodes = document.querySelectorAll<HTMLElement>(sel);
    } catch {
      continue; // invalid selector, skip
    }
    for (const el of nodes) {
      if (el.id === COMPOSE_ID || el.contains(composer) || composer.contains(el)) continue;
      const box = el.getBoundingClientRect();
      if (box.width < 40 || box.height < 40) continue; // ignore icons / toggle buttons
      if (overlayCoversPanel(box, rect, panelTop)) return box.top;
    }
  }
  return undefined;
}

export function updateComposePreview(state: ComposeUiState): void {
  if (!ui) return;
  const { panel, textEl } = ui;
  switch (state.kind) {
    case 'hidden':
      panel.dataset.state = 'hidden';
      // Once hidden, the text belongs to a message that is gone: the next
      // 'loading' would pulse it under a different message (measured).
      textEl.textContent = '';
      return;
    case 'loading':
      // Keep prior text visible and pulsing while refreshing. On a first
      // translation (no text yet) stay hidden so there's no empty-panel flash.
      panel.dataset.state = textEl.textContent ? 'loading' : 'hidden';
      if (textEl.textContent) ui.reposition();
      return;
    case 'ready':
      // Emotes read as their name, not as the [emote:n:name] markup.
      setWordsWithHandles(textEl, emotesEnNoms(state.text), writingIn);
      if (panel.dataset.state === 'hidden') noteHintShown();
      panel.dataset.state = 'ready';
      ui.reposition();
      return;
  }
}

/**
 * Quelle touche echange ce qu'on a tape contre sa traduction, et ce que le
 * marqueur en dit.
 *
 * Un module et non un parametre de createComposePreview : le panneau est
 * construit une fois et le reglage peut changer sous lui, depuis la page
 * d'options, sans qu'on redessine le chat.
 */
let toucheInsertion: 'tab-and-enter' | 'ctrl-enter' = 'tab-and-enter';

/**
 * Until the reader has inserted a translation once, or seen the panel come up
 * HINT_MAX_SHOWN times, the key is named beside the glyph. Someone who reads
 * the preview and types their own reply never inserts, and kept the hint on
 * every message. Kept in storage.local like the other per-browser memories of
 * this script, never in synced settings: true once done, else the count shown.
 */
const HINT_MAX_SHOWN = 5;
/** Below this panel width the key name is hidden (see positionPanel). */
const HINT_MIN_WIDTH = 300;
let insertHintDone = false;
let insertHintLoaded = false;
let insertHintShown = 0;

function loadInsertHint(): void {
  if (insertHintLoaded) return;
  insertHintLoaded = true;
  try {
    void send({ type: 'hint.get' })
      .then((res) => {
        const v: unknown = res.type === 'hint' ? res.value : undefined;
        if (v === true || (typeof v === 'number' && v >= HINT_MAX_SHOWN)) markInsertHintDone(false);
        else if (typeof v === 'number') insertHintShown = Math.max(insertHintShown, v);
      })
      .catch(() => undefined);
  } catch {
    // No extension context (tests, an orphaned script): keep the hint.
  }
}

/** The panel came up with the hint on it: count it, and retire it after the last one. */
function noteHintShown(): void {
  if (insertHintDone) return;
  if (insertHintShown >= HINT_MAX_SHOWN) {
    markInsertHintDone(true);
    return;
  }
  insertHintShown++;
  try {
    void send({ type: 'hint.set', value: insertHintShown }).catch(() => undefined);
  } catch {
    // Nothing to remember it in: the count starts over on the next page.
  }
}

function markInsertHintDone(persist: boolean): void {
  if (insertHintDone) return;
  insertHintDone = true;
  const el = document.querySelector<HTMLElement>('.kt-compose-insert');
  if (el) marquerInsertion(el);
  if (!persist) return;
  try {
    void send({ type: 'hint.set', value: true }).catch(() => undefined);
  } catch {
    // Same: nothing to remember it in, the hint comes back on the next page.
  }
}

/** The reader inserted a translation: they know the key, drop the hint for good. */
export function noteComposeInserted(): void {
  markInsertHintDone(true);
}

/** Le glyphe de la touche, et l'aide qui la nomme. */
function marquerInsertion(el: HTMLElement): void {
  const tab = toucheInsertion === 'tab-and-enter';
  // U+21E5 est le symbole de tabulation, U+21B5 celui du retour. Aucun des
  // deux n'est un emoji : ils se dessinent avec la police du texte.
  el.textContent = tab ? '\u21e5' : '\u21b5';
  const tip = tab
    ? msg('composeInsertTipTab', 'Insert \u00b7 Tab \u00b7 Esc to dismiss')
    : msg('composeInsertTip', 'Insert \u00b7 Ctrl/Cmd+Enter \u00b7 Esc to dismiss');
  // The key name only, quiet, beside the glyph: the verb is in the tooltip.
  // A green "Tab to insert" at 600 was louder than the translation it sat by.
  if (!insertHintDone) {
    const hint = document.createElement('span');
    hint.className = 'kt-compose-hint';
    // Every catalogue's tooltip names the key (composeUi.hint.test.ts), so no English fallback here.
    hint.textContent = insertKeyName(tip, '');
    el.append(hint);
  }
  el.title = tip;
  // The keys are otherwise a title on a span: a name, so they are read with the preview.
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', tip);
}

/**
 * The key's name as this language writes it ("Strg/Cmd+Eingabe" in German):
 * the middle of the cue's own tooltip, "Insert, <key>, Esc to dismiss" joined
 * by middle dots, so the hint and the tooltip never name two different keys.
 */
export function insertKeyName(tip: string, fallback: string, mac = isMac()): string {
  const parts = tip.split(' \u00b7 ');
  const name = parts.length === 3 && parts[1] ? parts[1] : fallback;
  // "Ctrl/Cmd+Enter" names two keyboards; beside the glyph, only this one's
  // ("Ctrl+Enter", or "Cmd+Enter" on a Mac). The tooltip keeps both.
  return name.replace(/^([^/+]+)\/([^/+]+)\+/, (_, pc: string, apple: string) => `${mac ? apple : pc}+`);
}

function isMac(): boolean {
  try {
    return /Mac|iPhone|iPad/.test(navigator.platform);
  } catch {
    return false;
  }
}

/** Appele au demarrage et a chaque changement de reglages. */
export function setComposeInsertKey(mode: 'tab-and-enter' | 'ctrl-enter'): void {
  toucheInsertion = mode;
  const el = document.querySelector<HTMLElement>('.kt-compose-insert');
  if (el) marquerInsertion(el);
}

/** Update the target badge when the detected channel language (or override) changes. */
export function setComposeTargetLang(lang: string): void {
  if (ui) setTargetBadge(ui.targetEl, lang);
}

function setTargetBadge(el: HTMLElement, lang: string): void {
  writingIn = lang;
  el.replaceChildren(flagEl(lang) ?? lang.toUpperCase().slice(0, 2));
  el.title = msg('composeAutoTip', 'Auto · writing in $LANG$', [
    getLang(lang)?.native ?? lang.toUpperCase(),
  ]);
}

/** The preview was drawn in another interface language: name its parts again, in the one of now. */
export function relabelCompose(): void {
  if (!ui) return;
  ui.panel.lang = chatLang();
  setTargetBadge(ui.targetEl, writingIn);
  setComposeInsertKey(toucheInsertion);
}

export function isComposePreviewMounted(): boolean {
  return ui !== undefined && document.getElementById(COMPOSE_ID) !== null;
}

/** True when a translation is on screen, one being refreshed included (used for keyboard shortcuts). */
export function isComposePreviewVisible(): boolean {
  return ui !== undefined && ui.panel.dataset.state !== 'hidden';
}

/** Toggle a subtle rate-limit indicator on the panel. */
export function setComposeThrottle(on: boolean): void {
  if (ui) ui.panel.dataset.throttled = on ? 'true' : 'false';
}

export function unmountComposePreview(): void {
  if (ui) {
    window.removeEventListener('scroll', ui.reposition, { capture: true } as EventListenerOptions);
    window.removeEventListener('resize', ui.reposition);
    window.visualViewport?.removeEventListener('resize', ui.reposition);
    window.visualViewport?.removeEventListener('scroll', ui.reposition);
    ui.resizeObs?.disconnect();
  }
  document.getElementById(COMPOSE_ID)?.remove();
  ui = undefined;
}

// ─── Writing the translation back into YouTube's message box ──────────────────

/** A write still on its way: the box holds the old words until `done`. */
export interface PendingWrite {
  done: Promise<unknown>;
}

/**
 * Insert `text` into the composer, replacing its current content. Falls back to
 * the clipboard (with a toast) when the editor genuinely doesn't accept the write.
 *
 * Never run against the real box (measured on 2026-12-18, nothing typed). A textarea is written
 * here; an editable block is written in the page world, with a synthetic
 * `beforeinput`/insertText over a full selection as the fallback. Either way the page may
 * refuse, cut or undo the write a frame later, so success is checked async.
 */
export function insertIntoComposer(el: HTMLElement, text: string, mode: 'insert' | 'copy'): PendingWrite | void {
  if (mode === 'copy') {
    copyAndToast(text);
    return;
  }
  try {
    const before = readComposerText(el).trim();

    // Textarea: write via the prototype setter so React's value tracker notices, then fire input.
    if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) {
      el.focus();
      el.select();
      setNativeValue(el, text);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      rescueIfLost(el, before, text);
      return;
    }

    const raw = el.textContent ?? '';
    el.focus();
    // Editable block: written in the page world (background/youtubeWrite). No box
    // reachable there (a browser without world MAIN): the DOM replace.
    // One write at a time: a box left with one on its way (the previous chat's) keeps its words.
    abandonWrite();
    return writeFromPage(el, text, before, raw);
  } catch {
    copyAndToast(text);
  }
}

/** Ends the write on its way, if there is one. */
let endWrite = (): void => undefined;

/** The box was left for another one, or the preview is off: what is on its way to it is neither written nor copied. */
export function abandonWrite(): void {
  endWrite();
  document.querySelector('[data-kt-composer]')?.removeAttribute('data-kt-composer');
}

/**
 * Has the worker write in the page's world, for as long as the box holds what was typed. The mark on
 * the box is the right to write: the page script takes it as it writes, and it is withdrawn here, for
 * good, the moment the text changes or the wait runs out. An answer can then be as late as it likes.
 */
function writeFromPage(el: HTMLElement, text: string, before: string, raw: string): PendingWrite {
  const box = crypto.randomUUID();
  el.dataset.ktComposer = box;
  const unwritten = (): boolean => el.dataset.ktComposer === box;
  const withdraw = (): void => {
    if (unwritten()) delete el.dataset.ktComposer;
  };
  let change = (_end: string): void => undefined;
  const changed = new Promise<string>((ok) => (change = ok));
  endWrite = () => change('changed');
  const changes = new MutationObserver(() => {
    // The mark gone, the words that move are the page script's: its answer follows.
    if (!unwritten() || readComposerText(el).trim() === before) return;
    withdraw();
    change('changed');
  });
  changes.observe(el, { childList: true, characterData: true, subtree: true });

  const answer = send({ type: 'compose.write', text, before: raw, box }).then(
    (r) => (r.type === 'ack' ? 'written' : 'refused'),
    () => 'refused',
  );
  const late = new Promise<string>((ok) => setTimeout(() => ok('late'), WRITE_UNANSWERED_MS));
  const done = Promise.race([answer, late, changed]).then((end) => {
    const still = unwritten();
    withdraw();
    if (end === 'changed' || !el.isConnected) return;
    if (end === 'written') rescueIfLost(el, before, text);
    else if (end === 'late') {
      // Never written, and it never will be: the reader is still owed their translation.
      if (still && text.trim() !== before) copyAndToast(text);
    } else if (still) {
      // No box reachable (a browser without world MAIN), or the insert refused: the DOM replace.
      replaceAll(el, emotesEnNoms(text));
      rescueIfLost(el, before, text);
    } else if (el.textContent !== raw) copyAndToast(text); // refused half way
  });
  void done.finally(() => changes.disconnect());
  return { done };
}

/** Copy the translation when, once the page had a frame to apply it, the box does not hold it. */
function rescueIfLost(el: HTMLElement, before: string, text: string): void {
  const read = (): string => readComposerText(el).trim();
  const applied = isWritten(read(), before, text);
  window.setTimeout(() => {
    const now = read();
    // In the box a moment ago, empty now: the viewer sent it.
    if (applied && !now) return;
    if (!isWritten(now, before, text)) copyAndToast(text);
  }, 180);
}

/**
 * Lenient on purpose: an editor may turn a shortcode or a link into something else, and copying
 * for nothing overwrites the viewer's clipboard. Lost means the box is empty, holds only the
 * start of the translation (a length limit), or still starts with the draft (untouched, typed
 * further, or the translation added after it).
 */
function isWritten(now: string, before: string, translation: string): boolean {
  const text = translation.trim();
  if (now === text || text === before) return true;
  if (text.startsWith(now)) return false;
  return now !== before && (text.startsWith(before) || !now.startsWith(before));
}

// Rich contenteditable: select-all so the translation replaces the typed
// source, then drive a synthetic insertText the editor will apply.
function replaceAll(el: HTMLElement, text: string): void {
  selectAllIn(el);
  el.dispatchEvent(
    new InputEvent('beforeinput', { inputType: 'insertText', data: text, bubbles: true, cancelable: true }),
  );
}

function selectAllIn(el: HTMLElement): void {
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) {
    el.select();
    return;
  }
  const sel = window.getSelection();
  if (!sel) return;
  const range = document.createRange();
  range.selectNodeContents(el);
  sel.removeAllRanges();
  sel.addRange(range);
}

function setNativeValue(el: HTMLTextAreaElement | HTMLInputElement, value: string): void {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const desc = Object.getOwnPropertyDescriptor(proto, 'value');
  if (desc?.set) desc.set.call(el, value);
  else el.value = value;
}

function copyAndToast(translation: string): void {
  const text = emotesEnNoms(translation);
  // Refused: the words themselves, they are in no other place by now.
  void (async () => navigator.clipboard.writeText(text))().then(
    () => showToast(msg('toastCopied', 'Translation copied. Paste it with Ctrl+V.')),
    () => showToast(text),
  );
}
