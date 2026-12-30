/**
 * Compose preview controller, translates what the user types, live, before they
 * send it, and shows it in a floating panel above the chat box.
 *
 * Flow per settled keystroke: debounce → cheap gates (`decideComposeAction`) →
 * in-tab cache → DeepL-first cloud chain (same background path as incoming). A
 * monotonic sequencer drops stale responses so the preview never flickers, and a
 * rolling rate limiter caps network calls. The panel keeps the previous text
 * visible while a new one loads, so it never blanks. Typing is never blocked: the
 * input listener is passive and the heavy work is fully off the keystroke path.
 */
import type { Settings } from '~/shared/settings';
import { ownLangToAsk, resolveTargetLang, withFavorite } from '~/shared/languages';
import { rootLogger } from '~/shared/logger';
import { detectExtensions, SEND_BUTTON } from './platform';
import { countUsage } from './usage';
import { createMetrics } from '~/shared/metrics';
import { send } from '~/shared/messages';
import { confidentLanguage, detectLanguageWithBrowser, guessedLoneWord } from './langDetect';
import { findComposer } from './selectors';
import type { ChipHandlers, ChipState } from './langChip';
import { imeHasKey } from './langMenu';
import { mountLangChip, unmountLangChip, updateLangChip } from './langChip';
import type { MemEntry } from './memcache';
import {
  COMPOSE_DEBOUNCE_MS,
  COMPOSE_MAX_PER_MIN,
  WRITE_UNANSWERED_MS,
  RateLimiter,
  Sequencer,
  decideComposeAction,
  maskProtected,
  unmaskProtected,
  toucheEchange,
  sansEmotes,
  splitCommand,
  rienAEchanger,
  motsPourMoteur,
  remettreEmotes,
} from './composeLogic';
import {
  abandonWrite,
  insertIntoComposer,
  isComposePreviewMounted,
  isComposePreviewVisible,
  isSuggestionOpen,
  mountComposePreview,
  readComposerText,
  setComposeTargetLang,
  setComposeThrottle,
  unmountComposePreview,
  updateComposePreview,
  setComposeInsertKey,
  noteComposeInserted,
} from './composeUi';

const log = rootLogger.child('compose');
const metrics = createMetrics('content');

/** Drafts whose translation is kept, so going back to one asks nothing. */
const DRAFTS_MAX = 100;
/** How long a Cmd+Enter pressed over an open word waits for it to close. A choice, not a measure. */
const OPEN_WORD_WAIT_MS = 1_500;
/** And for the translation of what that word became, when it closed into other letters. */
const ANSWER_WAIT_MS = 3_000;

/** How long the preview waits for its second try. */
const SECOND_TRY_MS = 1_500;

