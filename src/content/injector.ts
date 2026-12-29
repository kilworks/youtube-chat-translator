import { setWordsWithHandles, withoutHandles } from './handle';
import injectCss from './inject.css?inline';
import type { TranslationResult } from '~/shared/types';
import type { Settings } from '~/shared/settings';
import { getLang, resolveBrowserLang } from '~/shared/languages';
import { flagEl } from '~/shared/flags';
import {
  makeLangMenu,
  fillLangMenu,
  focusLangMenu,
  placeLangMenu,
} from './langMenu';
import { CHAT_PANEL_SELECTOR, findChatPanel } from './selectors';
import { firstKept } from './kept';
import { barNews, onBarNews } from './barNews';
import { chatDir, chatLang, msg } from './msg';
import { EXT_NAME } from '~/shared/constants';
import { channelBlockedBy } from './filters';
import { currentChannel } from './platform';
import { openReport } from './report';
import type { ReportLine } from '~/shared/report';
import { DISCORD_REPORT_URL } from '~/shared/constants';

const STYLE_ID = 'kt-inject-style';
const TRANS_CLASS = 'kt-translation';
const TRANS_INLINE_CLASS = 'kt-translation-inline';
const TRANS_REPLACE_CLASS = 'kt-translation-replace';
const LOADING_CLASS = 'kt-loading';
const ERROR_CLASS = 'kt-error';
const HOVER_CLASS = 'kt-hover-armed';
// Every class we add under a chat line. Cleanup walks this list, so a display
// style whose class is missing here would stack a copy per re-translation.
const ARTIFACT_CLASSES = [
  TRANS_CLASS,
  TRANS_INLINE_CLASS,
  TRANS_REPLACE_CLASS,
  LOADING_CLASS,
  ERROR_CLASS,
  HOVER_CLASS,
];
/**
 * Matches a line this extension has already dealt with, whatever the outcome:
 * translated, still in flight, or given up on.
 *
 * DERIVED from ARTIFACT_CLASSES on purpose, never hand listed. Three separate
 * callers have now picked a subset of that list and forgotten a class: the
 * compact style at item 34, the bar lookups at item 73, and the error marker
 * here, which handed every failed line back to the engine on each scroll pause.
 * Deriving takes the choice away from the caller.
 */
export const HANDLED_SELECTOR = ARTIFACT_CLASSES.map((c) => `.${c}`).join(', ');

/** #7, Show a temporary toast at bottom-right (auto-fades after 3s). */
export function showToast(message: string): void {
  // Don't spam toasts, max 1 visible at a time.
  const existing = document.querySelector('.kt-toast');
  if (existing) existing.remove();
  const el = document.createElement('div');
  el.className = 'kt-toast';
  el.setAttribute('role', 'status');
  // The direction goes on the sentence, so "Ctrl+V" stays where it was written. On the notice it
  // would flip its inset too, and send it across the page from the chat.
  const text = document.createElement('div');
  text.dir = chatDir();
  text.lang = chatLang();
  text.textContent = message;
  el.appendChild(text);
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

/** #8, Copy translation text to clipboard on click. */
function attachCopyHandler(el: HTMLElement, text: string): void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    void navigator.clipboard.writeText(text).then(() => {
      clearTimeout(timer);
      el.style.opacity = '0.4';
      // Nothing else sets it inline. Read before dimming, a second click found it already dimmed, for good.
      timer = setTimeout(() => (el.style.opacity = ''), 300);
    });
  });
}

/**
 * Cursor dwell before a line is sent off to be translated.
 *
 * The row is the target now, and a row is a big target: a pointer travelling
 * from the video to the message box crosses every line on the way. Waiting a
 * moment is the difference between "I stopped on this line" and "I passed over
 * it", and this style exists to spend less.
 */
const HOVER_DWELL_MS = 180;

/**
 * #2, Arm a line to translate itself when the pointer rests on it.
 *
 * This used to append a green "Hover to translate" under every message, and
 * that is what it cost, measured in a real browser against an untouched row:
 * 31.4px became 50.6px, +61%, and a 420px window went from 13 messages to 8.
 * The style whose entire purpose is to spend less was the most expensive one on
 * screen, and it charged that on lines nobody had asked to translate.
 *
 * Nothing is drawn now. The row itself is the target, and the marker left
 * behind carries no text and no box: it exists so the "already dealt with"
 * sweep can see the line, which is a bookkeeping job, not a label.
 */
export function armHoverTranslate(target: Element, onHover: () => void): void {
  // Children walked rather than queried. A ":scope >" selector matched nothing
  // in the DOM the unit suite ran on before happy-dom 20, so a guard written that
  // way was correct in a browser and invisible to every test: this one armed the
  // same row twice and the suite had no way to say so.
  if ([...target.children].some((c) => c.classList.contains(HOVER_CLASS))) return;
  // A recycled row re-armed for its next message drops the previous pair first:
  // only a completed hover used to take them off, so they piled up per recycle.
  hoverDisarm.get(target)?.();
  const mark = document.createElement('span');
  mark.className = HOVER_CLASS;
  target.appendChild(mark);

  let timer: ReturnType<typeof setTimeout> | undefined;
  const cancel = (): void => {
    if (timer) clearTimeout(timer);
    timer = undefined;
  };
  const disarm = (): void => {
    cancel();
    target.removeEventListener('mouseenter', enter);
    target.removeEventListener('mouseleave', cancel);
    hoverDisarm.delete(target);
  };
  const fire = (): void => {
    // The listener sits on the row, which Kick's virtual scroller recycles, so
    // it can outlive the message it was armed for. The marker cannot: any path
    // that re-processes the line takes it out. Its absence is what says this
    // closure is stale, and firing anyway would put the previous message's
    // translation on somebody else's line.
    disarm();
    if (!mark.isConnected) return;
    mark.remove();
    onHover();
  };
  const enter = (): void => {
    cancel();
    timer = setTimeout(fire, HOVER_DWELL_MS);
  };

  target.addEventListener('mouseenter', enter);
  target.addEventListener('mouseleave', cancel);
  hoverDisarm.set(target, disarm);
}

