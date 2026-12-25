import type { Settings } from '~/shared/settings';
import type { Decision } from '~/shared/messages';
import type { ProviderId, TranslationOutcome, TranslationResult } from '~/shared/types';
import type { SkipCounter } from '~/shared/usage';
import { CLOUD_ANSWER_DEADLINE_MS, MAX_TEXT_LENGTH } from '~/shared/constants';
import { rootLogger } from '~/shared/logger';
import { send } from '~/shared/messages';
import { applyUserGlossary, isSlangOnly, protectNames, restoreNames } from '~/shared/glossary';
import { lowerShouted } from '~/shared/normalize';
import { createMetrics } from '~/shared/metrics';
import { mentionsOf, parseChatContent } from './emoteParser';
import { countUsage } from './usage';
import { spellOutAbbreviations, spellOutForLanguage } from './abbreviations';
import { CHAT_PANEL_SELECTOR, extractMessageText, findAllRows, isDeletedRow, isReplayRow, matchesMessageRow, pickInjectionTarget } from './selectors';
import { confidentLanguage, detectLanguageWithBrowser, ensureLid } from './langDetect';
import { resolveBrowserLang } from '~/shared/languages';
import { isBareCommand } from './botCommand';
import { chatLength, hasBlockedKeyword, hasNonEnglishLetter, isDoubtfulVerdict, isNoise, isSameLanguageAsTarget, normalizeElongation, readsTheSame, shouldDropBySourceLang, shouldDropByUserOrChannel, skipOnHintForStream, skipOnVerdictForStream, sourceHintForStream, trimForEngine, trustedVerdict } from './filters';
import { StreamPrior } from './streamPrior';
import { HANDLED_SELECTOR, inject, incrementFloatingCount, armHoverTranslate, markSkipped, removeAllArtifacts, showError, showLangBlocked, showLoading, showThrottleIndicator, showToast, updateActiveProvider } from './injector';
import { dropKeptTranslations, filterKept, moveKept, translateKept } from './kept';
import { localEngine } from './localEngine';
import { memCache } from './memcache';
import { msg as localised } from './msg';

const log = rootLogger.child('pipeline');
const metrics = createMetrics('content');

/** How long the hourglass stays after the last line the channel budget refused. */
const THROTTLE_HOLD_MS = 5000;
/**
 * "…" only on a line still waiting after this long: a refusal or a cached answer comes back well before.
 * At 250 ms it flashed on a third of a fast chat's lines, since engines answer in about half a second (2026-12).
 */
const LOADING_DELAY_MS = 1000;

/** The worker's answer, or undefined once `ms` has passed; an answer after that is dropped. */
function withinDeadline<T>(answer: Promise<T>, ms: number): Promise<T | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<undefined>((resolve) => {
    timer = setTimeout(() => resolve(undefined), ms);
  });
  return Promise.race([answer, late]).finally(() => clearTimeout(timer));
}

export interface IncomingDomMessage {
  rowElement: Element;
  injectionTarget: Element;
  id: string;
  text: string;
  channel: string;
  username: string;
  isBot: boolean;
}

interface Prepared {
  /** What goes to the engine: the line's words, abbreviations spelled out when English. */
  real: string;
  detected: string | undefined;
  /** `confidentLanguage` of the line as written, for the engine's `sl`. */
  hint: string | undefined;
}

/** A line left alone: the reason it shows, and its statistics group (none for a paused or hidden tab). */
interface Skip {
  reason: string;
  group?: SkipCounter;
}
const leave = (reason: string, group?: SkipCounter): Skip => ({ reason, group });

interface RawResult {
  translatedText: string;
  detectedLang: string;
  provider: ProviderId;
}

/**
 * Filter codes turned into something a reader can act on.
 *
 * A function, not a constant: the chat catalogue is installed after this module is
 * imported, so a value built here would stay English for every UI language.
 */
const dropReasons = (): Record<string, string> => ({
  bot: localised('dropBot', 'the sender looks like a bot'),
  user_blacklisted: localised('dropUserBlocked', 'this user is on your blocked list'),
  channel_blacklisted: localised('dropChannelBlocked', 'this channel is on your blocked list'),
  channel_not_whitelisted: localised('dropChannelNotAllowed', 'this channel is not on your allowed list'),
  lang_unknown: localised('dropLangUnknown', 'its language could not be identified'),
  lang_not_allowed: localised('dropLangNotAllowed', 'its language is not on your allowed list'),
});

/** How many decisions the Debug tab can look back over. */
const DECISION_LOG_MAX = 50;

/**
 * The allowlist is said once it left LANG_BLOCKED_MIN of the last
 * LANG_BLOCKED_WINDOW lines that reached it, and stays said until a whole
 * window goes by without one. A run that reset on every allowed line made the
 * bar and the popup flip on each line of a mixed chat.
 */
export const LANG_BLOCKED_MIN = 3;
// The bar's text says "10" (injector.ts, barLangFilterTip): change both together.
export const LANG_BLOCKED_WINDOW = 10;