export class ComposeController {
  private settings: Settings;
  private composer: HTMLElement | undefined;
  private readonly onInput = (): void => this.scheduleEvaluate();
  /**
   * A click anywhere in the window can mean the emote picker put an emote in the box, so it has
   * to look. Looking reads the text with `innerText`, a forced layout, and most clicks change
   * nothing: compare what a read without layout sees, and evaluate only if it moved.
   */
  private readonly onWindowClick = (e: MouseEvent): void => {
    // The button sends what the box holds, like Enter (handleKeydown).
    if (this.writing && (e.target as Element | null)?.closest?.(SEND_BUTTON)) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (this.snapshot() !== this.seen) this.scheduleEvaluate();
  };
  private seen = '';
  /** Whether compose_session has already been recorded for the current draft. */
  private sessionCounted = false;
  private snapshot(): string {
    const c = this.composer;
    if (!c) return '';
    const value = c instanceof HTMLTextAreaElement || c instanceof HTMLInputElement ? c.value : (c.textContent ?? '');
    return `${value}${Array.from(c.querySelectorAll<HTMLImageElement>('img[alt]'), (i) => i.alt).join(',')}`;
  }
  private readonly onKeydown = (e: KeyboardEvent): void => this.handleKeydown(e);
  /** The word an input method is still writing, empty once it closed. */
  private openWord = '';
  private readonly onCompose = (e: CompositionEvent): void => {
    // Heard on the window: a word written in the page's other fields is none of ours.
    if (!(e.target instanceof Node) || !this.composer?.contains(e.target)) return;
    if (e.type !== 'compositionend') return void (this.openWord = e.data ?? '');
    this.openWord = '';
    if (!this.insertOnClose) return;
    this.insertOnClose = false;
    // After the editor wrote the closed word: it handles this event after our capture listener.
    this.armInsert(0, () => this.insertClosedWord());
  };
  /** The caret left the box: inserting focuses it, and would take the caret back from where the person went. */
  private readonly onFocusOut = (e: FocusEvent): void => {
    if (!(e.relatedTarget instanceof Node) || !this.composer?.contains(e.relatedTarget)) this.cancelInsert();
  };
  /** A Cmd+Enter that waits for the open word to close, inserts then, or gives up. */
  private insertTimer: ReturnType<typeof setTimeout> | undefined;
  private insertOnClose = false;
  /** What the box held once the word closed into other letters (pinyin into Han): its translation is on its way. */
  private insertFor: string | undefined;
  private debounceTimer: ReturnType<typeof setTimeout> | undefined;
  private pollTimer: ReturnType<typeof setTimeout> | undefined;
  private polling = false;
  private guard: MutationObserver | undefined;
  private guardTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly seq = new Sequencer();
  private readonly limiter = new RateLimiter(COMPOSE_MAX_PER_MIN, 60_000);
  /**
   * Translations of this page's drafts, by their exact words. The caches of the chat fold case and the
   * punctuation or emoji at the ends: from them, "hola 😂" was answered with the translation of "hola",
   * and Tab took the emoji out of the box.
   */
  private readonly drafts = new Map<string, MemEntry>();
  /** The translation on its way into the box, when the editor is written from the page's world. */
  private writing: Promise<unknown> | undefined;
  /** Source text we last produced a preview for, drives dedup. */
  private lastSource: string | undefined;
  /** Source text of the translation on its way, if any. */
  private asking: string | undefined;
  /** Last translation shown, what a click inserts. */
  private lastTranslation = '';
  /** Channel's chat language (ISO-2) from Kick's API, the auto compose target. */
  private channelLang: string | undefined;
  private running = false;

  /** Persists a settings change made from the chip (favourites, target language). */
  private readonly persist: (patch: Partial<Settings>) => void;

  constructor(settings: Settings, persist: (patch: Partial<Settings>) => void = () => {}) {
    this.settings = settings;
    this.persist = persist;
  }

  /** The preview only knows the cloud engines, so on-device only leaves it nothing to ask. */
  private previewOff(): boolean {
    return !this.settings.enabled || this.settings.engineMode === 'local-only';
  }

  /** What the chip in the message box should currently show. */
  private chipState(): ChipState {
    const favorites = this.settings.favoriteLangs;
    if (this.previewOff()) return { mode: 'off', code: '', favorites };
    const auto = this.settings.composeTargetLang === 'auto';
    return {
      mode: auto ? 'auto' : 'pinned',
      code: this.resolveTarget(),
      favorites,
    };
  }

  private syncChip(): void {
    if (this.settings.showComposerChip) updateLangChip(this.chipState());
  }

  private chipHandlers(): ChipHandlers {
    return {
      onPick: (code) => {
        this.persist({
          composeTargetLang: code,
          favoriteLangs: withFavorite(this.settings.favoriteLangs, code),
        });
      },
      onAuto: () => this.persist({ composeTargetLang: 'auto' }),
    };
  }

  start(): void {
    if (this.running) return;
    if (!this.settings.composeEnabled) return;
    this.running = true;
    this.attach();
    this.watch();
  }