/** How to take an armed row's listeners off, so re-arming never stacks a second pair. */
const hoverDisarm = new WeakMap<Element, () => void>();

export function ensureStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = injectCss;
  document.documentElement.appendChild(style);
}

/**
 * Stamp the document with the scheme the chat is actually painted in.
 *
 * The injected UI used to switch on `prefers-color-scheme`, which is the OS
 * setting and has nothing to do with Kick: a user on a light desktop reading a
 * dark chat got the light palette, `rgba(20,25,35,.88)` text, on Kick's dark
 * ground, which is unreadable. Kick owns its own theme, so the ground is what
 * gets asked.
 *
 * Measured rather than read off a class name, because Kick's class names churn
 * and a stale one would silently pin the wrong palette.
 *
 * Returns the scheme so a caller can log or test it.
 */
export function applyChatScheme(
  root: Element | null = document.body,
  force: 'auto' | 'dark' | 'light' = 'auto',
): 'light' | 'dark' {
  // Le forcage court-circuite la mesure, il ne la corrige pas : un lecteur qui
  // fige le theme le veut fige, y compris quand le site change le sien sous lui.
  const scheme =
    force !== 'auto'
      ? force
      : (detectScheme(root) ?? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'));
  document.documentElement.setAttribute('data-kt-scheme', scheme);
  return scheme;
}

/** First opaque background walking up from `el`, as a light/dark verdict. */
function detectScheme(el: Element | null): 'light' | 'dark' | null {
  for (let n: Element | null = el; n; n = n.parentElement) {
    const rgba = parseRgb(getComputedStyle(n).backgroundColor);
    // Anything translucent lets the ground below show through, so it does not
    // decide on its own, keep climbing until something actually paints.
    if (rgba && rgba[3] >= 0.9) return luminance(rgba) > 0.4 ? 'light' : 'dark';
  }
  return null;
}

function parseRgb(v: string): [number, number, number, number] | null {
  const m = v.match(/[\d.]+/g);
  if (!m || m.length < 3) return null;
  return [Number(m[0]), Number(m[1]), Number(m[2]), m[3] === undefined ? 1 : Number(m[3])];
}

function luminance([r, g, b]: [number, number, number, number]): number {
  const f = (c: number) => {
    const x = c / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

/**
 * `showOriginal` off, hide Kick's own message text and leave only ours.
 *
 * One class on the document root, then a CSS rule that only bites on lines
 * already carrying a translation. Nothing is written per row, so the virtual
 * scroller recycling a line can never leave it hidden with nothing to read.
 */
export function applyShowOriginal(showOriginal: boolean): void {
  document.documentElement.classList.toggle('kt-hide-original', !showOriginal);
}

/**
 * `displayStyle`, stamped on the document root while it is `replace`.
 *
 * Only the stylesheet reads it: the rule that hides Kick's text under a
 * replacing translation is scoped to it, so on every other style that
 * `div:has()` rule matches nothing and the browser stops re-checking it on
 * each chat mutation. See the comment above the rule in inject.css.
 */
export function applyDisplayStyle(style: string): void {
  if (style === 'replace') document.documentElement.setAttribute('data-kt-display', 'replace');
  else document.documentElement.removeAttribute('data-kt-display');
}

/** The faces `translatedFont` can name, minus 'inherit', which is the absence. */
const FACES: Record<string, string> = {
  system: 'var(--kt-tr-face-system)',
  serif: 'var(--kt-tr-face-serif)',
  mono: 'var(--kt-tr-face-mono)',
  readable: 'var(--kt-tr-face-readable)',
};

/**
 * How the reader wants the translated line to read.
 *
 * Three custom properties on the document root, the same shape as the scheme
 * stamp above, and the stylesheet reads them with a fallback equal to the value
 * it used to carry. A profile that has never opened the section therefore
 * renders exactly what it rendered before, which is also why 'inherit' REMOVES
 * the face rather than writing a value: the rule's own `inherit` fallback is
 * Kick's face, and writing it out would freeze it against a future change.
 *
 * Nothing is written per row. The chat recycles its lines, and a setting
 * stamped on a row would survive into the next message that lands there.
 */
export function applyTypography(s: {
  translatedFontScale: number;
  translatedLineHeight: number;
  translatedFont: string;
  translatedDensity?: string;
}): void {
  const style = document.documentElement.style;
  style.setProperty('--kt-tr-scale', String(s.translatedFontScale));
  style.setProperty('--kt-tr-leading', String(s.translatedLineHeight));
  const face = FACES[s.translatedFont];
  if (face) style.setProperty('--kt-tr-font', face);
  else style.removeProperty('--kt-tr-font');
  // La densite passe par un attribut et non par trois proprietes : les trois
  // marges bougent ensemble, et la feuille est le bon endroit pour dire de
  // combien. Absente ou inconnue, la valeur n'est pas ecrite et la regle de
  // base, qui est 'normal', s'applique.
  const d = s.translatedDensity;
  if (d === 'compact' || d === 'roomy') {
    document.documentElement.setAttribute('data-kt-density', d);
  } else {
    document.documentElement.removeAttribute('data-kt-density');
  }
}

/**
 * L'accent, pose en attribut sur la racine.
 *
 * Un attribut et non des proprietes : les quatre triplets d'un accent doivent
 * changer ENSEMBLE, et theme.css les tient par paires sombre/clair mesurees.
 * Les poser un par un depuis ici serait recopier ces mesures dans du TypeScript
 * ou personne ne les relirait.
 */
export function applyAccent(accent: string): void {
  if (accent && accent !== 'kick') document.documentElement.setAttribute('data-kt-accent', accent);
  else document.documentElement.removeAttribute('data-kt-accent');
}

/**
 * Say why a line was left alone, in its tooltip.
 *
 * A `title` costs nothing until the pointer stops on it, so this stays on
 * permanently rather than hiding behind the debug setting.
 *
 * An empty reason CLEARS the tooltip, and every message must call this, because
 * the chat recycles its lines: a row that carried a reason and is reused for a
 * message that does translate would otherwise explain the wrong message.
 */
export function markSkipped(targetEl: Element, reason: string): void {
  if (!reason) {
    targetEl.removeAttribute('title');
    return;
  }
  targetEl.setAttribute('title', msg('skipPrefix', 'Not translated: $REASON$', [reason]));
}

export function removeAllArtifacts(targetEl: Element): void {
  for (const child of [...targetEl.children]) {
    if (ARTIFACT_CLASSES.some((c) => child.classList.contains(c))) child.remove();
  }
}

export function showLoading(targetEl: Element): void {
  // Children walked rather than queried, for the same reason armHoverTranslate
  // does: a ":scope >" selector matched nothing in the DOM the unit suite ran on
  // before happy-dom 20, so the guard was right in a browser and untestable.
  for (const child of targetEl.children) {
    if (child.classList.contains(LOADING_CLASS)) return;
  }
  const span = document.createElement('span');
  span.className = LOADING_CLASS;
  span.textContent = ' …';
  targetEl.insertBefore(span, firstKept(targetEl));
}

export function showError(targetEl: Element, text: string, onRetry?: () => void): void {
  removeAllArtifacts(targetEl);
  const span = document.createElement('span');
  span.className = ERROR_CLASS;
  span.textContent = text;
  // Without this the line is indistinguishable from one that was never
  // translated, and there is nothing left to click to ask again.
  if (onRetry) span.appendChild(makeRetry(onRetry));
  targetEl.insertBefore(span, firstKept(targetEl));
}

export function inject(
  targetEl: Element,
  result: TranslationResult,
  settings: Settings,
  onRetry?: () => void,
  /** The chat line as written. With it the reader can report the translation. */
  original?: string,
): void {
  removeAllArtifacts(targetEl);
  // An unknown source has no badge: cut to two letters, `auto` read as Australia.
  const flag = settings.showSourceBadge && result.detectedLang !== 'auto' ? result.detectedLang : '';
  const provider = settings.showProviderBadge ? result.provider : '';

  const style = settings.displayStyle;
  // `replace` used to be compact inline under another name: same span, same
  // place, italic instead of upright, and the original left standing right
  // beside it. Measured, it rendered the same 9 messages at the same 44.1px as
  // `inline`, a fourth entry in the picker that changed nothing. It now takes
  // the message's place: the stylesheet hides the line's own text tokens
  // whenever this class is present, so the setting no longer needs a second
  // opinion from `showOriginal`.
  const replace = style === 'replace';
  // The hide rule is scoped to this stamp (see applyDisplayStyle). index.ts
  // sets it from the settings, and a line drawn in this style sets it too, so a
  // caller that draws a replace line without going through index.ts, as the
  // chat-live gate does, still gets the original hidden. Read first: an
  // attribute write on the root per line is a mutation every observer sees.
  if (replace && document.documentElement.getAttribute('data-kt-display') !== 'replace') {
    applyDisplayStyle('replace');
  }
  const inline = style === 'inline';
  const el = document.createElement(inline || replace ? 'span' : 'div');
  el.className = replace ? TRANS_REPLACE_CLASS : inline ? TRANS_INLINE_CLASS : TRANS_CLASS;
  const target = settings.targetLang === 'auto' ? resolveBrowserLang() : settings.targetLang;
  el.appendChild(withBadges(result.translatedText, target, flag, provider, result.detectedLang));
  if (onRetry) el.appendChild(makeRetry(onRetry));
  if (original) {
    el.appendChild(
      makeReport({
        original,
        translated: result.translatedText,
        from: result.detectedLang,
        to: settings.targetLang === 'auto' ? resolveBrowserLang() : settings.targetLang,
        provider: result.provider,
      }),
    );
  }
  // #8, Click-to-copy translation.
  attachCopyHandler(el as HTMLElement, result.translatedText);
  targetEl.insertBefore(el, firstKept(targetEl));
  // The stylesheet's hide-original rules look for this stamp, see inject.css. Written once: an
  // attribute write is a mutation every observer sees.
  if (!targetEl.hasAttribute('data-kt-tr')) targetEl.setAttribute('data-kt-tr', '');
}

/** Le badge de langue d'une ligne : le drapeau dessine, ou les deux lettres d'une langue qui n'en a pas. */
function badgeLangue(code: string): HTMLElement {
  const el = document.createElement('span');
  el.className = 'kt-src-flag';
  el.append(flagEl(code) ?? code.toUpperCase().slice(0, 2));
  return el;
}

function withBadges(text: string, lang: string, flag: string, provider: string, detectedLang?: string): DocumentFragment {
  const frag = document.createDocumentFragment();
  if (flag) {
    const f = badgeLangue(flag);
    if (detectedLang) {
      f.title = msg('flagFrom', 'from $LANG$', [
        getLang(detectedLang)?.native ?? detectedLang.toUpperCase(),
      ]);
    }
    frag.appendChild(f);
  }
  const t = document.createElement('span');
  setWordsWithHandles(t, text, lang);
  frag.appendChild(t);
  if (provider) {
    const p = document.createElement('span');
    p.className = 'kt-provider';
    p.textContent = provider;
    frag.appendChild(p);
  }
  return frag;
}

/**
 * The retry control on a failed line.
 *
 * Measured before this was fixed: `opacity: 0` at rest, no `tabindex`, never
 * reached in six tab presses, and on a touch device `(hover: hover)` is false
 * so it stayed at zero opacity forever. It announced itself as a button in the
 * accessibility tree while obeying nothing but a mouse hover.
 *
 * Its 7.9x11 box is left alone deliberately: WCAG 2.5.8 exempts a target that
 * sits inline in a block of text, which is exactly where this one lives, and
 * inflating it to 24px would push every failed chat line taller - the defect
 * this same session just removed twice.
 */
function makeRetry(onRetry: () => void): HTMLElement {
  return lineButton('kt-retry', String.fromCharCode(0x27f3), msg('retryTip', 'Re-translate, ignoring the cache'), onRetry);
}

/** Same look and same rules as the retry control, beside it. */
function makeReport(line: ReportLine): HTMLElement {
  return lineButton('kt-retry kt-report', String.fromCharCode(0x2691), msg('reportTip', 'Report this translation'), () =>
    openReport({ ...line, ...withoutHandles(line.original, line.translated) }),
  );
}

function lineButton(className: string, glyph: string, title: string, run: () => void): HTMLElement {
  const btn = document.createElement('span');
  btn.className = className;
  btn.textContent = glyph;
  btn.title = title;
  btn.setAttribute('role', 'button');
  btn.tabIndex = 0;
  const fire = (e: Event): void => {
    e.preventDefault();
    e.stopPropagation();
    run();
  };
  btn.addEventListener('click', fire);
  // A span with role=button gets none of a button's keyboard behaviour, so
  // both activation keys have to be written out. Space is prevented as well,
  // or the chat scrolls under the user instead.
  btn.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') fire(e);
  });
  return btn;
}

// ─── Floating bar pinned at top of the chat panel ────────────────────────────

const FLOAT_ID = 'kt-floating-bar';
const FLOAT_LANG_MENU_ID = 'kt-float-lang-menu';

/**
 * The bar, resolved through the panel that is actually on screen.
 *
 * Kick leaves a SECOND chat panel carrying the same id, hidden behind a
 * suspense placeholder its renderer never removed, and it comes first in
 * document order. A document-wide lookup therefore answers about the wrong copy
 * the moment that one exists, which is exactly what buried the bar before the
 * mount was fixed. Same resolver as the mount, deliberately not a second
 * mechanism.
 */
/**
 * The bar this script mounted last, kept so the per-message updates below do
 * not have to look for it.
 *
 * `findChatPanel` tells the panel on screen from the hidden copy by asking for
 * its boxes, and asking for boxes right after a translation was written into a
 * row forces the browser to lay the page out there and then. The counter and
 * the provider tooltip did that on every translated line, twice: measured on
 * the offline chat at 20 messages a second, it was 450 ms of the script's
 * 670 ms and one forced layout per line.
 *
 * The bar mounted last is the live one by construction, since `mountBar` only
 * mounts into the panel on screen. When Kick hides that panel on a channel
 * switch, the bar guard in index.ts mounts a new one within half a second and
 * this reference follows it; until then an update lands on a bar nobody sees,
 * which is what a miss already did.
 */
let liveBar: HTMLElement | null = null;
/** Takes the mounted bar's outside-click listener off the document. */
let detachLangOutside: (() => void) | undefined;

function findBar(): HTMLElement | null {
  if (liveBar?.isConnected) return liveBar;
  liveBar = findChatPanel()?.querySelector<HTMLElement>(`#${FLOAT_ID}`) ?? null;
  return liveBar;
}

/** Each bar's own painter for its language button, so an update redraws it the one way the mount does. */
const langPainters = new WeakMap<HTMLElement, (code: string) => void>();
/** Latest favourite languages per mounted bar, kept fresh by updateFloatingBar. */
const langFavorites = new WeakMap<HTMLElement, string[]>();

export interface FloatingBarHandlers {
  onToggle: (enabled: boolean) => void;
  /** Reading language picked on the bar, so the two most used settings need no page. */
  onTargetLang: (code: string) => void;
  onOpenOptions: () => void;
  /** Invoked from a real click (user gesture) so on-device models can download. */
  onEnableLocal: () => void;
  /** The stats question, answered under the bar. Chrome asked it only in the popup, which few open. */
  onUsageAnswer?: (share: boolean) => void;
  /** The invitation to report wrong translations was shown: once, whatever the answer. */
  onHelpAsked?: () => void;
}

/** Lines translated on this page before the stats question shows: by then the reader has seen what it counts. */
const USAGE_ASK_AFTER = 20;
const USAGE_ASK_ID = 'kt-usage-ask';
/** Set while the question is open (Firefox asks in its install prompt, so never there). */
let usageAnswer: ((share: boolean) => void) | undefined;

/** The stats question was on this page: the bar can be remounted with the count already past the next one. */
let usageAskShown = false;

function showUsageAsk(bar: HTMLElement): void {
  if (document.getElementById(USAGE_ASK_ID)) return;
  usageAskShown = true;
  const ask = document.createElement('section');
  ask.id = USAGE_ASK_ID;
  ask.className = 'kt-ask';
  ask.dir = chatDir();
  ask.lang = chatLang();
  const title = document.createElement('strong');
  title.textContent = msg('usageAskTitle', 'Help improve $NAME$?', [EXT_NAME]);
  ask.setAttribute('aria-label', title.textContent);
  const text = document.createElement('p');
  text.textContent = msg(
    'usageAskBody',
    'Once a day, anonymous counts: engines used, errors, speed. Never your messages, names or channels.',
  );
  // Same weight for both answers, as in the popup: a filled "Share" pushed toward yes.
  const row = document.createElement('div');
  row.className = 'kt-ask-row';
  for (const [share, name] of [
    [true, msg('usageAskShare', 'Share')],
    [false, msg('usageAskNo', 'No thanks')],
  ] as const) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = name;
    b.addEventListener('click', (e) => {
      // A page script can call click(): only the reader's own click answers.
      if (!e.isTrusted || !usageAnswer) return;
      e.stopPropagation();
      const answer = usageAnswer;
      usageAnswer = undefined;
      ask.remove();
      answer(share);
    });
    row.appendChild(b);
  }
  ask.append(title, text, row);
  bar.after(ask);
}