export class TranslationPipeline {
  private settings: Settings;
  /** Per-user dedup: skip identical messages spammed by the same user. */
  private userDedup = new Map<string, WeakRef<Element>>();
  private throttleTimer: ReturnType<typeof setTimeout> | undefined;
  // Kept with its slug, so an answer that lands after a channel change never serves the next channel.
  private channelLang: { slug: string; lang: string } | undefined;
  /** Language family of the open channel, from the sure answers seen so far; settles Han-only lines. */
  private readonly prior = new StreamPrior();
  /** The reading language each message was asked in: an answer for another one is stale. */
  private readonly askedIn = new WeakMap<IncomingDomMessage, string>();
  /** The last message asked for each place a translation goes: the "…" there is its own. */
  private readonly lastAsk = new WeakMap<Element, IncomingDomMessage>();
  private priorChannel: string | undefined;
  /**
   * The last few calls this made, so the Debug tab can show them. Memory only,
   * never written to storage, and dropped with the page.
   */
  private decisions: Decision[] = [];

  /**
   * The last lines of this chat that reached the source-language allowlist,
   * true where it dropped one. Recorded where the allowlist decides, not where a
   * line gets painted: in hover mode an allowed line is only armed, and a line
   * it lets through can still be skipped later for another reason. Nothing is
   * stored anywhere.
   */
  private langWindow: boolean[] = [];
  private langChannel = '';
  private langOn = false;
  private langShown = 0;

  private note(text: string, outcome: string): void {
    // Kept whole enough to be readable in full on hover. Still bounded, because
    // this text comes from a page we do not control.
    this.decisions.push({ at: Date.now(), text: text.slice(0, 200), outcome });
    if (this.decisions.length > DECISION_LOG_MAX) this.decisions.shift();
  }

  /** One line reached the allowlist on `channel`; `dropped` when it was left. */
  private langMark(channel: string, dropped: boolean): void {
    if (channel !== this.langChannel) this.resetLangBlocked(channel);
    this.langWindow.push(dropped);
    if (this.langWindow.length > LANG_BLOCKED_WINDOW) this.langWindow.shift();
    const drops = this.langWindow.filter(Boolean).length;
    if (drops >= LANG_BLOCKED_MIN) this.langOn = true;
    else if (drops === 0) this.langOn = false;
    this.pushLangBlocked();
  }

  /**
   * Start over: another channel (called on the route itself, so a page with no
   * chat never keeps the last channel's count), or a changed allowlist.
   */
  resetLangBlocked(channel = this.langChannel): void {
    this.langChannel = channel;
    this.langWindow = [];
    this.langOn = false;
    this.pushLangBlocked();
  }

  /** Newest first, for the Debug tab. */
  recentDecisions(): Decision[] {
    return [...this.decisions].reverse();
  }

  /** What the bar shows and the popup asks for: 0, or how many of the window the allowlist left. */
  langBlockedCount(): number {
    return this.langOn ? this.langWindow.filter(Boolean).length : 0;
  }

  private pushLangBlocked(): void {
    const n = this.langBlockedCount();
    if (n === this.langShown) return;
    this.langShown = n;
    showLangBlocked(n);
  }

  /**
   * Leave the reason on the line and remember it. An empty reason clears the
   * line, which every message about to be translated does, so a recycled row
   * never keeps the explanation of the message that used it before.
   */
  private skip(msg: IncomingDomMessage, reason: string, group?: SkipCounter): void {
    markSkipped(msg.injectionTarget, reason);
    // Only a line left alone counts. The empty reason that clears a recycled row runs for every
    // line about to be translated, and counting it made the report say 83 % of chat was skipped.
    if (group) {
      countUsage('skipped');
      countUsage(group);
    }
    if (reason) {
      this.note(msg.text, reason);
      // The Debug tab shows the last 50 one by one, which answers "why was THIS
      // line left alone" and never "what share of chat never reaches an engine".
      // The defaults for ignoreEnglish and minTextLength were picked without it.
      if (__KT_METRICS__) metrics.count(`skip.${reason}`);
    }
  }

  constructor(settings: Settings) {
    this.settings = settings;
    // Bound dedup map size.
    this.dedupTimer = setInterval(() => { if (this.userDedup.size > 200) this.userDedup.clear(); }, 60_000);
  }

  private dedupTimer: ReturnType<typeof setInterval> | undefined;

  /** The copy of the script this belongs to was replaced: stop the timer it started. */
  dispose(): void {
    clearInterval(this.dedupTimer);
    this.dedupTimer = undefined;
  }

  setChannelLang(slug: string, lang: string | undefined): void {
    this.channelLang = lang ? { slug, lang } : undefined;
  }

  updateSettings(next: Settings): void {
    const before = this.settings;
    const read = this.effTarget;
    this.settings = next;
    // Here and not with the rows run again: a kept line has no row left to run, or one that is deleted.
    if (read !== this.effTarget) dropKeptTranslations(document);
    // A changed allowlist makes the window it produced meaningless: start over.
    if (before.sourceLangAllowlist.join(',') !== next.sourceLangAllowlist.join(',')) this.resetLangBlocked();
    if (before.enabled !== next.enabled || before.blockedKeywords.join('\n') !== next.blockedKeywords.join('\n')) {
      this.reapplyBlocked();
    }
  }