  stop(): void {
    this.running = false;
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
    if (this.pollTimer) clearTimeout(this.pollTimer);
    if (this.guardTimer) clearTimeout(this.guardTimer);
    // Left set, it made every later watch() return at once: the composer of the next channel was never bound.
    this.guardTimer = undefined;
    this.guard?.disconnect();
    this.guard = undefined;
    this.polling = false;
    this.seq.next(); // an answer on its way may be in a language left behind before the next start
    this.asking = undefined;
    this.forgetOpenWord();
    this.abandon();
    this.detachComposer();
    unmountComposePreview();
    unmountLangChip();
  }

  private forgetOpenWord(): void {
    this.openWord = '';
    this.cancelInsert();
  }

  private armInsert(ms: number, then: () => void): void {
    this.cancelInsert();
    this.insertTimer = setTimeout(() => {
      // Time is up for what was waiting: a press long forgotten must not insert.
      this.cancelInsert();
      then();
    }, ms);
  }

  private cancelInsert(): void {
    if (this.insertTimer) clearTimeout(this.insertTimer);
    this.insertTimer = undefined;
    this.insertOnClose = false;
    this.insertFor = undefined;
  }

  private insertClosedWord(): void {
    if (!this.composer) return;
    const typed = readComposerText(this.composer).trim();
    if (typed === this.lastSource) return void (isComposePreviewVisible() && this.handleInsert());
    // The preview is of the open word: the press is for what it became, so wait for that translation.
    this.armInsert(ANSWER_WAIT_MS, () => undefined);
    this.insertFor = typed;
    this.handleInsert();
  }

  /** Called once a preview is ready: the Cmd+Enter waiting on these words inserts it now. */
  private insertIfAwaited(source: string): void {
    if (this.insertFor !== source) return;
    this.cancelInsert();
    this.handleInsert();
  }

  updateSettings(next: Settings): void {
    const wasEnabled = this.settings.composeEnabled;
    const prevTarget = this.settings.composeTargetLang;
    const wasOff = this.previewOff();
    const hadChip = this.settings.showComposerChip;
    // Paused: nothing asked for before may still change the box.
    if (this.settings.enabled && !next.enabled) {
      this.cancelInsert();
      // The words typed are still there: their preview is owed again.
      if (this.writing) this.lastSource = undefined;
      this.abandon();
    }
    this.settings = next;
    // Avant les sorties anticipees qui suivent : le marqueur doit suivre le
    // reglage meme quand l'apercu est simplement rallume ou eteint.
    setComposeInsertKey(next.composeInsertKey);

    if (next.composeEnabled && !wasEnabled) {
      this.start();
      return;
    }
    if (!next.composeEnabled && wasEnabled) {
      this.stop();
      return;
    }
    // Output language override changed (options), or the preview went off or on → re-sync the badge + re-translate.
    if (next.composeEnabled && (next.composeTargetLang !== prevTarget || this.previewOff() !== wasOff)) {
      setComposeTargetLang(this.resolveTarget());
      this.lastSource = undefined;
      this.seq.next(); // an answer on its way is in the language left behind
      this.asking = undefined;
      void this.evaluate();
    }
    if (this.composer && next.showComposerChip !== hadChip) {
      if (next.showComposerChip) mountLangChip(this.composer, this.chipState(), this.chipHandlers());
      else unmountLangChip();
    }
    this.syncChip();
  }

  /** A draft's key: its words, the language asked for, and the one read, which the second try is asked in (see ownLangToAsk). */
  private draftKey(target: string, reads: string, body: string): string {
    return `${target}\n${reads}\n${body}`;
  }

  /**
   * The channel's chat language, set on each route change (YouTube names none). When the
   * target is 'auto' (the default), this becomes the compose target, so the user
   * writes in whatever language the channel speaks, with zero configuration.
   */
  setChannelLang(lang: string | undefined): void {
    if (lang === this.channelLang) return;
    this.channelLang = lang;
    if (this.running && this.settings.composeTargetLang === 'auto') {
      setComposeTargetLang(this.resolveTarget());
      this.lastSource = undefined;
      this.seq.next(); // an answer on its way is in the language left behind
      this.asking = undefined;
      void this.evaluate();
    }
    this.syncChip();
  }