/** Ten times the stats question: a reader who stayed that long has met a wrong line. */
const HELP_ASK_AFTER = 200;
const HELP_ASK_ID = 'kt-help-ask';
let helpAsked: (() => void) | undefined;

function showHelpAsk(bar: HTMLElement): void {
  helpAsked?.();
  helpAsked = undefined;
  const ask = document.createElement('section');
  ask.id = HELP_ASK_ID;
  ask.className = 'kt-ask';
  ask.dir = chatDir();
  ask.lang = chatLang();
  const title = document.createElement('strong');
  title.textContent = msg('helpAskTitle', 'Seen a wrong translation?');
  ask.setAttribute('aria-label', title.textContent);
  const text = document.createElement('p');
  text.textContent = msg('helpAskBody', 'Point at the line and press ⚑ to report it on our Discord. Reports like these fix the slang.');
  const row = document.createElement('div');
  row.className = 'kt-ask-row';
  for (const [open, name] of [
    [true, msg('helpAskGo', 'Open Discord')],
    [false, msg('usageAskNo', 'No thanks')],
  ] as const) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = name;
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      ask.remove();
      if (open) window.open(DISCORD_REPORT_URL, '_blank', 'noopener');
    });
    row.appendChild(b);
  }
  ask.append(title, text, row);
  bar.after(ask);
}