  /**
   * Hide or show every row already on screen for the current keywords.
   *
   * Only new messages went through the check, so a keyword added while the
   * spam was on screen hid nothing that was there, and neither did the lines
   * present when the extension attached (measured on a live chat with the
   * keyword set: 6 to 7 matching lines stayed visible). Typing "!fish" is
   * what someone does once the chat is already full of it.
   */
  reapplyBlocked(root: ParentNode = document): void {
    for (const row of findAllRows(root)) {
      const blocked = this.settings.enabled && hasBlockedKeyword(extractMessageText(row), this.settings);
      (row as HTMLElement).style.display = blocked ? 'none' : '';
      if (blocked) moveKept(row, matchesMessageRow, pickInjectionTarget);
    }
    // A deleted line kept on screen has words of its own, which the row it hangs in does not say.
    filterKept(root, (text) => this.settings.enabled && hasBlockedKeyword(text, this.settings));
  }

  /**
   * Reading target, resolves the 'auto' sentinel to the user's browser language.
   *
   * ⚠️ Read from `this.settings.targetLang`, NEVER `this.effTarget`. Referencing the
   * getter from inside itself is infinite recursion (`RangeError: Maximum call stack`).
   * That exact typo shipped in v2.1.0 to v2.2.0 and silently broke ALL incoming translation
   * (`prepare()` threw on every message; the rejection was swallowed by the observer's
   * `void onDomMessage(...)`). See pipeline.test.ts + docs/postmortem-2026-06-03-efftarget-recursion.md.
   */
  private get effTarget(): string {
    return this.settings.targetLang === 'auto' ? resolveBrowserLang() : this.settings.targetLang;
  }