  /** Effective output language: the detected channel language in 'auto' mode. */
  private resolveTarget(): string {
    return this.settings.composeTargetLang === 'auto'
      ? this.channelLang ?? 'en'
      : this.settings.composeTargetLang;
  }

  // ─── Attach / self-heal ────────────────────────────────────────────────────

  private attach(): void {
    if (!this.running) return;
    const composer = findComposer();
    if (!composer) {
      this.schedulePoll();
      return;
    }
    if (this.composer === composer && isComposePreviewMounted()) return;
    this.bindComposer(composer);
  }

  private schedulePoll(): void {
    if (this.polling) return;
    this.polling = true;
    let attempt = 0;
    const tick = (): void => {
      if (!this.running) {
        this.polling = false;
        return;
      }
      const composer = findComposer();
      if (composer) {
        this.polling = false;
        this.bindComposer(composer);
        return;
      }
      if (attempt++ < 40) this.pollTimer = setTimeout(tick, 500);
      else this.polling = false;
    };
    tick();
  }

  private bindComposer(composer: HTMLElement): void {
    // The site may wipe the panel and keep the box: a word open there is still open.
    if (composer !== this.composer) {
      this.forgetOpenWord();
      this.abandon();
    }
    this.detachComposer();
    this.composer = composer;
    composer.addEventListener('input', this.onInput);
    // Kick's Lexical composer does NOT fire a catchable `input` event on
    // delete-to-empty (it emits beforeinput/keyup only), so the preview used to
    // stay up after you cleared the box. `keyup` fires on every key release,
    // Backspace included, and after Enter sends, so re-evaluate there too: an
    // empty box then resolves to 'skip-empty' and the panel hides.
    composer.addEventListener('keyup', this.onInput);
    // Twitch's Slate cancels `beforeinput` and writes the DOM itself, so no `input`
    // follows, and text that arrives without a key (dictation, a script) left the
    // preview hidden until the next key (measured: 10 s, then up 796 ms after the
    // next keyup). `beforeinput` is fired before Slate cancels it.
    composer.addEventListener('beforeinput', this.onInput);
    // Text pasted or cut with the mouse menu: no key, and an editor that cancels the event sends
    // neither `input` nor `beforeinput` (measured on Lexical and Slate, not on YouTube's box).
    composer.addEventListener('paste', this.onInput);
    composer.addEventListener('cut', this.onInput);
    composer.addEventListener('focusout', this.onFocusOut);
    // Capture on window: Kick's own listener on the box runs before a bubbling
    // one, and blurred the box on Escape before we could stop it (measured).
    window.addEventListener('keydown', this.onKeydown, true);
    window.addEventListener('compositionupdate', this.onCompose, true);
    window.addEventListener('compositionend', this.onCompose, true);
    // Kick's emote picker opens on a click, with no key to wake evaluate().
    window.addEventListener('click', this.onWindowClick, true);
    mountComposePreview(composer, this.resolveTarget(), {
      onInsert: () => this.handleInsert(),
    });
    // Apres le montage : le marqueur est dans le panneau qui vient d'etre pose.
    setComposeInsertKey(this.settings.composeInsertKey);
    // The chip lives in Kick's message box, not above it: switching the language
    // you write in must never send the pointer to the top of the chat.
    if (this.settings.showComposerChip) {
      mountLangChip(composer, this.chipState(), this.chipHandlers());
    }
    this.lastSource = undefined;
    log.debug('bound to composer', composer.tagName);
    void this.evaluate();
  }