export type LocalChipState =
  | { kind: 'hidden' }
  | { kind: 'download'; label: string }
  | { kind: 'downloading'; pct: number }
  | { kind: 'ready' };

export function mountFloatingBar(container: Element, settings: Settings, h: FloatingBarHandlers, waiting = false, offAll = false): void {
  const host = container.closest(CHAT_PANEL_SELECTOR) ?? container;
  if (host.querySelector(`#${FLOAT_ID}`)) return;
  // The panel and the outside-click listener of the bar this one replaces live
  // outside that bar, so they stayed when the page dropped it: one more of each per
  // remount, measured 11 panels after 10.
  detachLangOutside?.();
  for (const stale of document.querySelectorAll(`#${FLOAT_LANG_MENU_ID}`)) stale.remove();

  const bar = document.createElement('div');
  bar.id = FLOAT_ID;
  liveBar = bar;
  bar.className = 'kt-float';

  const dot = document.createElement('span');
  dot.className = 'kt-float-dot';
  bar.appendChild(dot);

  const label = document.createElement('span');
  label.className = 'kt-float-label';
  // Pause and resume change this text in place: say so to a screen reader.
  label.setAttribute('role', 'status');
  bar.appendChild(label);

  // The reading language, on the bar. Changing it used to mean opening a page.
  //
  // This was a native <select> with 43 options. Measured on a live channel, its
  // dropdown covered 845 of the chat panel's 890 pixels: a native list is drawn
  // by the system, outside the document, where no max-height and no stylesheet
  // reach it. The panel it opens now is the extension's own, bounded to six
  // rows, filterable, and it shows the favourites as flag tiles so the three or
  // four languages someone actually switches between are one click away.
  const langHost = document.createElement('div');
  langHost.className = 'kt-float-lang-host';

  const langPick = document.createElement('button');
  langPick.type = 'button';
  langPick.className = 'kt-float-lang';
  langPick.setAttribute('aria-haspopup', 'listbox');
  langPick.setAttribute('aria-expanded', 'false');

  const langMenu = makeLangMenu(FLOAT_LANG_MENU_ID);
  // The bar sits at the top of the chat, so the panel opens downward.
  langMenu.classList.add('kt-lang-panel-below');

  const paintLang = (code: string): void => {
    langPick.textContent = '';
    // LA DIRECTION, A L'ECRAN. Cette barre traduit le chat qu'on RECOIT, la
    // puce du bas traduit ce qu'on ECRIT, et rien ne le disait : le sens ne
    // vivait que dans des `title` que personne ne survole. Une fleche
    // descendante ici, montante sur la puce, et les deux cessent de se
    // ressembler. Verticale, donc elle ne ment pas en interface arabe.
    const dir = document.createElement('span');
    dir.className = 'kt-float-dir';
    dir.textContent = '\u2193';
    dir.setAttribute('aria-hidden', 'true');
    langPick.appendChild(dir);
    const flag = flagEl(code);
    if (flag) langPick.appendChild(flag);
    const tag = document.createElement('span');
    tag.className = 'kt-float-lang-tag';
    tag.textContent = code === 'auto' ? 'AUTO' : code.toUpperCase();
    langPick.appendChild(tag);
  };
  paintLang(settings.targetLang);
  langPainters.set(bar, paintLang);
  langFavorites.set(bar, settings.favoriteLangs);

  const closeLang = (): void => {
    const wasInside = langMenu.contains(document.activeElement);
    langMenu.hidden = true;
    langPick.setAttribute('aria-expanded', 'false');
    // Focus has to come back to what opened the list, or a keyboard user who
    // picks a language is dropped on <body> and tabs in from the top again.
    if (wasInside) langPick.focus();
  };
  const openLang = (): void => {
    fillLangMenu(
      langMenu,
      { code: bar.dataset.lang ?? settings.targetLang, favorites: langFavorites.get(bar) ?? settings.favoriteLangs },
      {
        onPick: (code) => {
          paintLang(code);
          setBarEnabled(bar, label, bar.dataset.enabled === 'true', code);
          h.onTargetLang(code);
        },
        onAuto: () => {
          paintLang('auto');
          setBarEnabled(bar, label, bar.dataset.enabled === 'true', 'auto');
          h.onTargetLang('auto');
        },
      },
      closeLang,
    );
    langMenu.hidden = false;
    langPick.setAttribute('aria-expanded', 'true');
    placeLangMenu(langPick, langMenu, 'below');
    focusLangMenu(langMenu);
  };

  // The bar itself toggles on click, so neither opening nor using the picker
  // may bubble up to it.
  langPick.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (langMenu.hidden) openLang();
    else closeLang();
  });
  // Clicking anywhere else shuts it. The listener drops itself once the bar is
  // gone, so unmounting does not have to know it exists.
  const onOutside = (e: MouseEvent): void => {
    if (!bar.isConnected) {
      document.removeEventListener('click', onOutside, true);
      return;
    }
    // Le menu vit sur le body maintenant, donc langHost ne le contient plus :
    // sans ce second test, un clic DANS la liste la refermait avant que la
    // selection n'aboutisse.
    const dedans = langHost.contains(e.target as Node) || langMenu.contains(e.target as Node);
    if (!langMenu.hidden && !dedans) closeLang();
  };
  document.addEventListener('click', onOutside, true);
  detachLangOutside = () => document.removeEventListener('click', onOutside, true);

  langHost.appendChild(langPick);
  bar.appendChild(langHost);

  // The panel goes on the body, not inside the bar.
  //
  // Measured on a live channel at 1000x750: placeLangMenu computed a correct
  // position, wrote `top: 222px` inline, and the panel rendered at y=711, which
  // put 362px of it below the bottom of the window with a third of the list
  // unreachable. A `position: fixed` element is only viewport-relative while no
  // ancestor establishes a containing block for it, and `.kt-float` carries a
  // backdrop-filter, which does exactly that. The offset was the bar's own top,
  // 489 + 222 = 711, to the pixel.
  //
  // So the bug was ours, not Kick's, and the fix is the one the compose panel
  // and the chip's menu already use: hang it off the body, where `fixed` means
  // what the placement code assumes. It also survives Kick adding a transform
  // anywhere above the bar, which no amount of care inside the bar would.
  langMenu.lang = chatLang();
  document.body.appendChild(langMenu);

  const count = document.createElement('span');
  count.className = 'kt-float-count';
  // The site threw the last bar away on the same live: the lines counted there still count.
  count.dataset.n = String(tally && tally.channel === currentChannel() ? tally.n : 0);
  if (count.dataset.n === '0') count.style.display = 'none';
  else paintCount(count);
  bar.appendChild(count);

  const localChip = document.createElement('button');
  localChip.type = 'button';
  localChip.className = 'kt-float-local';
  localChip.style.display = 'none';
  localChip.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    h.onEnableLocal(); // user gesture, allows model download
  });
  bar.appendChild(localChip);

  // Pause and resume were already here, but only as a click anywhere on the bar,
  // which nothing announced. This is the same action with a face on it.
  const power = document.createElement('button');
  power.type = 'button';
  power.className = 'kt-float-power';
  power.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const enabled = bar.dataset.enabled !== 'true';
    setBarEnabled(bar, label, enabled, bar.dataset.lang ?? settings.targetLang);
    h.onToggle(enabled);
  });
  bar.appendChild(power);

  const opts = document.createElement('button');
  opts.type = 'button';
  opts.className = 'kt-float-opts';
  // A name for assistive tech, else it reads the glyph; U+FE0E keeps the glyph out of emoji presentation.
  opts.textContent = '⚙︎';
  opts.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    h.onOpenOptions();
  });
  bar.appendChild(opts);

  bar.dataset.waiting = String(waiting);
  bar.dataset.offAll = String(offAll);
  setBarEnabled(bar, label, settings.enabled, settings.targetLang, blockedHere(settings));
  usageAnswer = settings.usageStatsAsked ? undefined : h.onUsageAnswer;
  // Never on the page that asked about the stats: one question at a time.
  helpAsked = settings.usageStatsAsked && !usageAskShown && !settings.helpAsked ? h.onHelpAsked : undefined;

  // Appended, shown on top by `order: -1`: the panel's first child stays the site's own.
  nameParts(bar);
  host.appendChild(bar);
}