  /**
   * Cheap filters + one detection. Everything before the detection stays
   * synchronous, so the dedup slot is claimed in arrival order. Returns the
   * line left alone, with its reason and statistics group.
   */
  private async prepare(
    rawText: string,
    meta: { rowElement: Element; username: string; channel: string; isBot: boolean },
  ): Promise<Prepared | Skip> {
    // An empty reason means "skipped, but there is nothing worth telling this
    // line about": the two gates below are about the whole tab, not the message.
    if (!this.settings.enabled) return leave('');
    // Live visibility gate, read document.hidden each message so a backgrounded
    // tab never translates (no quota burn), with no stuck-paused state.
    if (this.settings.pauseWhenHidden && typeof document !== 'undefined' && document.hidden) {
      return leave('');
    }
    const dropped = shouldDropByUserOrChannel(meta, this.settings);
    if (dropped) return leave(dropReasons()[dropped] ?? dropped, 'skip_rule');

    // Per-user dedup: if this user just sent the exact same message, skip it.
    // Common in chat spam, saves a provider call + avoids duplicate translations.
    // A repeat only while the line it repeats is still on screen: the same message drawn again
    // after a scroll, or asked again after a cooldown, is not one. A replay loops its lines.
    const dedupKey = meta.username.toLowerCase();
    if (dedupKey && !isReplayRow(meta.rowElement)) {
      const last = this.userDedup.get(dedupKey)?.deref();
      // An older line read again (another language, a scroll up) repeats nothing said after it.
      const later = last !== undefined && (meta.rowElement.compareDocumentPosition(last) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
      if (last?.isConnected && !later && !isDeletedRow(last) && last !== meta.rowElement && extractMessageText(last) === rawText) {
        return leave(localised('skipDuplicate', 'the same user just sent this'), 'skip_filter');
      }
      this.userDedup.set(dedupKey, new WeakRef(meta.rowElement));
    }

    const parsed = parseChatContent(rawText).realText;
    if (isBareCommand(parsed)) return leave(localised('skipCommand', 'it is a command for a chat bot'), 'skip_filter');
    const realText = trimForEngine(parsed);
    if (chatLength(realText) < this.settings.minTextLength) {
      return leave(`it is shorter than your ${this.settings.minTextLength} character minimum`, 'skip_filter');
    }
    if (realText.length > MAX_TEXT_LENGTH) return leave(localised('skipTooLong', 'it is longer than the size limit'), 'skip_filter');
    if (isNoise(realText)) return leave(localised('skipNoise', 'it is only emoji, symbols or laughter'), 'skip_filter'); // kkkk / rsrs / xd / digits
    if (isSlangOnly(realText)) return leave(localised('skipSlang', 'it is only chat slang'), 'skip_filter'); // poggers / copium / kekw …

    const detected = await detectLanguageWithBrowser(realText);
    // Three exits can end a line for "already readable", and they are not the
    // same event: two of them decide here without asking anyone, the third is
    // the service answering after the call was made. Each says which it is, or
    // the Debug tab shows two verdicts for what looks like one case.
    if (this.settings.ignoreEnglish && this.effTarget === 'en' && detected === 'en' && !hasNonEnglishLetter(realText)) {
      return leave(localised('skipEnglish', 'it looks like English and you asked to skip English'), 'skip_lang');
    }
    // This one deletes the line. It gets the looked-up answer, never the guessed
    // one, and that is the whole difference between a message the reader skips
    // and a message the reader never knew existed.
    //
    // What it used to get: `detected`, franc included. Measured against 5040
    // Tatoeba sentences in 42 languages (src/content/langMatrix.test.ts), franc
    // included is wrong on 24 percent of all lines and 29 percent of the short
    // ones a chat is made of. Every one of those wrong answers naming language T
    // is a line deleted from the screen of every reader reading in T: 133 lines
    // for a Spanish reader, 110 for a French one, 126 for a Swedish one, 1217 in
    // total. On the looked-up answer the same count is 90, a 93 percent drop,
    // and what is left is almost all Bulgarian and Ukrainian read as Russian by
    // the Cyrillic rule, which is a rule to sharpen rather than a guess to stop
    // trusting.
    //
    // The cost is the other direction and it is small: a line genuinely in the
    // reader's language that only franc recognised now goes to the engine and
    // comes back identical, caught by the `tt === real` check after the call. A
    // wasted request against a message restored.
    //
    // The two neighbours above and below deliberately keep `detected`:
    //   ignoreEnglish, because measured on the same corpus the safe answer names
    //   only 1 English line in 120 against 78 for franc, so switching it would
    //   send two thirds of a genuinely English chat to the engine to save the 48
    //   foreign lines franc miscalls English. Bad trade, and revisit it when the
    //   short-word table covers more than six languages.
    //   shouldDropBySourceLang, because it drops on `lang_unknown`, so feeding it
    //   a quieter detector makes it delete MORE for anyone who set an allowlist.
    //   That one needs its semantics rethought, not its input swapped.
    // The prior belongs to one channel: a new channel starts it over.
    if (meta.channel !== this.priorChannel) {
      this.prior.reset();
      this.priorChannel = meta.channel;
    }
    const hint = confidentLanguage(realText);
    this.prior.observe(hint);
    if (skipOnHintForStream(hint, this.effTarget, realText, this.prior.family(), this.prior.cantonese())) {
      return leave(localised('skipSameLang', 'it is already in your language'), 'skip_lang');
    }
    const byLang = shouldDropBySourceLang(detected, this.settings);
    if (byLang) return leave(dropReasons()[byLang] ?? byLang, 'skip_rule');

    // "ngl", "idc", "lmk" reach a reader in another language as they are, or as
    // something else. Spelled out, the engine translates what was said. Same
    // English gate as the skip above, so a Polish `w` or a French `l` stays.
    // Other languages spell out only on the looked-up answer, never on franc's guess.
    // Names the engines mistranslate leave as placeholders, after detection read the line as written.
    const typed = lowerShouted(realText, hint);
    const real = protectNames(
      this.effTarget !== 'en' && detected === 'en' && !hasNonEnglishLetter(realText)
        ? spellOutAbbreviations(typed)
        : spellOutForLanguage(typed, hint),
    );
    return { real, detected, hint: sourceHintForStream(hint, realText, this.prior.family(), this.prior.cantonese()) };
  }

  async onDomMessage(msg: IncomingDomMessage): Promise<void> {
    // Set both ways: the virtual scroller recycles rows, so a row hidden for a
    // blocked line must come back when it carries the next one.
    const blocked = this.settings.enabled && hasBlockedKeyword(msg.text, this.settings);
    (msg.rowElement as HTMLElement).style.display = blocked ? 'none' : '';
    if (blocked) return;
    const rowText = extractMessageText(msg.rowElement);
    const prepared = await this.prepare(msg.text, msg);
    // The detection can take a few milliseconds on Firefox, long enough for the
    // scroller to hand this row to another message, whose reason this is not.
    const sameRow = extractMessageText(msg.rowElement) === rowText;
    // Both drops are the allowlist's doing: lang_unknown only fires when one is set.
    // Looked up only for a line that was dropped: a translated line, the common one, builds nothing.
    const reasons = 'reason' in prepared ? dropReasons() : undefined;
    const byLang = reasons !== undefined && 'reason' in prepared && (prepared.reason === reasons.lang_not_allowed || prepared.reason === reasons.lang_unknown);
    if (byLang || (!('reason' in prepared) && this.settings.sourceLangAllowlist.length > 0)) {
      this.langMark(msg.channel, byLang);
    }
    if ('reason' in prepared) {
      if (sameRow) this.skip(msg, prepared.reason, prepared.group);
      return;
    }
    // This line is going to be translated, so drop any reason left on it by the
    // message that used this row before the virtual scroller recycled it.
    if (sameRow) this.skip(msg, '');
    const { real, detected, hint } = prepared;
    const target = this.effTarget;
    this.noteAsk(msg);

    // ── 0. In-tab memory cache: instant, zero round-trip ──
    const mem = memCache.get(real, target);
    if (mem) {
      // stats.ts counts one totalCacheHits for both tiers, so nothing says
      // whether this in-tab map earns its size or the SW cache does all the work.
      if (__KT_METRICS__) metrics.count('cache.mem.hit');
      this.applyTranslation(msg, real, mem, { store: false });
      return;
    }
    if (__KT_METRICS__) metrics.count('cache.mem.miss');

    // ── 1. On-device (Chrome; absent on Brave → straight to cloud) ──
    //
    // The on-device engine has no auto-detect: it translates from whatever
    // source it is told. It is told the looked-up language, or franc's guess
    // when that guess is English. Any other guess goes to the cloud, which
    // detects per line. Measured on the chat corpus, franc's non-English guesses
    // name the wrong language on 166 of 264 lines (Tatoeba: 470 of 834):
    // Danish as Swedish or Dutch, Catalan as Spanish. On device that is a line
    // translated from a language it is not in, or returned unchanged and
    // dropped, and a model downloaded for a language nobody wrote. English guesses are kept: nearly
    // every English line is a guess, 74 of 109 were right on the corpora, more
    // on a chat that is mostly English. local-only has no cloud, so it keeps
    // the guess as before.
    const localSource =
      hint ?? (detected === 'en' || this.settings.engineMode === 'local-only' ? detected : undefined);
    if (
      this.settings.localEnabled &&
      this.settings.engineMode !== 'cloud-first' &&
      localSource &&
      localEngine.present()
    ) {
      localEngine.noteSeen(localSource, target);
      if (localEngine.isReady(localSource, target)) {
        showLoading(msg.injectionTarget);
        const t0 = performance.now();
        try {
          const translatedText = await localEngine.translate(localSource, target, real);
          // Handed back as is, usually because the guessed source was wrong. The
          // cloud detects per line, so local-first asks it instead of skipping.
          // local-only has nowhere else to ask and keeps the skip below.
          if (this.settings.engineMode !== 'local-only' && translatedText.trim().toLowerCase() === real.trim().toLowerCase()) {
            if (__KT_METRICS__) metrics.count('local.same.toCloud');
          } else {
            this.applyTranslation(msg, real, { translatedText, detectedLang: localSource, provider: 'local' }, { store: true });
            // Seen to painted, on device. `e2e.cloud` in translateAndApply is the
            // same span for the other path, so the two are directly comparable.
            // local-first has been the default since it shipped and nothing has
            // ever measured whether it is the faster one.
            if (__KT_METRICS__) metrics.timing('e2e.local', performance.now() - t0);
            void send({ type: 'stats.local', payload: { lang: localSource, chars: real.length } }).catch(() => undefined);
            return;
          }
        } catch (err: unknown) {
          log.debug('local translate failed, falling back', err);
        }
      } else if (this.settings.engineMode === 'local-only') {
        this.skip(msg, localised('skipNoModel', 'there is no on device model for its language yet'), 'skip_no_model');
        removeAllArtifacts(msg.injectionTarget);
        return;
      }
    }

    if (this.settings.engineMode === 'local-only') {
      this.skip(msg, localised('skipNoModel', 'there is no on device model for its language yet'), 'skip_no_model');
      removeAllArtifacts(msg.injectionTarget);
      return;
    }

    // ── 2. Hover-to-translate: just show a placeholder, translate on hover ──
    if (this.settings.displayStyle === 'hover') {
      // Nothing is asked yet: a "…" here is the previous message's, and its answer leaves this row alone.
      msg.injectionTarget.querySelector('.kt-loading')?.remove();
      armHoverTranslate(msg.injectionTarget, () => {
        void this.translateAndApply(msg, real, detected, hint);
      });
      return;
    }

    // ── 3. Cloud chain (coalesced + batched in the SW) ──
    void this.translateAndApply(msg, real, detected, hint);
  }

  /** Shared cloud translate + apply, used by both normal flow and hover-to-translate. */
  private async translateAndApply(msg: IncomingDomMessage, real: string, sourceLang?: string, hint?: string): Promise<void> {
    // Set again here: a line armed for hover can be asked long after it was read.
    const target = this.effTarget;
    this.noteAsk(msg);
    // Put on at once, "…" flashed on every line over the channel budget, whose
    // refusal comes back in milliseconds: two layouts a line for nothing.
    // Not on a row that no longer holds this message (deleted, redrawn): no answer would take it off.
    const loading = setTimeout(() => {
      if (target === this.effTarget && !this.rowRecycled(msg)) showLoading(msg.injectionTarget);
      // A reader who hovered a line to have it translated is watching that line: tell them sooner.
    }, this.settings.displayStyle === 'hover' ? 250 : LOADING_DELAY_MS);
    // Counterpart of `e2e.local`. This span covers the whole round trip the
    // reader waits through: coalescing window, SW cache lookup, provider call and
    // every fallback the chain walked. Not the provider latency the SW records,
    // which is only the last hop of it.
    const t0 = performance.now();
    // Only tell the engine the source language when we looked it up rather than
    // guessed it. A guessed `sl` makes the engine translate from the wrong
    // language, and the result is either dropped for matching the original or
    // shown while saying something else.
    const outcome = await this.requestCloud(real, target, msg.channel, false, hint);
    clearTimeout(loading);
    // The reader changed language meanwhile: neither this answer nor its error is for this row any more.
    if (target !== this.effTarget) return this.leaveStale(msg);
    if ((!outcome || (!outcome.ok && outcome.error.code !== 'channel_budget')) && (await this.answerOnDevice(msg, real, sourceLang, hint))) return;
    // Again: the model took its time too.
    if (target !== this.effTarget) return this.leaveStale(msg);
    if (!outcome) {
      this.showFailure(msg, real);
      return;
    }
    if (!outcome.ok) {
      // #7, Toast on notable failures (max 1 per 30s to avoid spam).
      const code = outcome.error.code;
      // Budget saturation is a fact about the channel, not about this line: on a
      // fast chat every message over the cap would carry its own red marker and
      // say the same thing hundreds of times. Report it once, on the bar, and
      // leave the line bare. Every other reason keeps its per-line marker.
      if (code === 'channel_budget') {
        showThrottleIndicator(true);
        // One timer, re-armed: the hourglass goes 5 s after the LAST refusal.
        // A timer per refusal ran hundreds a minute at twice the budget, each
        // taking the hourglass off while the next refusal put it back.
        clearTimeout(this.throttleTimer);
        this.throttleTimer = setTimeout(() => showThrottleIndicator(false), THROTTLE_HOLD_MS);
        this.clearRow(msg);
        return;
      }
      if (code === 'saturated') {
        // Every provider is cooling down: a fact about the moment, not about this line.
        // The worker asked nothing of them. The line stays bare, with no error and no
        // request, so the scroll-stop and tab-return sweeps hand it back once the
        // cooldown is over, instead of a red marker that nothing ever re-runs.
        this.maybeToast(localised('toastAllDown', 'Every translation provider is down. Retrying shortly.'));
        this.clearRow(msg);
        return;
      }
      if (code === 'no_provider') {
        this.maybeToast(localised('toastAllDown', 'Every translation provider is down. Retrying shortly.'));
      } else if (code === 'quota' || outcome.error.message?.includes('quota')) {
        this.maybeToast(
          localised('toastQuota', '$PROVIDER$ quota reached. Falling back to the next provider.', [
            outcome.error.provider ?? 'Provider',
          ]),
        );
      }
      this.showFailure(msg, real);
      return;
    }
    this.applyTranslation(msg, real, outcome.result, { store: true });
    // Only the success path is timed. A line that ended on showError never
    // reached the reader, and folding those into the same series would drag the
    // median toward a latency nobody actually waited for a translation through.
    if (__KT_METRICS__) metrics.timing('e2e.cloud', performance.now() - t0);
    if (__KT_METRICS__) metrics.count(outcome.result.cached ? 'cache.sw.hit' : 'cache.sw.miss');
  }

  /** Cloud-first's fallback, under the same rule as local-first for which lines a model may take. */
  private async answerOnDevice(msg: IncomingDomMessage, real: string, sourceLang?: string, hint?: string): Promise<boolean> {
    const source = hint ?? (sourceLang === 'en' ? sourceLang : undefined);
    if (this.settings.engineMode !== 'cloud-first' || !this.settings.localEnabled || !source || !localEngine.present()) return false;
    localEngine.noteSeen(source, this.effTarget);
    if (!localEngine.isReady(source, this.effTarget)) return false;
    try {
      const translatedText = await localEngine.translate(source, this.effTarget, real);
      this.applyTranslation(msg, real, { translatedText, detectedLang: source, provider: 'local' }, { store: true });
      void send({ type: 'stats.local', payload: { lang: source, chars: real.length } }).catch(() => undefined);
      return true;
    } catch (err: unknown) {
      log.debug('on-device fallback failed', err);
      return false;
    }
  }

  /**
   * Second and last attempt, on the flattened text, after the engine returned the
   * line unchanged. `noCache` because the cache would hand back the same refusal,
   * and `normalized` so a second refusal ends as a skip instead of looping.
   */
  private async retryNormalized(msg: IncomingDomMessage, flat: string): Promise<void> {
    const target = this.effTarget;
    await ensureLid(flat);
    const outcome = await this.requestCloud(flat, target, msg.channel, true, confidentLanguage(flat));
    if (target !== this.effTarget) return this.leaveStale(msg);
    if (!outcome?.ok) {
      if (this.leaveRecycled(msg)) return;
      this.skip(msg, localised('skipSame', 'the translation came back the same as the original'), 'skip_engine_same');
      removeAllArtifacts(msg.injectionTarget);
      return;
    }
    if (__KT_METRICS__) metrics.count('retry.normalized.answered');
    this.applyTranslation(msg, flat, outcome.result, { store: true, normalized: true });
  }

  /**
   * The engine guessed a language and handed the line back. The channel's own
   * language is the one other guess worth a request, unless it is the one the
   * engine just tried or the reader's, and a single word is not enough to say,
   * except against an answer already in doubt.
   * Measured on real chat: fires on 23 lines of 577, 13 change, 10 better, 2 worse.
   */
  private channelLangToAsk(channel: string, real: string, detected: string, doubt: boolean): string | undefined {
    if (this.channelLang?.slug !== channel || confidentLanguage(real)) return undefined;
    const { lang } = this.channelLang;
    const base = (code: string) => code.split('-')[0];
    if ((!doubt && real.trim().split(/\s+/).length < 2) || base(lang) === base(detected) || base(lang) === base(this.effTarget)) return undefined;
    return lang;
  }

  /** `first` is the answer in hand: a second request refused falls back on it. */
  private async retryInChannelLanguage(msg: IncomingDomMessage, real: string, lang: string, first: RawResult): Promise<void> {
    // Forced in this channel's language: never overwrite the shared cross-channel cache.
    const outcome = await this.requestCloud(real, this.effTarget, msg.channel, true, lang, true);
    if (__KT_METRICS__ && outcome?.ok) metrics.count('retry.channel.answered');
    this.applyTranslation(msg, real, outcome?.ok ? outcome.result : first, { store: false, normalized: true, channelAsked: true });
  }

  /** ⟳ button: re-translate ignoring caches (and skip the same-lang guard). */
  private async forceRetranslate(msg: IncomingDomMessage, real: string): Promise<void> {
    showLoading(msg.injectionTarget);
    const target = this.effTarget;
    this.noteAsk(msg);
    const outcome = await this.requestCloud(real, target, msg.channel, true);
    if (target !== this.effTarget) return this.leaveStale(msg);
    if (!outcome || !outcome.ok) {
      // A failed retry must not delete the button that started it.
      this.showFailure(msg, real);
      return;
    }
    this.applyTranslation(msg, real, outcome.result, { store: true, force: true });
  }


  private async requestCloud(
    text: string,
    target: string,
    channel: string,
    noCache: boolean,
    sourceLang?: string,
    skipCacheWrite = false,
  ): Promise<TranslationOutcome | undefined> {
    try {
      // The whole round trip to the worker and back. Measured against
      // `leg.sw.total`, which the worker records for its own share: the
      // difference is message transport plus, in MV3, waking a worker that the
      // browser may have killed since the last line.
      // Bounded: a worker that never answers would keep the row on "…" and this
      // message alive for the life of the page. Past the deadline the line takes
      // the failure path and its retry button.
      const call = (): Promise<Awaited<ReturnType<typeof send>> | undefined> => withinDeadline(send({
        type: 'translate',
        payload: {
          messageId: 'dom',
          text,
          targetLang: target,
          channel,
          ...(sourceLang ? { sourceLangHint: sourceLang } : {}),
          ...(noCache ? { noCache: true } : {}),
          ...(skipCacheWrite ? { skipCacheWrite: true } : {}),
        },
      }), CLOUD_ANSWER_DEADLINE_MS);
      const res = __KT_METRICS__ ? await metrics.measure('leg.roundtrip', call) : await call();
      return res?.type === 'translate.result' ? res.payload : undefined;
    } catch (err: unknown) {
      log.warn('cloud translate failed', err);
      return undefined;
    }
  }

  private noteAsk(msg: IncomingDomMessage): void {
    this.askedIn.set(msg, this.effTarget);
    this.lastAsk.set(msg.injectionTarget, msg);
  }

  /**
   * An answer for a language no longer read. A change made while translation is paused re-runs no
   * row: the "…" goes here, or the sweeps would take the line for one still waiting.
   */
  private leaveStale(msg: IncomingDomMessage): void {
    if (this.lastAsk.get(msg.injectionTarget) === msg) msg.injectionTarget.querySelector('.kt-loading')?.remove();
  }

  private applyTranslation(
    msg: IncomingDomMessage,
    real: string,
    result: RawResult,
    opts: { store: boolean; force?: boolean; normalized?: boolean; channelAsked?: boolean },
  ): void {
    // Everything from having the text to it being on screen: the recycled-row
    // rescue below walks the panel, and injection touches the DOM of a page we do
    // not control. Cheap in theory, never measured, and it sits inside the 780ms
    // that the provider call does not account for.
    const paintT0 = performance.now();
    try {
      this.applyTranslationInner(msg, real, result, opts);
    } finally {
      if (__KT_METRICS__) metrics.timing('leg.inject', performance.now() - paintT0);
    }
  }

  private applyTranslationInner(
    msg: IncomingDomMessage,
    real: string,
    result: RawResult,
    opts: { store: boolean; force?: boolean; normalized?: boolean; channelAsked?: boolean },
  ): void {
    // Asked before the reader changed language: showing or caching it would put the old language
    // on a row the change is re-running, and under the new language's cache key.
    const asked = this.askedIn.get(msg);
    if (asked !== undefined && asked !== this.effTarget) return this.leaveStale(msg);
    // Every caller reaches here, the tab cache and the service worker cache included, so a
    // bad `en` verdict that was stored earlier is dropped on the way back in. Before the
    // deleted line below, which would lose a real translation to it.
    result = { ...result, detectedLang: trustedVerdict(result.detectedLang, real) ?? 'auto' };
    // If the original row was recycled by virtual scroll, try to find another
    // visible row that still holds the same text and inject there instead of
    // silently dropping the translation we just paid for.
    if (this.rowRecycled(msg)) {
      this.translateDeleted(msg, real, result);
      const rescued = this.findRowWithText(msg.text);
      if (!rescued) {
        // Paid for, nowhere to put it, and not kept either: the cache write
        // sits below this return. How often that happens is the difference
        // between a detail and a leak.
        if (__KT_METRICS__) metrics.count('drop.recycled.unrescued');
        return;
      }
      msg = { ...msg, rowElement: rescued.row, injectionTarget: rescued.target };
      this.noteAsk(msg);
    }
    const tt = applyUserGlossary(restoreNames(result.translatedText, real), this.settings.glossary);
    if (!tt) {
      this.skip(msg, localised('skipGlossary', 'your glossary emptied the translation'), 'skip_rule');
      removeAllArtifacts(msg.injectionTarget);
      return;
    }
    if (!opts.force) {
      if (skipOnVerdictForStream(result.detectedLang, this.effTarget, this.settings.ignoreEnglish, real, confidentLanguage(real), this.prior.family(), this.prior.cantonese())) {
        this.skip(msg, localised('skipDetected', 'the translation service found it was already in your language'), 'skip_engine_same');
        removeAllArtifacts(msg.injectionTarget);
        return;
      }
      const same = readsTheSame(tt, restoreNames(real, real));
      const home = this.channelLang?.slug === msg.channel ? this.channelLang.lang : undefined;
      const doubt = !same && !opts.channelAsked && home !== undefined && !confidentLanguage(real) && isDoubtfulVerdict(result.detectedLang, real, home);
      if (same || doubt) {
        // The engine handed the line straight back. On stretched chat that is
        // usually why: "BINNNNNNNGOOOOOOO" and "muuuuy biennnn" both return
        // unchanged, and flattened they come back as "BINGO" and "très bien".
        // Retrying here rather than flattening every line up front is deliberate:
        // Google already copes with some stretching, and normalising first turns
        // "sooo goood" from "tellement bon" into "alors mon Dieu". After a refusal
        // there is nothing left to spoil.
        const flat = normalizeElongation(real);
        if (same && !opts.normalized && flat !== real && flat.length > 0) {
          if (__KT_METRICS__) metrics.count('retry.normalized');
          void this.retryNormalized(msg, flat);
          return;
        }
        const channelLang = opts.channelAsked ? undefined : this.channelLangToAsk(msg.channel, real, result.detectedLang, doubt);
        if (channelLang) {
          if (__KT_METRICS__) metrics.count('retry.channel');
          void this.retryInChannelLanguage(msg, real, channelLang, result);
          return;
        }
        // Nothing to ask again: the channel writes the language the reader reads.
        const own = doubt && isSameLanguageAsTarget(home, this.effTarget);
        if (same || own) {
          // Per provider, so a handed-back line can be told apart by who refused it.
          if (__KT_METRICS__) metrics.count(`skipSame.${result.provider}`);
          this.skip(msg, own ? localised('skipSameLang', 'it is already in your language') : localised('skipSame', 'the translation came back the same as the original'), 'skip_engine_same');
          removeAllArtifacts(msg.injectionTarget);
          return;
        }
      }
    }
    if (opts.store) {
      // A hit rate of zero says nothing on its own: never written and never
      // asked again look identical from the read side.
      if (__KT_METRICS__) {
        metrics.count('cache.mem.store');
        metrics.timing('cache.mem.size', memCache.size());
      }
      // Before the glossary: a replay passes through the line above again, and a
      // glossary changed since applies to it. Names are restored so the compose
      // path, which reads this same cache, never shows a placeholder.
      memCache.set(real, this.effTarget, {
        translatedText: restoreNames(result.translatedText, real),
        detectedLang: result.detectedLang,
        provider: result.provider,
      });
    }
    const mentions = mentionsOf(msg.text);
    const full: TranslationResult = {
      messageId: msg.id,
      translatedText: mentions.length > 0 ? `${mentions.join(' ')} ${tt}` : tt,
      detectedLang: result.detectedLang,
      provider: result.provider,
      cached: false,
    };
    inject(msg.injectionTarget, full, this.settings, () => void this.forceRetranslate(msg, real), msg.text);
    this.note(real, 'translated');
    incrementFloatingCount();
    updateActiveProvider(result.provider);
    // Provider switch notification.
    if (this.lastProvider && this.lastProvider !== result.provider) {
      this.maybeToast(localised('toastSwitched', 'Switched to $PROVIDER$', [result.provider]));
    }
    this.lastProvider = result.provider;
  }

  /** Track provider switches to notify the user. */
  private lastProvider: string | undefined;

  /** #7, Rate-limited toast: max 1 every 30s. */
  private lastToastMs = 0;
  private maybeToast(msg: string): void {
    if (Date.now() - this.lastToastMs < 30_000) return;
    this.lastToastMs = Date.now();
    showToast(msg);
  }

  /** Virtual-scroll guard: row reused for a newer message while we awaited. */
  private rowRecycled(msg: IncomingDomMessage): boolean {
    // A deleted row can keep its words on screen (7TV), so the text check alone would let the translation land.
    return !msg.rowElement.isConnected || extractMessageText(msg.rowElement) !== msg.text || isDeletedRow(msg.rowElement);
  }

  /** The line was deleted while its answer was on the way: what is kept of it still takes the translation. */
  private translateDeleted(msg: IncomingDomMessage, real: string, result: RawResult): void {
    const tt = applyUserGlossary(restoreNames(result.translatedText, real), this.settings.glossary);
    if (!tt || readsTheSame(tt, restoreNames(real, real)) || isSameLanguageAsTarget(result.detectedLang, this.effTarget)) return;
    translateKept(msg.rowElement, msg.text, [...mentionsOf(msg.text), tt].join(' '));
  }

  /** The error and its retry, unless the row went to another message while the answer was on its way. */
  private showFailure(msg: IncomingDomMessage, real: string): void {
    if (this.leaveRecycled(msg)) return;
    showError(msg.injectionTarget, localised('errTranslateFailed', 'Translation failed'), () => void this.forceRetranslate(msg, real));
  }

  /** Leave the line bare, under the same rule: what a recycled row shows belongs to its new message. */
  private clearRow(msg: IncomingDomMessage): void {
    if (!this.leaveRecycled(msg)) removeAllArtifacts(msg.injectionTarget);
  }

  /** True when the row holds another message by now. Only our own "…" is taken back, unless the new message asked since: it is waiting under its own. */
  private leaveRecycled(msg: IncomingDomMessage): boolean {
    if (!this.rowRecycled(msg)) return false;
    this.leaveStale(msg);
    return true;
  }

  /** Scan visible rows for one that still holds the given text (recycled-row rescue). */
  private findRowWithText(text: string): { row: Element; target: Element } | undefined {
    const rows = [...document.querySelectorAll(CHAT_PANEL_SELECTOR)].flatMap((panel) => findAllRows(panel));
    // Every row on screen is asked, and reading one properly is what costs: a row without the first word is not it.
    const word = text.split(' ', 1)[0]!;
    for (const row of rows) {
      if (row.textContent?.includes(word) && extractMessageText(row) === text && !row.querySelector(HANDLED_SELECTOR)) {
        const target = pickInjectionTarget(row);
        return { row, target };
      }
    }
    return undefined;
  }
}