  private detachComposer(): void {
    unmountLangChip();
    this.composer?.removeEventListener('input', this.onInput);
    this.composer?.removeEventListener('keyup', this.onInput);
    this.composer?.removeEventListener('focusout', this.onFocusOut);
    this.composer?.removeEventListener('beforeinput', this.onInput);
    this.composer?.removeEventListener('paste', this.onInput);
    this.composer?.removeEventListener('cut', this.onInput);
    window.removeEventListener('keydown', this.onKeydown, true);
    window.removeEventListener('compositionupdate', this.onCompose, true);
    window.removeEventListener('compositionend', this.onCompose, true);
    window.removeEventListener('click', this.onWindowClick, true);
    this.composer = undefined;
  }

  /**
   * Kick's SPA re-renders the chat subtree, which can swap the composer node or
   * wipe our panel. Re-attach when that happens (debounced, like the floating bar).
   */
  private watch(): void {
    if (this.guard) return;
    this.guard = new MutationObserver(() => {
      if (this.guardTimer) return;
      this.guardTimer = setTimeout(() => {
        this.guardTimer = undefined;
        if (!this.running) return;
        const live = findComposer();
        if (!live) {
          if (this.composer) {
            this.detachComposer();
            unmountComposePreview();
          }
          return;
        }
        if (live !== this.composer || !isComposePreviewMounted()) this.bindComposer(live);
      }, 500);
    });
    this.guard.observe(document.body, { childList: true, subtree: true });
  }

  // ─── Translation pipeline ──────────────────────────────────────────────────

  private scheduleEvaluate(): void {
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(() => void this.evaluate(), COMPOSE_DEBOUNCE_MS);
  }