type Blocked = 'channel_blacklisted' | 'channel_not_whitelisted';

/**
 * How many of the last lines that reached the source-language allowlist it
 * left, as the pipeline counts them (0 while it has nothing to say). Module
 * state because the bar can be remounted by the site at any time and must come
 * back saying the same thing.
 */
let langBlocked = 0;

/** Say on the bar that the language allowlist is what keeps lines untranslated. */
export function showLangBlocked(count: number): void {
  langBlocked = count;
  const bar = findBar();
  if (bar) paintLangFilter(bar);
}

/** lucide "funnel", verbatim. */
const FUNNEL =
  '<path d="M10 20a1 1 0 0 0 .553.895l2 1A1 1 0 0 0 14 21v-7a2 2 0 0 1 .517-1.341L21.74 4.67A1 1 0 0 0 21 3H3a1 1 0 0 0-.742 1.67l7.225 7.989A2 2 0 0 1 10 14z"/>';

/**
 * The allowlist as its own mark, beside the language button, and never in the
 * state label: that label is the narrowest slot on the bar, and "Translating"
 * is still true while the allowlist leaves some lines. Shown only while the bar
 * is on and the channel itself is not blocked, which already says more.
 */
function paintLangFilter(bar: HTMLElement): void {
  let mark = bar.querySelector<HTMLElement>('.kt-float-langfilter');
  const show = langBlocked > 0 && bar.dataset.enabled === 'true' && !bar.dataset.blocked;
  if (!show) {
    mark?.remove();
    return;
  }
  if (!mark) {
    mark = document.createElement('span');
    mark.className = 'kt-float-langfilter';
    mark.setAttribute('role', 'img');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    // Our own markup, from this file; nothing from the page.
    svg.innerHTML = FUNNEL;
    mark.appendChild(svg);
    const host = bar.querySelector('.kt-float-lang-host');
    if (host) host.before(mark);
    else bar.appendChild(mark);
  }
  // "10" is pipeline.ts LANG_BLOCKED_WINDOW, written out: msg() fills
  // placeholders by position, and a second one could swap in a translation.
  const name = msg(
    'barLangFilterTip',
    'Source languages allowlist: $N$ of the last 10 lines not translated (Options, Filters)',
    [String(langBlocked)],
  );
  mark.setAttribute('aria-label', name);
  mark.title = name;
}

function blockedHere(settings: Settings): Blocked | null {
  const channel = currentChannel();
  return (channel && channelBlockedBy(settings, channel)) || null;
}

function setBarEnabled(
  bar: HTMLElement,
  label: HTMLElement,
  enabled: boolean,
  lang: string,
  // Omitted by the callers that only change the language or the switch: the
  // channel did not change, so what the last settings said still holds.
  given?: Blocked | null,
): void {
  bar.dataset.enabled = String(enabled);
  const blocked = given === undefined ? (bar.dataset.blocked as Blocked | undefined) : (given ?? undefined);
  if (blocked) bar.dataset.blocked = blocked;
  else delete bar.dataset.blocked;
  bar.dataset.lang = lang;
  paintLangFilter(bar);
  // Measured on a live channel: "Translating → EN" took 133px of a 420px bar,
  // a third of it, and the "→ EN" half repeated the language menu sitting right
  // beside it. The state is what the label is for; the language has its own
  // control. The resolved code still reaches the tooltip, where it costs
  // nothing and answers "what does auto mean here".
  const shown = lang === 'auto' ? resolveBrowserLang() : lang;
  const offAll = bar.dataset.offAll === 'true';
  label.textContent = enabled
    ? msg('barOn', 'Translating')
    : offAll
      ? msg('barOffAll', 'Off everywhere')
      : bar.dataset.waiting === 'true'
        ? msg('chipPaused', 'Translation paused') // manual start: the channel waits for the reader's click
        : msg('barOff', 'Translation off');
  // A channel list that keeps this channel out is said where the reader looks,
  // with the place to change it, instead of "Translating" over a plain chat.
  if (enabled && blocked) {
    label.textContent = msg('barBlocked', 'Not translated here');
    label.title =
      blocked === 'channel_blacklisted'
        ? msg('barBlockedTipBlack', 'This channel is on your blocked list (Options, Filters)')
        : msg('barBlockedTipWhite', 'This channel is not on your allowed list (Options, Filters)');
  } else label.title = enabled
    ? lang === 'auto'
      ? msg('barOnTipAuto', 'Reading chat in $LANG$ (auto)', [shown.toUpperCase()])
      : msg('barOnTip', 'Reading chat in $LANG$', [shown.toUpperCase()])
    : offAll
      ? msg('barOffAll', 'Off everywhere')
      : msg('chipPaused', 'Translation paused');
  const news = enabled && !blocked ? barNews() : undefined;
  if (news) bar.dataset.news = news;
  else delete bar.dataset.news;
  if (news === 'own') label.textContent = msg('barOwnLang', 'Chat in your language');
  if (news === 'down') {
    label.textContent = msg('errTranslateFailed', 'Translation failed');
    label.title = msg('toastAllDown', 'Every translation provider is down. Retrying shortly.');
  }
  // The title no longer names a provider: updateActiveProvider has to write it again.
  delete bar.dataset.provider;
  // Scoped to the bar we were handed, never to the document: there are two chat
  // panels on the page and only one of them is the one on screen.
  const picker = bar.querySelector<HTMLSelectElement>('.kt-float-lang');
  if (picker && picker.value !== lang) picker.value = lang;
  const power = bar.querySelector<HTMLElement>('.kt-float-power');
  if (power) {
    power.textContent = enabled ? '⏸︎' : '▶︎';
    power.title = enabled
      ? msg('barPause', 'Pause on this channel')
      : offAll
        ? msg('barResumeAll', 'Turn on for all channels (other paused ones stay paused)')
        : msg('barResume', 'Resume on this channel');
    power.setAttribute('aria-label', power.title);
  }
}