  private async evaluate(): Promise<void> {
    const composer = this.composer;
    if (!composer) return;
    if (this.previewOff()) {
      // Makes the answer of a request already out stale, or it would reopen the panel.
      this.seq.next();
      this.lastSource = undefined;
      updateComposePreview({ kind: 'hidden' });
      return;
    }

    this.seen = this.snapshot();
    const raw = readComposerText(composer);
    // Half-typed emote/mention name: don't translate it, and don't cover the list.
    // A list can animate shut after a typed space with no key following: look
    // again until it is gone, or the preview stays hidden until the next keystroke.
    if (isSuggestionOpen()) {
      updateComposePreview({ kind: 'hidden' });
      // Same text after the popup closes must show again, not 'skip-unchanged'.
      this.lastSource = undefined;
      this.scheduleEvaluate(); // ponytail: polls every debounce while a list is open, cheap
      return;
    }
    const trimmed = raw.trim();
    // The engine, the cache and every comparison see the sentence; the command goes back in front as typed.
    const { command, body } = splitCommand(trimmed) ?? { command: '', body: '' };
    const words = sansEmotes(body);
    const target = this.resolveTarget();
    const detected = words ? await detectLanguageWithBrowser(words) : undefined;
    // Drop if the user kept typing while the service worker / browser detector answered.
    if (this.previewOff() || !this.composer || readComposerText(this.composer).trim() !== trimmed) return;
    // The language changed during the detection: its own run is on the way.
    if (target !== this.resolveTarget()) return;
    // Looked up or classified above 0.9; undefined when uncertain so the engine detects for itself.
    const confident = words ? confidentLanguage(words) : undefined;

    const action = decideComposeAction(trimmed, this.lastSource, detected ?? guessedLoneWord(words), target);
    if (__KT_METRICS__) metrics.count(`compose.action.${action}`);
    if (action === 'skip-same-lang') {
      // The number that decides whether this guard should trust `detected` at all.
      // A skip on a guess is a message silently left untranslated; a skip on a
      // lookup is the guard doing its job. Counting them apart is the only way to
      // tell those two apart after the fact.
      if (__KT_METRICS__) metrics.count(`compose.skipSameLang.${confident ? 'lookedUp' : 'guessed'}`);
    }
    if (action !== 'translate') {
      // 'skip-unchanged' → the panel already shows the right thing, leave it.
      if (action !== 'skip-unchanged') {
        updateComposePreview({ kind: 'hidden' });
        // The last text may come back, once a command is taken off or a word typed again: it must not read as unchanged.
        this.lastSource = undefined;
        if (action === 'skip-empty') this.sessionCounted = false;
      }
      return;
    }

    // Instant path: in-tab cache hit, zero network, no spinner.
    // Taken now: the settings may change while the answer is on its way.
    const reads = resolveTargetLang(this.settings.targetLang);
    const draftKey = this.draftKey(target, reads, body);
    const cached = this.drafts.get(draftKey);
    if (cached && rienAEchanger(body, cached.translatedText)) {
      this.lastSource = trimmed;
      updateComposePreview({ kind: 'hidden' });
      return;
    }
    if (cached) {
      setComposeThrottle(false);
      this.lastSource = trimmed;
      this.lastTranslation = command + cached.translatedText;
      updateComposePreview({ kind: 'ready', text: this.lastTranslation, provider: cached.provider });
      countUsage('compose_preview');
      if (!this.sessionCounted) {
        this.sessionCounted = true;
        countUsage('compose_session');
      }
      this.insertIfAwaited(trimmed);
      return;
    }

    // A key that typed nothing (the release of Tab): the answer for this text is on its way.
    if (trimmed === this.asking) return;

    if (!this.limiter.tryAcquire()) {
      log.debug('compose rate-limited, skipping network for now');
      setComposeThrottle(true);
      // Keep the last preview and look again: the user may have stopped typing,
      // and without a retry nothing would come until their next key.
      this.scheduleEvaluate(); // ponytail: polls every debounce until the window frees a slot
      return;
    }

    const id = this.seq.next();
    // Protect @handles, URLs and FACEIT from being translated/mangled in your own message,
    // and send the words without the emotes (see motsPourMoteur).
    const sentence = motsPourMoteur(body);
    const { masked, tokens } = maskProtected(sentence);
    updateComposePreview({ kind: 'loading' });
    // The panel no longer shows the last text: coming back to it must bring its preview back, not read as unchanged.
    this.lastSource = undefined;
    this.asking = trimmed;
    try {
      const request = {
        type: 'translate' as const,
        payload: {
          messageId: `compose:${id}`,
          text: masked,
          targetLang: target,
          // Only a language that was looked up, never one franc guessed. Handing
          // the engine a wrong source makes it translate from a language the text
          // is not in: it either returns the text unchanged, so the preview shows
          // nothing useful, or returns something that is not what was typed.
          // Sending nothing lets the engine detect for itself, which it does well.
          // The incoming path has done this since it was written; this one had not.
          sourceLangHint: confident,
          // Outgoing message -> prefer the polite register where supported (keigo for JA).
          formal: true,
          // These very words, not a look-alike line of the chat (see drafts).
          noCache: true,
          skipCacheWrite: true,
        },
      };
      let res = await send(request);
      // False when a second try was wanted and gave nothing: the first answer is shown, not kept.
      let settled = true;
      // Nobody named the language of a short line, and the engine's guess spells it out by sound: what
      // the user reads is most often what they write. An answer that names a real language stands.
      // Google only: the rule was measured on it, and DeepL's characters are given once.
      if (!confident && res.type === 'translate.result' && res.payload.ok && res.payload.result.provider === 'google') {
        const own = ownLangToAsk(words, res.payload.result.detectedLang, reads, target);
        const still = this.seq.isCurrent(id) && this.composer && readComposerText(this.composer).trim() === trimmed;
        settled = !(own && still);
        if (own && still && this.limiter.tryAcquire()) {
          // An extra: late, failed, from another engine, handed back or spelled out itself, it leaves the first answer in place.
          const again = await Promise.race([
            send({ ...request, payload: { ...request.payload, sourceLangHint: own } }).catch(() => undefined),
            new Promise<undefined>((ok) => setTimeout(ok, SECOND_TRY_MS)),
          ]);
          if (again?.type === 'translate.result' && again.payload.ok && again.payload.result.provider === 'google') {
            settled = true;
            const said = again.payload.result.translatedText;
            const bySound = target === 'ja' && /^[\p{Script=Katakana}\P{L}ー]+$/u.test(said);
            if (!bySound && !rienAEchanger(masked, said)) res = again;
          }
        }
      }
      // Drop stale responses (user kept typing) or ones for text that's since changed.
      if (!this.seq.isCurrent(id)) return;
      if (!this.composer || readComposerText(this.composer).trim() !== trimmed) return;

      if (res.type === 'translate.result' && res.payload.ok) {
        const r = res.payload.result;
        const finalText = remettreEmotes(unmaskProtected(r.translatedText, tokens, sentence), body);
        setComposeThrottle(false);
        if (settled) {
          if (this.drafts.size >= DRAFTS_MAX) this.drafts.delete(this.drafts.keys().next().value!);
          this.drafts.set(draftKey, {
            translatedText: finalText,
            detectedLang: r.detectedLang,
            provider: r.provider,
          });
        }
        this.lastSource = trimmed;
        if (rienAEchanger(body, finalText)) {
          this.lastTranslation = '';
          updateComposePreview({ kind: 'hidden' });
          return;
        }
        this.lastTranslation = command + finalText;
        updateComposePreview({ kind: 'ready', text: this.lastTranslation, provider: r.provider });
        countUsage('compose_preview');
        if (!this.sessionCounted) {
          this.sessionCounted = true;
          countUsage('compose_session');
        }
        this.insertIfAwaited(trimmed);
      } else {
        // No valid translation for the current text (provider failed, or a guard
        // rejected it), hide rather than leave a stale result from earlier text.
        this.lastSource = undefined;
        updateComposePreview({ kind: 'hidden' });
      }
    } catch (err: unknown) {
      if (this.seq.isCurrent(id)) {
        this.lastSource = undefined;
        updateComposePreview({ kind: 'hidden' });
      }
      log.debug('compose translate failed', err);
    } finally {
      if (this.seq.isCurrent(id)) this.asking = undefined;
    }
  }