/** The bar's language, and the names it was drawn with: both follow a change of interface language. */
function nameParts(bar: HTMLElement): void {
  bar.lang = chatLang();
  const pick = bar.querySelector<HTMLElement>('.kt-float-lang');
  if (pick) pick.title = msg('barLangDir', 'Chat from other viewers, translated for you');
  const named = [['.kt-float-opts', msg('barOptionsTip', 'Options')], ['.kt-float-throttle', msg('barThrottled', 'Rate-limited, some messages skipped')]] as const;
  for (const [part, name] of named) {
    const el = bar.querySelector<HTMLElement>(part);
    if (!el) continue;
    el.title = name;
    el.setAttribute('aria-label', name);
  }
}

onBarNews(() => {
  const bar = findBar();
  const label = bar?.querySelector<HTMLElement>('.kt-float-label');
  if (bar && label) setBarEnabled(bar, label, bar.dataset.enabled === 'true', bar.dataset.lang ?? 'auto');
});

/** `offAll`: the general switch is off, so the button turns every channel on, not this one alone. */
export function updateFloatingBar(settings: Settings, waiting = false, offAll = false): void {
  const bar = findBar();
  const label = bar?.querySelector<HTMLElement>('.kt-float-label');
  if (bar) {
    nameParts(bar);
    bar.dataset.waiting = String(waiting);
    bar.dataset.offAll = String(offAll);
  }
  if (bar && label) setBarEnabled(bar, label, settings.enabled, settings.targetLang, blockedHere(settings));
  // The language button carries the code and its flag, so a change made
  // anywhere else (the options page, the chip) has to reach it too.
  if (bar) {
    langFavorites.set(bar, settings.favoriteLangs);
    langPainters.get(bar)?.(settings.targetLang);
  }
  // Answered elsewhere (the popup, the options page, another tab): the question goes.
  if (settings.helpAsked) helpAsked = undefined; // shown in another tab
  if (settings.usageStatsAsked) {
    usageAnswer = undefined;
    document.getElementById(USAGE_ASK_ID)?.remove();
  }
}