  // ─── User actions ──────────────────────────────────────────────────────────

  private handleInsert(): void {
    if (!this.composer || !this.lastTranslation) return;
    // The preview stays up through the debounce after a keystroke: inserting now
    // would swap the newer text for the translation of the older one. Translate
    // what is there instead; the key itself stays swallowed by the caller.
    const typed = readComposerText(this.composer).trim();
    if (typed !== this.lastSource) {
      if (typed === this.asking) return; // already on its way
      if (this.debounceTimer) clearTimeout(this.debounceTimer);
      void this.evaluate();
      return;
    }
    this.cancelInsert(); // a click on the preview serves a press still waiting
    const written = insertIntoComposer(this.composer, this.lastTranslation, this.settings.composeInsertMode);
    if (written) this.holdEnter(written.done);
    countUsage('compose_insert');
    noteComposeInserted();
    // The preview did its job, hide it (the synthetic insert doesn't re-fire `input`).
    this.dismiss();
  }

  /** The box is left: a write still on its way to it is dropped, and holds nothing in the next one. */
  private abandon(): void {
    abandonWrite();
    this.writing = undefined;
  }

  private holdEnter(written: Promise<unknown>): void {
    this.writing = written;
    const free = (): void => {
      if (this.writing === written) this.writing = undefined;
    };
    setTimeout(free, WRITE_UNANSWERED_MS);
    void written.then(free, free);
  }

  /**
   * Keyboard: Tab or Ctrl/Cmd+Enter swaps what you typed for its translation,
   * Esc dismisses it. Only while the preview is on screen.
   *
   * TAB IS THE KEY THAT MOVES FOCUS, so taking it is a real cost and the guard
   * above is what pays for it: with no preview showing there is nothing to
   * accept and Tab is never touched. Shift+Tab is left alone in every case, so
   * walking backwards out of the message box always works, and Escape hides
   * the preview and hands Tab back on the spot. A reader who would rather keep
   * Tab as navigation at all times sets composeInsertKey to 'ctrl-enter'.
   */
  private handleKeydown(e: KeyboardEvent): void {
    // The same press again, by someone who saw nothing happen yet: it must not call off the first one.
    const again = this.insertTimer !== undefined && e.metaKey && e.key === 'Enter';
    // Typing on means a waiting Cmd+Enter was not meant for the word that closes next.
    if (e.key !== 'Meta') this.cancelInsert();
    // The box still holds what was typed: an Enter now, a second Ctrl+Enter as much as a plain one,
    // would send it untranslated. The one that closes a word stays with the input method.
    if (this.writing && e.key === 'Enter' && !e.shiftKey && !imeHasKey(e) && e.target instanceof Node && this.composer?.contains(e.target)) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (!isComposePreviewVisible() && !(again && this.asking !== undefined)) return;
    if (!(e.target instanceof Node) || !this.composer?.contains(e.target)) return;
    if (imeHasKey(e)) {
      // Kick blurs the box on Escape (below), YouTube was not measured: dropping a suggestion must not
      // cost the caret. Nor may the insert key reach the site, which could send the line untranslated.
      if (e.key === 'Escape' || toucheEchange(e, this.settings.composeInsertKey)) e.stopPropagation();
      // Chrome on macOS sends a held key again only when the system binds it to an editing command, and
      // Cmd+Enter has none: this press is the only one. An open word may close right after it, so wait for that.
      // A Japanese or Chinese word still open then keeps its suggestions: inserting would mix with its text.
      // A word open in letters, Hangul or a Vietnamese tone gets the translation once it closes, and
      // never later than OPEN_WORD_WAIT_MS: a press long forgotten must not insert.
      if (e.metaKey && e.key === 'Enter') {
        e.preventDefault();
        this.armInsert(60, () => {
          // It may have closed into other letters already: the preview is then still of the open word.
          if (!this.openWord) return void (isComposePreviewVisible() && this.insertClosedWord());
          if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Bopomofo}]/u.test(this.openWord)) return;
          this.armInsert(OPEN_WORD_WAIT_MS, () => undefined);
          this.insertOnClose = true;
        });
      }
      return;
    }
    // Tab finishes an open completion list, not ours.
    if (e.key === 'Tab' && isSuggestionOpen()) return;
    // 7TV and BTTV complete a word into an emote on Tab ("Kap" + Tab gives
    // "KappaCool" in 6/8 configs, RECON/<config>/compose). So they get the key
    // first, and only a Tab that changed nothing inserts the translation. Moving
    // the insert to Ctrl+Enter instead was unsafe on Kick, which SENT the
    // untranslated line on it. Re-detected each time: both load after us.
    const ext = detectExtensions();
    if (e.key === 'Tab' && !e.shiftKey && this.settings.composeInsertKey === 'tab-and-enter' && (ext.seventv || ext.bttv)) {
      const composer = this.composer;
      const before = readComposerText(composer).trim();
      window.setTimeout(() => {
        if (readComposerText(composer).trim() === before && isComposePreviewVisible()) this.handleInsert();
      }, 60);
      return;
    }
    if (toucheEchange(e, this.settings.composeInsertKey)) {
      e.preventDefault();
      e.stopPropagation();
      if (again) this.insertClosedWord();
      else this.handleInsert();
    } else if (e.key === 'Escape') {
      // Kick blurs the box on Escape: closing our preview must not cost the
      // user their caret (measured: focus left the composer).
      e.preventDefault();
      e.stopPropagation();
      countUsage('compose_dismiss');
      this.dismiss();
    }
  }

  /** Hide the preview and mark the current text handled (re-shows when it changes). */
  private dismiss(): void {
    this.lastSource = this.composer ? readComposerText(this.composer).trim() : undefined;
    this.lastTranslation = '';
    // An answer still on its way would bring the preview back.
    this.seq.next();
    this.asking = undefined;
    this.sessionCounted = false;
    updateComposePreview({ kind: 'hidden' });
  }
}