/** lucide "hourglass", verbatim. A hand-approximated path renders a broken glyph. */
const HOURGLASS =
  '<path d="M5 22h14"/><path d="M5 2h14"/>' +
  '<path d="M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22"/>' +
  '<path d="M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2"/>';

/** Show/hide a throttle indicator on the floating bar. */
export function showThrottleIndicator(throttled: boolean): void {
  const bar = findBar();
  if (!bar) return;
  let ind = bar.querySelector<HTMLElement>('.kt-float-throttle');
  if (throttled && !ind) {
    ind = document.createElement('span');
    ind.className = 'kt-float-throttle';
    // An icon, not the hourglass emoji: the UI carries none. Verbatim lucide
    // "hourglass", named for assistive tech since it has no text.
    ind.setAttribute('role', 'img');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    // Our own markup, from this line; nothing from the page.
    svg.innerHTML = HOURGLASS;
    ind.appendChild(svg);
    const count = bar.querySelector('.kt-float-count');
    if (count) count.before(ind);
    else bar.appendChild(ind);
    nameParts(bar);
  } else if (!throttled && ind) {
    ind.remove();
  }
}

/**
 * Record which provider handled the last translation.
 *
 * It used to be printed in the bar: 39px of a 420px row, permanently, naming a
 * service the reader has no decision to make about while it is working. Which
 * engine answered matters when one stops answering, and the Options page
 * already reports that. It lives in the state pill's tooltip now, alongside
 * the language, so it is one hover away instead of always in the way.
 */
export function updateActiveProvider(provider: string): void {
  const bar = findBar();
  // An answer kept from before the outage: the tooltip says no service answers.
  if (!bar || bar.dataset.news === 'down') return;
  const label = bar.querySelector<HTMLElement>('.kt-float-label');
  // Same provider and the tooltip still says so (setBarEnabled rewrites it, and drops the "via"):
  // nothing to write, and this is called for every translated line.
  if (bar.dataset.provider === provider && label?.title.includes(' · ')) return;
  bar.querySelector('.kt-float-provider')?.remove();
  bar.dataset.provider = provider;
  if (!label) return;
  const base = label.title.split(' · ')[0] ?? label.title;
  label.title = msg('barVia', '$BASE$ · via $PROVIDER$', [base, provider]);
}

/** What the counter reached and on which live, for the bar mounted after this one. */
let tally: { channel: string; n: number } | undefined;
let countFrame: number | undefined;

/** Bump the session translation counter shown in the floating bar. */
export function incrementFloatingCount(): void {
  const bar = findBar();
  const count = bar?.querySelector<HTMLElement>('.kt-float-count') ?? null;
  if (!bar || !count) return;
  // The number is kept at once, the five DOM writes it costs once per frame: the bar carries a
  // backdrop-filter, so each write restyles it, and a fast chat counted a line every few ms.
  const n = Number(count.dataset.n ?? '0') + 1;
  const channel = currentChannel();
  tally = channel ? { channel, n } : undefined;
  count.dataset.n = String(n);
  if (usageAnswer && n >= USAGE_ASK_AFTER) showUsageAsk(bar);
  if (helpAsked && n >= HELP_ASK_AFTER) showHelpAsk(bar);
  if (countFrame !== undefined) return;
  countFrame = requestAnimationFrame(() => {
    countFrame = undefined;
    const live = findBar()?.querySelector<HTMLElement>('.kt-float-count');
    if (live) paintCount(live);
  });
}

function paintCount(count: HTMLElement): void {
  const n = count.dataset.n ?? '0';
  count.textContent = `· ${n}`;
  const label = msg('barCount', 'Translated on this page: $N$', [n]);
  count.title = label;
  count.setAttribute('aria-label', label);
  count.style.display = '';
}

export function updateLocalChip(state: LocalChipState): void {
  const chip = findBar()?.querySelector<HTMLButtonElement>('.kt-float-local') ?? null;
  if (!chip) return;
  switch (state.kind) {
    case 'hidden':
      chip.style.display = 'none';
      return;
    case 'download':
      chip.style.display = '';
      chip.dataset.state = 'download';
      chip.textContent = `⬇ ${msg('localDownload', 'Local ($SIZE$)', [state.label])}`;
      chip.title = msg(
        'localDownloadTip',
        'Download the on-device model for unlimited local translation',
      );
      return;
    case 'downloading':
      chip.style.display = '';
      chip.dataset.state = 'downloading';
      chip.textContent = msg('localDownloading', 'Downloading $PCT$%', [
        String(Math.round(state.pct * 100)),
      ]);
      return;
    case 'ready':
      chip.style.display = '';
      chip.dataset.state = 'ready';
      chip.textContent = `${msg('localReady', 'Local')} ✓`;
      chip.title = msg('localReadyTip', 'Translating on your device, unlimited and offline');
      return;
  }
}

export function unmountFloatingBar(): void {
  // Teardown stays document wide, and on purpose: it is the one operation that
  // must not leave a copy behind. If a bar ever ended up in the panel that is
  // off screen, scoping this would strand it there for good. Removing every
  // match is what "unmount" means, and it cannot pick the wrong one.
  for (const stale of document.querySelectorAll(`#${FLOAT_ID}`)) stale.remove();
  document.getElementById(USAGE_ASK_ID)?.remove();
  document.getElementById(HELP_ASK_ID)?.remove();
  liveBar = null;
  // Le panneau n'est plus un enfant de la barre : le retirer avec elle, sinon
  // un remontage par la SPA de Kick en laisse un par passage.
  for (const stale of document.querySelectorAll(`#${FLOAT_LANG_MENU_ID}`)) stale.remove();
  detachLangOutside?.();
  detachLangOutside = undefined;
}
