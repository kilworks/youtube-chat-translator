import type { Settings } from '~/shared/settings';
import type { Decision } from '~/shared/messages';
import type { ProviderId, TranslationOutcome, TranslationResult } from '~/shared/types';
import type { SkipCounter } from '~/shared/usage';
import { CLOUD_ANSWER_DEADLINE_MS, MAX_TEXT_LENGTH } from '~/shared/constants';
import { rootLogger } from '~/shared/logger';
import { send } from '~/shared/messages';
import { applyUserGlossary, applyWholeGlossary, glossaryWithMarks, isSlangOnly, protectNames, restoreNames } from '~/shared/glossary';
import { asRead, lowerShouted } from '~/shared/normalize';
import { hasBrackets, linkFree, linkMark, placeholders, placeLinks, trimAroundMarks, wordsAlone } from '~/shared/links';
import { phraseLanguage, rowLanguage } from '~/shared/transliterationGuard';
import { createMetrics } from '~/shared/metrics';
import { CYRILLIC_LANGS, isSharedCyrillic } from '~/shared/languages';
import { isAsking, whileAsking, withinDeadline } from './asking';
import { parseChatContent } from './emoteParser';
import { KeptWords } from './keptWords';
import { countUsage } from './usage';
import { sayOnBar } from './barNews';
import { spellOutAbbreviations, spellOutForLanguage } from './abbreviations';
import { saySlangLine, saySlangWords } from './chatSlang';
import { CHAT_PANEL_SELECTOR, extractEmoteNames, extractDisplayName, extractMessageText, extractUsername, findAllRows, isDeletedRow, isReplayRow, matchesMessageRow, pickInjectionTarget } from './selectors';
import { confidentLanguage, detectLanguageWithBrowser, ensureLid, guessedLoneWord } from './langDetect';
import { resolveBrowserLang } from '~/shared/languages';
import { isBareCommand } from './botCommand';
import { chatLength, FILTER_KEYS, hasBlockedKeyword, hasNonEnglishLetter, HAN_ONLY, isDoubtfulVerdict, isHiddenUser, isNoise, isReadLang, isSameLanguageAsTarget, normalizeElongation, readsTheSame, shouldDropBySourceLang, settingsDiffer, shouldDropByUserOrChannel, skipOnHintForStream, skipOnVerdictForStream, sourceHintForStream, JAJA_IS_A_WORD, trimForEngine, trustedVerdict } from './filters';
import { familyOf, StreamPrior } from './streamPrior';
import { HANDLED_SELECTOR, inject, incrementFloatingCount, armHoverTranslate, markSkipped, removeAllArtifacts, showError, showLangBlocked, showLoading, showThrottleIndicator, showToast, updateActiveProvider } from './injector';
import { dropKeptTranslations, filterKept, moveKept, translateKept } from './kept';
import { localEngine } from './localEngine';
import { memCache, type MemEntry } from './memcache';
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
/** Between two lines asked again after an outage: a service that just came back gets no burst. */
const REFUSED_ASK_MS = 500;
/** With no other line to ask with, one refused line tries again after this long: "Retrying shortly" has to be true on a quiet chat too. */
const REFUSED_PROBE_MS = 40_000;
/** Refusals about one line or one channel: the services are not down, and asking again would change nothing. */
const LINE_REFUSALS = new Set(['channel_budget', 'unsupported', 'empty', 'bad_request']);
/** Lines left because they are in the reader's language, with none translated, before the bar says so. */
const OWN_LANG_MIN = 3;
/** Lines throttled one after the other, with no translation in between, before the bar says the services are down. */
const THROTTLED_MIN = 3;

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
  /** `confidentLanguage` of the line as written. */
  sure: string | undefined;
  /** A line that was one slang expression, sent in plain words: its language, and the line as typed. */
  slang?: { language: string; typed: string };
  /** The engine's `sl`: the sure answer, or what the stream suggests. */
  hint: string | undefined;
}

/** A line left alone: the reason it shows, and its statistics group (none for a paused or hidden tab). */
interface Skip {
  reason: string;
  group?: SkipCounter;
  /** It is in the language the reader reads the chat in. */
  own?: boolean;
}
const leave = (reason: string, group?: SkipCounter): Skip => ({ reason, group });
const leaveOwn = (reason: string): Skip => ({ reason, group: 'skip_lang', own: true });

/** How the service came to name the language of an answer. */
type Origin = Pick<MemEntry, 'ownVerdict' | 'hint'>;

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

/** One word for three in many a service's answer. */
const CHINESE = new Set(['zh', 'zh-tw', 'yue']);

export class TranslationPipeline {
  private settings: Settings;
  /** Per-user dedup: skip identical messages spammed by the same user. */
  private userDedup = new Map<string, WeakRef<Element>>();
  private throttleTimer: ReturnType<typeof setTimeout> | undefined;
  // Kept with its slug, so an answer that lands after a channel change never serves the next channel.
  private channelLang: { slug: string; lang: string } | undefined;
  /** Language family of the open channel, from the sure answers seen so far; settles Han-only lines. */
  private readonly prior = new StreamPrior();
  /** Under which `asking` each message was asked: an answer for another one is stale. */
  private readonly askedIn = new WeakMap<IncomingDomMessage, string>();
  /** The last message asked for each place a translation goes: the "…" there is its own. */
  private readonly lastAsk = new WeakMap<Element, IncomingDomMessage>();
  /** Goes up when a filter changes: the lines are asked about again, so an answer still on its way is for nobody. */
  private filterRound = 0;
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
  /** Lines whose language only the service will name: the allowlist counts them once it answers. */
  private readonly langAwaited = new WeakSet<IncomingDomMessage>();
  /** Lines sent as plain words in place of slang. The language is known, so no answer is doubted for it. */
  private readonly slangIn = new WeakMap<IncomingDomMessage, NonNullable<Prepared['slang']>>();
  /** Lines whose language the service alone can say, asked past the caches. */
  private readonly askAnew = new WeakSet<IncomingDomMessage>();
  private langOn = false;
  private langShown = 0;

  private note(text: string, outcome: string): void {
    // Kept whole enough to be readable in full on hover. Still bounded, because
    // this text comes from a page we do not control.
    this.decisions.push({ at: Date.now(), text: text.slice(0, 200), outcome });
    if (this.decisions.length > DECISION_LOG_MAX) this.decisions.shift();
  }

  /** One line reached the allowlist on its channel; `dropped` when it was left. A line read again is not another one. */
  private langMark(msg: IncomingDomMessage, dropped: boolean): void {
    const { channel } = msg;
    if (channel !== this.langChannel) this.startLangWindow(channel);
    if (!this.firstCount(msg, this.langCounted)) return;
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
  resetLangBlocked(channel: string): void {
    this.startNews(channel);
    this.startLangWindow(channel);
  }

  private startLangWindow(channel = this.langChannel): void {
    this.langChannel = channel;
    this.langWindow = [];
    this.langCounted = new WeakMap();
    this.langOn = false;
    this.pushLangBlocked();
  }

  /** What the bar says while nothing is translated on this channel, see barNews.ts. Only the route changes the channel: a late answer for the last one says nothing here. */
  private news = { channel: '', own: 0, translated: false, down: false, throttled: 0 };
  private ownCounted = new WeakMap<Element, string>();
  /** Lines that wanted a translation, until they turn out not to: a chat in several languages is not the reader's. */
  private wanting = new Set<string>();

  private startNews(channel: string): void {
    this.news = { channel, own: 0, translated: false, down: false, throttled: 0 };
    this.ownCounted = new WeakMap();
    this.wanting.clear();
    this.tellBar();
  }

  private tellBar(): void {
    if (this.disposed) return;
    const { down, translated, own } = this.news;
    const mostlyOwn = own >= OWN_LANG_MIN && own >= OWN_LANG_MIN * this.wanting.size;
    sayOnBar(down ? 'down' : !translated && mostlyOwn ? 'own' : undefined);
  }

  /** A line of this channel left because it is in the reader's language (`own`), or one that wants a translation, or neither. */
  private noteLine(msg: IncomingDomMessage, kind: 'own' | 'wants' | 'neither'): void {
    // Once a line was translated the bar has its count, and nothing here changes it.
    if (msg.channel !== this.news.channel || this.news.translated) return;
    const line = `${msg.username}\n${msg.text}`;
    if (kind !== 'wants') this.wanting.delete(line);
    // Enough to know: an outage on a fast chat must not keep every line.
    else if (this.wanting.size < 200) this.wanting.add(line);
    if (kind === 'own' && this.firstCount(msg, this.ownCounted)) this.news.own++;
    this.tellBar();
  }

  private noteDown(down: boolean): void {
    this.news.down = down;
    this.tellBar();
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
   * The message each row was last counted for: a changed setting reads the lines on screen again,
   * and they are not new ones. Apart for each count: a line left alone, then translated once a
   * setting changed, is still one more on the bar. A translated line a setting then leaves alone
   * is not a skipped one in the statistics.
   */
  private readonly skipCounted = new WeakMap<Element, string>();
  private readonly shownCounted = new WeakMap<Element, string>();
  /** The same for the allowlist's window, started over with it. */
  private langCounted = new WeakMap<Element, string>();

  private wasCounted(msg: IncomingDomMessage, counted: WeakMap<Element, string>): boolean {
    return counted.get(msg.rowElement) === `${msg.username}\n${msg.text}`;
  }

  private firstCount(msg: IncomingDomMessage, counted: WeakMap<Element, string>): boolean {
    if (this.wasCounted(msg, counted)) return false;
    counted.set(msg.rowElement, `${msg.username}\n${msg.text}`);
    return true;
  }

  /**
   * Leave the reason on the line and remember it. An empty reason clears the
   * line, which every message about to be translated does, so a recycled row
   * never keeps the explanation of the message that used it before.
   */
  private skip(msg: IncomingDomMessage, reason: string, group?: SkipCounter, own = false): void {
    markSkipped(msg.injectionTarget, reason);
    // Only a line left alone counts. The empty reason that clears a recycled row runs for every
    // line about to be translated, and counting it made the report say 83 % of chat was skipped.
    if (group && !this.wasCounted(msg, this.shownCounted) && this.firstCount(msg, this.skipCounted)) {
      countUsage('skipped');
      countUsage(group);
    }
    if (reason) {
      this.note(msg.text, reason);
      // Left for want of a model, or by the allowlist: the reader still cannot read it.
      const wants = group === 'skip_no_model' || reason === dropReasons().lang_not_allowed;
      // Any other reason but the service's own says nothing of its language: a line sent twice still wants its translation.
      if (own || wants || group === 'skip_engine_same') this.noteLine(msg, own ? 'own' : wants ? 'wants' : 'neither');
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

  /** Replaced by a newer copy, whose bar and rows these are now: an answer still on its way starts nothing. */
  private disposed = false;

  /** The copy of the script this belongs to was replaced: stop the timer it started. */
  dispose(): void {
    this.disposed = true;
    clearInterval(this.dedupTimer);
    clearTimeout(this.refusedTimer);
    this.refused.clear();
    this.dedupTimer = undefined;
  }

  setChannelLang(slug: string, lang: string | undefined): void {
    this.channelLang = lang ? { slug, lang } : undefined;
  }

  /** The game played on `slug`, whose name is kept as typed in its chat. */
  setChannelGame(slug: string, game: string | undefined): void {
    this.keptWords.setGame(slug, game);
  }

  /** Names of this chat and the game, kept as typed. */
  private readonly keptWords = new KeptWords();
  /** The links of a line with the words kept beside them, as it went out. */
  private readonly keptLinks = new WeakMap<IncomingDomMessage, { links: string[]; typed: number }>();

  updateSettings(next: Settings): void {
    const before = this.settings;
    const read = this.effTarget;
    this.settings = next;
    if (settingsDiffer(before, next, FILTER_KEYS)) this.filterRound++;
    // Here and not with the rows run again: a kept line has no row left to run, or one that is deleted.
    if (read !== this.effTarget) dropKeptTranslations(document);
    if (read !== this.effTarget || before.engineMode !== next.engineMode) {
      this.startNews(this.news.channel);
    }
    // A changed allowlist makes the window it produced meaningless: start over.
    if (before.sourceLangAllowlist.join(',') !== next.sourceLangAllowlist.join(',')) this.startLangWindow();
    const hides = (s: Settings): string => JSON.stringify([s.enabled, s.blockedKeywords, s.hideBlockedUsers && s.blacklistUsers]);
    if (hides(before) !== hides(next)) {
      this.reapplyBlocked();
    }
  }

  /** Whether the reader's filters take this line off the screen: a blocked word, the name of an emote in `row`, or its author when asked. */
  private isHidden(text: string, username: string, row?: Element): boolean {
    if (!this.settings.enabled) return false;
    if (hasBlockedKeyword(text, this.settings) || isHiddenUser(username, this.settings)) return true;
    // An emote is a picture, so its name is not in the text. Read only when there is a word to look for.
    return row !== undefined && this.settings.blockedKeywords.length > 0 && extractEmoteNames(row).some((name) => hasBlockedKeyword(name, this.settings));
  }

  /**
   * A row that does not reach onDomMessage: it carries no words to translate (a lone emote, a deleted
   * line), or the words it had, and an emote may have been drawn since. Its author is still hidden when asked, and a row recycled for someone else shows
   * again. A deleted line of the author it was hidden for stays hidden: a word that hid it is no
   * longer there to be read. True when the row is to be read as a new message: hidden for an emote,
   * it came back with the same words and without it, and was never translated.
   */
  onWordlessRow(row: Element, deleted: boolean): boolean {
    const { blockedKeywords, hideBlockedUsers } = this.settings;
    // Asked at every change inside a row, our own included: nothing to hide, nothing to read.
    if (blockedKeywords.length === 0 && !hideBlockedUsers && (row as HTMLElement).style.display !== 'none') return false;
    const user = extractUsername(row) ?? '';
    const text = extractMessageText(row);
    const hidden = this.isHidden(text, user, row);
    const wasHidden = this.hiddenFor.has(row);
    if (hidden || !deleted || (user !== '' && this.hiddenFor.get(row) !== user)) this.setHidden(row, hidden, user);
    if (hidden) moveKept(row, matchesMessageRow, pickInjectionTarget);
    return wasHidden && !hidden && !deleted && text !== '' && row.querySelector(HANDLED_SELECTOR) === null;
  }

  /** Whose line each hidden row was hidden for. */
  private readonly hiddenFor = new WeakMap<Element, string>();

  private setHidden(row: Element, hidden: boolean, user: string): void {
    (row as HTMLElement).style.display = hidden ? 'none' : '';
    if (hidden) this.hiddenFor.set(row, user);
    else this.hiddenFor.delete(row);
  }

  /**
   * Hide or show every row already on screen for the current keywords and blocked users.
   *
   * Only new messages went through the check, so a keyword added while the
   * spam was on screen hid nothing that was there, and neither did the lines
   * present when the extension attached (measured on a live chat with the
   * keyword set: 6 to 7 matching lines stayed visible). Typing "!fish" is
   * what someone does once the chat is already full of it.
   */
  reapplyBlocked(root: ParentNode = document): void {
    for (const row of findAllRows(root)) {
      const user = extractUsername(row) ?? '';
      const blocked = this.isHidden(extractMessageText(row), user, row);
      this.setHidden(row, blocked, user);
      if (blocked) moveKept(row, matchesMessageRow, pickInjectionTarget);
    }
    // A deleted line kept on screen has words of its own, which the row it hangs in does not say.
    filterKept(root, (text, user) => this.isHidden(text, user));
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

  /** What a question depends on besides its line: once it differs, the line is read again. */
  private get asking(): string {
    return `${this.effTarget} ${this.filterRound}`;
  }

  /** Whether an answer asked under `asking` is no longer wanted. A deleted line is not read again: what is kept of it takes it, in the same language. */
  private outdated(msg: IncomingDomMessage, asking: string): boolean {
    return asking !== this.asking && !(asking.startsWith(`${this.effTarget} `) && this.rowRecycled(msg));
  }

  /** `answer`, its row left to it by the sweeps for as long as the question asked now is the one that counts for that row. */
  private whileWanted<T>(msg: IncomingDomMessage, answer: Promise<T>): Promise<T> {
    const asking = this.asking;
    return whileAsking(msg.rowElement, () => asking === this.asking && !this.rowRecycled(msg), answer);
  }

  /**
   * Cheap filters + one detection. Everything before the detection stays
   * synchronous, so the dedup slot is claimed in arrival order. Returns the
   * line left alone, with its reason and statistics group.
   */
  private async prepare(
    rawText: string,
    meta: IncomingDomMessage,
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

    // Someone of this chat named without the @, or the game: kept as typed, like a link (keptWords.ts).
    let typedLinks: number | undefined;
    const content = parseChatContent(rawText, hasBrackets(rawText) ? undefined : (text, links) => {
      const out = this.keptWords.keep(meta.channel, text, links);
      if (out.links.length > links.length) typedLinks = links.length;
      return out;
    });
    const kept = { text: content.linked, links: content.links };
    // Its capitals are only in the name shown, and say which name is two words: `BlueMoon` typed "bluemoon".
    const shown = extractDisplayName(meta.rowElement);
    this.keptWords.noteAuthor(meta.channel, shown?.toLowerCase() === meta.username.toLowerCase() ? shown : meta.username);
    const parsed = content.realText;
    if (isBareCommand(parsed)) return leave(localised('skipCommand', 'it is a command for a chat bot'), 'skip_filter');
    const realText = trimForEngine(parsed);
    if (chatLength(realText) < this.settings.minTextLength) {
      const floor = [String(this.settings.minTextLength)];
      return leave(localised('skipTooShort', 'it is shorter than your $COUNT$ character minimum', floor), 'skip_filter');
    }
    if (realText.length > MAX_TEXT_LENGTH) return leave(localised('skipTooLong', 'it is longer than the size limit'), 'skip_filter');
    if (isNoise(realText)) return leave(localised('skipNoise', 'it is only emoji, symbols or laughter'), 'skip_filter'); // kkkk / rsrs / xd / digits
    if (isSlangOnly(realText)) return leave(localised('skipSlang', 'it is only chat slang'), 'skip_filter'); // poggers / copium / kekw …

    const home = this.channelLang?.slug === meta.channel ? this.channelLang.lang : undefined;
    const plainly = this.settings.translateSlang;
    const detected = await detectLanguageWithBrowser(realText);
    // Three exits can end a line for "already readable", and they are not the
    // same event: two of them decide here without asking anyone, the third is
    // the service answering after the call was made. Each says which it is, or
    // the Debug tab shows two verdicts for what looks like one case.
    if (this.settings.ignoreEnglish && this.effTarget === 'en' && detected === 'en' && !hasNonEnglishLetter(realText)) {
      return leaveOwn(localised('skipEnglish', 'it looks like English and you asked to skip English'));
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
    //   shouldDropBySourceLang, because a line it leaves before the call costs
    //   nothing, and the lines no detector names go to the service, whose answer
    //   is asked the same question (leftByVerdict).
    // The prior belongs to one channel: a new channel starts it over.
    if (meta.channel !== this.priorChannel) {
      this.prior.reset();
      this.priorChannel = meta.channel;
    }
    const hint = confidentLanguage(realText);
    this.prior.observe(hint);
    if (skipOnHintForStream(hint, this.effTarget, realText, this.prior.family(), this.prior.cantonese())) {
      return leaveOwn(localised('skipSameLang', 'it is already in your language'));
    }
    // Never on `detected`: a guess would leave a message the reader cannot read.
    if (isReadLang(hint, this.settings) && skipOnHintForStream(hint, hint!, realText, this.prior.family(), this.prior.cantonese())) {
      return leave(localised('skipReadLang', 'you already read its language'), 'skip_lang');
    }
    // A lone word names no language, but guessed in the channel's own, which is the reader's too, it needs no request.
    const guess = hint === undefined && home !== undefined ? guessedLoneWord(realText) : undefined;
    if (guess !== undefined && isSameLanguageAsTarget(guess, home!)) {
      if (isSameLanguageAsTarget(guess, this.effTarget)) return leaveOwn(localised('skipSameLang', 'it is already in your language'));
      if (isReadLang(guess, this.settings)) return leave(localised('skipReadLang', 'you already read its language'), 'skip_lang');
    }
    const byLang = shouldDropBySourceLang(detected, this.settings);
    if (byLang) return leave(dropReasons()[byLang] ?? byLang, 'skip_rule');

    // A line that is one slang expression ("oh la vache", "que onda") goes out in plain words, its language told.
    // Not for a reader of that language or past the allowlist, nor beside a link, which the words alone would lose.
    const slang = plainly ? saySlangLine(realText, [hint, home]) : undefined;
    const wanted = slang && !isSameLanguageAsTarget(slang.language, this.effTarget) && !isReadLang(slang.language, this.settings) && !this.outside(slang.language);
    if (wanted && !parseChatContent(rawText).tokens.some((t) => t.kind === 'url')) {
      return { real: slang.text, detected, sure: hint, hint: slang.language, slang: { language: slang.language, typed: realText } };
    }

    // "ngl", "idc", "lmk" reach a reader in another language as they are, or as
    // something else. Spelled out, the engine translates what was said. Same
    // English gate as the skip above, so a Polish `w` or a French `l` stays.
    // Other languages spell out only on the looked-up answer, never on franc's guess.
    // Names the engines mistranslate leave as placeholders, after detection read the line as written.
    // A link leaves as a placeholder too, where the line had it, and comes back when the answer is
    // shown. A line with brackets of its own, or that placeholders push past the size limit, goes
    // without: its links then follow the translation.
    // A mark is letters: counted as a word, it had a lone word in capitals ("BANANA x.com/a") lowered.
    const shouted = lowerShouted(realText, hint) !== realText;
    // One word held to its end ("bravoOOOO") is lowered too, but only a whole line in capitals hides the names in it.
    const allCaps = shouted && realText === realText.toUpperCase();
    // The text leaves an emote out: said here, "ㅈㅅ" beside a skull must not read as "ㅈㅅ" alone.
    const asTyped = [rawText, ...extractEmoteNames(meta.rowElement)].join(' ');
    const engineText = (words: string): string => {
      const typed = shouted ? lowerShouted(words, hint) : words;
      if (!plainly) return protectNames(typed);
      return protectNames(
        this.effTarget !== 'en' && detected === 'en' && !hasNonEnglishLetter(realText)
          ? spellOutAbbreviations(typed)
          : saySlangWords(spellOutForLanguage(typed, hint), hint, allCaps, asTyped),
      );
    };
    // Only the text sent keeps its "jaja": everything above read the line without it.
    const withJaja = JAJA_IS_A_WORD.has(hint ?? home ?? '');
    const sentPart = (words: string): string => trimForEngine(words, withJaja);
    const linked = kept.links.length > 0 && !hasBrackets(rawText) ? placeholders(engineText(trimAroundMarks(kept.text, sentPart))) : undefined;
    const real = linked !== undefined && linked.length <= MAX_TEXT_LENGTH ? linked : engineText(sentPart(parsed));
    // Read again when the answer is shown: the names seen since must not move the marks.
    if (real === linked && typedLinks !== undefined) this.keptLinks.set(meta, { links: kept.links, typed: typedLinks });
    return { real, detected, sure: hint, hint: sourceHintForStream(hint, realText, this.prior.family(), this.prior.cantonese()) };
  }

  async onDomMessage(msg: IncomingDomMessage): Promise<void> {
    // Set both ways: the virtual scroller recycles rows, so a row hidden for a
    // blocked line must come back when it carries the next one.
    const blocked = this.isHidden(msg.text, msg.username, msg.rowElement);
    this.setHidden(msg.rowElement, blocked, msg.username);
    // The reason of the message this row held before is not this one's, once it is shown again.
    if (blocked) return markSkipped(msg.injectionTarget, '');
    const rowText = extractMessageText(msg.rowElement);
    const asking = this.asking;
    // Naming the language waits for the worker too, long when it wakes up and loads its model.
    const prepared = await this.whileWanted(msg, this.prepare(msg.text, msg));
    // A filter or the language changed during the detection: the line was read again since.
    if (asking !== this.asking) return;
    // The detection can take a few milliseconds on Firefox, long enough for the
    // scroller to hand this row to another message, whose reason this is not.
    const sameRow = extractMessageText(msg.rowElement) === rowText;
    // Looked up only for a line that was dropped: a translated line, the common one, builds nothing.
    const byLang = 'reason' in prepared && prepared.reason === dropReasons().lang_not_allowed;
    if (byLang || (!('reason' in prepared) && prepared.detected && this.settings.sourceLangAllowlist.length > 0)) {
      this.langMark(msg, byLang);
    }
    if ('reason' in prepared) {
      if (sameRow) this.skip(msg, prepared.reason, prepared.group, prepared.own);
      return;
    }
    // This line is going to be translated, so drop any reason left on it by the
    // message that used this row before the virtual scroller recycled it.
    if (sameRow) this.skip(msg, '');
    this.noteLine(msg, 'wants');
    const { real, detected, sure, hint: suggested, slang } = prepared;
    if (slang) this.slangIn.set(msg, slang);
    else this.slangIn.delete(msg);
    // A language only the stream suggests must not decide what happens to the line: the service would send it
    // back as its own answer. It is asked without it then, and past the caches, which may hold such an echo.
    const hint = suggested !== sure && (isReadLang(suggested, this.settings) || this.outside(suggested)) ? sure : suggested;
    // Only where the lists act on Chinese or Japanese: elsewhere either answer leads to the same place.
    const asksAnew = !sure && HAN_ONLY.test(real) && this.listsActOnHan();
    if (asksAnew) this.askAnew.add(msg);
    const localOnly = this.settings.engineMode === 'local-only';
    // Nobody named its language: the allowlist decides on the service's answer.
    if (!detected && this.settings.sourceLangAllowlist.length > 0) {
      if (msg.channel !== this.langChannel) this.startLangWindow(msg.channel);
      this.langAwaited.add(msg);
    }
    const target = this.effTarget;
    this.noteAsk(msg);

    // ── 0. In-tab memory cache: instant, zero round-trip ──
    const held = memCache.get(this.memKey(msg, real), target);
    // Asked again, the line still takes an answer in which the service named the language itself, or the one its own question would bring.
    const mem = asksAnew && !held?.ownVerdict && (hint === undefined || held?.hint !== hint) ? undefined : held;
    // A model's answer made before the lists changed: it may no longer take this line.
    const barred = mem?.provider === 'local' && (this.outside(mem.detectedLang) || (!localOnly && isReadLang(mem.detectedLang, this.settings)));
    if (mem && !barred) {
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
    // A guess naming a language the reader already reads goes to the cloud too: its answer can say so, ours cannot.
    // So does one the stream alone suggests.
    const alone = localOnly ? guessedLoneWord(real) : undefined;
    const localSource = localOnly ? ((suggested !== sure && this.outside(suggested) ? sure : suggested) ?? detected ?? (this.outside(alone) ? undefined : alone)) : this.modelSource(detected, hint);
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
            this.noteDown(false);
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
        if (asking !== this.asking) return this.leaveStale(msg);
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
      this.armHover(msg, () => void this.translateAndApply(msg, real, detected, hint));
      return;
    }

    // ── 3. Cloud chain (coalesced + batched in the SW) ──
    void this.translateAndApply(msg, real, detected, hint);
  }

  /** Translates when the pointer rests on the line. Off or paused it asks nothing, and stays armed for later. */
  private armHover(msg: IncomingDomMessage, ask: () => void): void {
    armHoverTranslate(msg.injectionTarget, () => {
      if (!this.settings.enabled) this.armHover(msg, ask);
      // Armed before the chat was kept on the device: read again, by the model. The options name no such line among those still sent.
      else if (this.settings.engineMode === 'local-only') void this.onDomMessage(msg);
      else ask();
    });
  }

  /** Shared cloud translate + apply, used by both normal flow and hover-to-translate. */
  private async translateAndApply(msg: IncomingDomMessage, real: string, sourceLang?: string, hint?: string): Promise<void> {
    // Set again here: a line armed for hover can be asked long after it was read.
    const target = this.effTarget;
    const asking = this.asking;
    this.noteAsk(msg);
    // Put on at once, "…" flashed on every line over the channel budget, whose
    // refusal comes back in milliseconds: two layouts a line for nothing.
    // Not on a row that no longer holds this message (deleted, redrawn): no answer would take it off.
    const loading = setTimeout(() => {
      if (asking === this.asking && !this.rowRecycled(msg)) showLoading(msg.injectionTarget);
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
    const outcome = await this.whileWanted(msg, this.requestCloud(real, target, msg.channel, this.askAnew.has(msg), hint, this.slangIn.has(msg)));
    clearTimeout(loading);
    // The reader changed language or a filter meanwhile: neither this answer nor its error is for this row any more.
    if (this.outdated(msg, asking)) return this.leaveStale(msg);
    if (outcome?.ok === false && outcome.error.code === 'disabled') return this.leaveUnread(msg);
    if ((!outcome || (!outcome.ok && outcome.error.code !== 'channel_budget')) && (await this.whileWanted(msg, this.answerOnDevice(msg, real, sourceLang, hint)))) return;
    // Again: the model took its time too.
    if (this.outdated(msg, asking)) return this.leaveStale(msg);
    // The bar says it by now, and the slow retry of a quiet chat is no news: no second notice.
    const quiet = this.askedBack.has(msg);
    if (!outcome?.ok) {
      const code = outcome?.error.code;
      const ofLine = code !== undefined && LINE_REFUSALS.has(code);
      // A passing throttle is not down either, nor the blank answer to one odd line, which comes under the same code.
      // Several lines in a row with no translation in between are an outage to whoever reads. One asked again is the same line.
      if (!ofLine && msg.channel === this.news.channel && (code !== 'rate_limit' || (!quiet && ++this.news.throttled >= THROTTLED_MIN))) this.noteDown(true);
      // Refused before any service was asked: a line asked again keeps its chance.
      const again = (code === 'channel_budget' || code === 'saturated') && this.askedBack.delete(msg);
      if (code !== 'channel_budget' || again) this.noteRefused(msg, () => this.translateAndApply(msg, real, sourceLang, hint), code);
    }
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
        // request, so it is asked again when a service answers (askRefused), or by the
        // scroll-stop and tab-return sweeps, instead of a red marker.
        if (!quiet) this.maybeToast(localised('toastAllDown', 'Every translation provider is down. Retrying shortly.'));
        this.clearRow(msg);
        return;
      }
      if (code === 'no_provider') {
        if (!quiet) this.maybeToast(localised('toastAllDown', 'Every translation provider is down. Retrying shortly.'));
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
    // Asked with a source language, the service may only have handed it back: the answer is not its own verdict.
    const origin: Origin = outcome.result.cached ? {} : hint === undefined ? { ownVerdict: true } : { hint };
    // Asked past the worker's cache, this answer is kept here even when it leaves the line: each repeat would cost a request.
    if (this.askAnew.has(msg)) this.remember(msg, real, outcome.result, origin);
    this.applyTranslation(msg, real, outcome.result, { store: true, origin });
    // Only the success path is timed. A line that ended on showError never
    // reached the reader, and folding those into the same series would drag the
    // median toward a latency nobody actually waited for a translation through.
    if (__KT_METRICS__) metrics.timing('e2e.cloud', performance.now() - t0);
    if (__KT_METRICS__) metrics.count(outcome.result.cached ? 'cache.sw.hit' : 'cache.sw.miss');
  }

  /** Whether the read languages or the allowlist name a Chinese or Japanese: then an echo kept in the caches could decide a Han-only line. */
  private listsActOnHan(): boolean {
    return [...this.settings.readLangs, ...this.settings.sourceLangAllowlist].some((code) => familyOf(code.toLowerCase().split('-')[0]) !== undefined);
  }

  /**
   * Before the glossary: a replay passes through applyTranslation again, and a glossary changed since
   * applies to it. Names are restored so the compose path never shows a placeholder.
   */
  private remember(msg: IncomingDomMessage, real: string, result: RawResult, origin: Origin = {}): void {
    memCache.set(this.memKey(msg, real), this.effTarget, {
      translatedText: restoreNames(result.translatedText, real),
      detectedLang: result.detectedLang,
      provider: result.provider,
      ...origin,
    });
  }

  /** Apart for the plain words of slang: "vamos" sent for "dale" is Spanish, typed by someone it may be Portuguese. */
  private memKey(msg: IncomingDomMessage, real: string): string {
    const slang = this.slangIn.get(msg);
    return slang ? `${slang.language}\n${real}` : real;
  }

  private outside(lang: string | undefined): boolean {
    return shouldDropBySourceLang(lang, this.settings) !== undefined;
  }

  /** The language a model is told when the service could be asked instead. */
  private modelSource(detected?: string, hint?: string): string | undefined {
    const source = hint ?? (detected === 'en' ? detected : undefined);
    return isReadLang(source, this.settings) ? undefined : source;
  }

  /** Cloud-first's fallback, under the same rule as local-first for which lines a model may take. */
  private async answerOnDevice(msg: IncomingDomMessage, real: string, sourceLang?: string, hint?: string): Promise<boolean> {
    const source = this.modelSource(sourceLang, hint);
    if (this.settings.engineMode !== 'cloud-first' || !this.settings.localEnabled || !source || !localEngine.present()) return false;
    localEngine.noteSeen(source, this.effTarget);
    if (!localEngine.isReady(source, this.effTarget)) return false;
    try {
      const translatedText = await localEngine.translate(source, this.effTarget, real);
      // The model answers for the services: the chat is translated.
      this.noteDown(false);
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
    const asking = this.asking;
    const words = linkFree(flat);
    await this.whileWanted(msg, ensureLid(words));
    // The line was read again meanwhile, and asks its own.
    if (this.outdated(msg, asking)) return this.leaveStale(msg);
    const outcome = await this.whileWanted(msg, this.requestAgain(flat, target, msg.channel, confidentLanguage(words)));
    if (this.outdated(msg, asking)) return this.leaveStale(msg);
    if (outcome?.ok === false && outcome.error.code === 'disabled') return this.leaveUnread(msg);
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
  private channelLangToAsk(channel: string, words: string, detected: string, doubt: boolean): string | undefined {
    if (this.channelLang?.slug !== channel || confidentLanguage(words)) return undefined;
    const { lang } = this.channelLang;
    const base = (code: string) => code.split('-')[0];
    if ((!doubt && words.trim().split(/\s+/).length < 2) || base(lang) === base(detected) || base(lang) === base(this.effTarget)) return undefined;
    return lang;
  }

  /** `first` is the answer in hand: a second request refused falls back on it. */
  private async retryInChannelLanguage(msg: IncomingDomMessage, real: string, lang: string, first: RawResult): Promise<void> {
    // Forced in this channel's language: never overwrite the shared cross-channel cache.
    const outcome = await this.whileWanted(msg, this.requestAgain(real, this.effTarget, msg.channel, lang, true));
    if (__KT_METRICS__ && outcome?.ok) metrics.count('retry.channel.answered');
    this.applyTranslation(msg, real, outcome?.ok ? outcome.result : first, { store: false, normalized: true, channelAsked: first.detectedLang || 'auto' });
  }

  /** ⟳ button: re-translate ignoring caches (and skip the same-lang guard). */
  private async forceRetranslate(msg: IncomingDomMessage, real: string): Promise<void> {
    showLoading(msg.injectionTarget);
    const target = this.effTarget;
    const asking = this.asking;
    const waiting = this.refused.get(msg);
    this.noteAsk(msg);
    const outcome = await this.requestCloud(real, target, msg.channel, true, this.slangIn.get(msg)?.language, this.slangIn.has(msg));
    if (this.outdated(msg, asking)) return this.leaveStale(msg);
    // Turned off meanwhile: nothing failed, and what the line shows is still good.
    if (outcome?.ok === false && outcome.error.code === 'disabled') return this.leaveStale(msg);
    if (!outcome || !outcome.ok) {
      if (waiting) this.noteRefused(msg, waiting.ask, outcome?.error.code);
      // A failed retry must not delete the button that started it.
      this.showFailure(msg, real);
      return;
    }
    this.applyTranslation(msg, real, outcome.result, { store: true, force: true });
  }


  /** Answers to second questions, which go past every cache: a line read again must not ask them again. */
  private readonly answeredAgain = new Map<string, TranslationOutcome>();

  private async requestAgain(text: string, target: string, channel: string, sourceLang?: string, skipCacheWrite = false): Promise<TranslationOutcome | undefined> {
    const key = JSON.stringify([text, target, sourceLang]);
    const held = this.answeredAgain.get(key);
    if (held) return held;
    const outcome = await this.requestCloud(text, target, channel, true, sourceLang, skipCacheWrite);
    if (outcome?.ok) {
      // As many as a chat shows at once, and more: the oldest goes.
      if (this.answeredAgain.size >= 200) this.answeredAgain.delete(this.answeredAgain.keys().next().value!);
      this.answeredAgain.set(key, outcome);
    }
    return outcome;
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
      const outcome = res?.type === 'translate.result' ? res.payload : undefined;
      if (outcome?.ok && !outcome.result.cached && outcome.result.provider !== 'local') {
        this.servicesDown = false;
        // Only an answer ends the count: with nothing left to ask again, the bar clears but the services may still refuse.
        this.news.throttled = 0;
        this.noteDown(false);
        this.askRefused();
      }
      return outcome;
    } catch (err: unknown) {
      log.warn('cloud translate failed', err);
      return undefined;
    }
  }

  private noteAsk(msg: IncomingDomMessage): void {
    this.askedIn.set(msg, this.asking);
    this.lastAsk.set(msg.injectionTarget, msg);
    this.refused.delete(msg);
  }

  /** The lines left without translation because no service answered, and how to ask each again. */
  private readonly refused = new Map<IncomingDomMessage, { asking: string; ask: () => Promise<void> }>();
  /** Asked again once already. */
  private readonly askedBack = new WeakSet<IncomingDomMessage>();
  private refusedTimer: ReturnType<typeof setTimeout> | undefined;
  /** The timer waiting is the slow one, which any answer overtakes. */
  private probing = false;
  /** The last answer was a failure. */
  private servicesDown = false;

  private noteRefused(msg: IncomingDomMessage, ask: () => Promise<void>, code = ''): void {
    if (this.disposed) return;
    const ofLine = LINE_REFUSALS.has(code);
    // A line refused for itself says nothing of the services: the others go on at the quick pace. A spent budget does slow them.
    if (!ofLine || code === 'channel_budget') this.servicesDown = true;
    // While nothing answers every line keeps its place, but one refused for itself, which would be asked for ever.
    if (!this.askedBack.has(msg) || (!ofLine && this.news.down)) {
      // As many as a chat shows at once, and more: the oldest goes.
      if (this.refused.size >= 200) this.refused.delete(this.refused.keys().next().value!);
      this.refused.set(msg, { asking: this.asking, ask });
    }
    // Still failing: the others wait for the next answer. A refusal about the line alone says nothing of the
    // services: a retry already on its way is left to run, or nothing would ask the refused lines again.
    if (ofLine) return;
    clearTimeout(this.refusedTimer);
    this.refusedTimer = undefined;
    this.askRefused(REFUSED_PROBE_MS);
  }

  /** A service answered: the refused lines still on screen are asked again, one at a time. The newest first: on a fast chat the oldest is about to leave. */
  private askRefused(delay = REFUSED_ASK_MS): void {
    if (this.disposed) return;
    if (this.probing) {
      clearTimeout(this.refusedTimer);
      this.refusedTimer = undefined;
    }
    if (this.refusedTimer !== undefined || this.refused.size === 0) return;
    this.probing = delay === REFUSED_PROBE_MS;
    this.refusedTimer = setTimeout(() => {
      this.refusedTimer = undefined;
      this.probing = false;
      // The chat is not to leave this device any more.
      if (this.settings.engineMode === 'local-only') return this.refused.clear();
      if (!this.settings.enabled || (this.settings.pauseWhenHidden && document.hidden)) return this.askRefused(REFUSED_PROBE_MS);
      for (const [msg, { asking, ask }] of [...this.refused].reverse()) {
        this.refused.delete(msg);
        // Read again meanwhile, or gone.
        if (asking !== this.asking || this.lastAsk.get(msg.injectionTarget) !== msg || isAsking(msg.rowElement) || this.rowRecycled(msg)) continue;
        this.askedBack.add(msg);
        // An answer from a cache says nothing of the services: the slow pace goes on.
        void ask().then(() => {
          if (this.refusedTimer !== undefined) return;
          if (this.refused.size === 0) return this.noteDown(false);
          this.askRefused(this.servicesDown ? REFUSED_PROBE_MS : REFUSED_ASK_MS);
        });
        return;
      }
      // Nothing left on screen to try again with: the next line will tell.
      this.noteDown(false);
    }, delay);
  }

  /**
   * An answer for a language no longer read, or asked before a filter changed. A change made while translation is paused re-runs no
   * row: the "…" goes here, or the sweeps would take the line for one still waiting.
   */
  private leaveStale(msg: IncomingDomMessage): void {
    if (this.lastAsk.get(msg.injectionTarget) === msg) msg.injectionTarget.querySelector('.kt-loading')?.remove();
  }

  private applyTranslation(
    msg: IncomingDomMessage,
    real: string,
    result: RawResult,
    opts: { store: boolean; force?: boolean; normalized?: boolean; channelAsked?: string; origin?: Origin },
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
    opts: { store: boolean; force?: boolean; normalized?: boolean; channelAsked?: string; origin?: Origin },
  ): void {
    // Asked before the reader changed language or a filter: showing or caching it would put the old language
    // on a row the change is re-running, and under the new language's cache key.
    const asked = this.askedIn.get(msg);
    if (asked !== undefined && this.outdated(msg, asked)) return this.leaveStale(msg);
    // What reads a language reads the words alone, as prepare does: a link made a kanji line not one.
    const words = linkFree(real);
    // Every caller reaches here, the tab cache and the service worker cache included, so a
    // bad `en` verdict that was stored earlier is dropped on the way back in. Before the
    // deleted line below, which would lose a real translation to it.
    const slang = this.slangIn.get(msg);
    result = { ...result, detectedLang: slang?.language ?? trustedVerdict(result.detectedLang, words) ?? 'auto' };
    // If the original row was recycled by virtual scroll, try to find another
    // visible row that still holds the same text and inject there instead of
    // silently dropping the translation we just paid for.
    const awaited = msg;
    if (this.rowRecycled(msg)) {
      this.translateDeleted(msg, real, result, opts.channelAsked);
      // Any other line that says the same was read again on its own.
      if (asked !== undefined && asked !== this.asking) return this.leaveStale(msg);
      const rescued = this.findRowWithText(msg.text);
      if (!rescued) {
        // Paid for, nowhere to put it, and not kept either: the cache write
        // sits below this return. How often that happens is the difference
        // between a detail and a leak.
        if (__KT_METRICS__) metrics.count('drop.recycled.unrescued');
        return;
      }
      msg = { ...msg, rowElement: rescued.row, injectionTarget: rescued.target };
      // A retry carries the moved message on: the allowlist still has to judge its answer.
      if (this.langAwaited.delete(awaited)) this.langAwaited.add(msg);
      if (slang) this.slangIn.set(msg, slang);
      const keptLinks = this.keptLinks.get(awaited);
      if (keptLinks) this.keptLinks.set(msg, keptLinks);
      this.noteAsk(msg);
    }
    const { text: tt, words: said } = this.shown(msg, real, result);
    if (!tt) {
      this.skip(msg, localised('skipGlossary', 'your glossary emptied the translation'), 'skip_rule');
      removeAllArtifacts(msg.injectionTarget);
      return;
    }
    if (!opts.force) {
      if (skipOnVerdictForStream(result.detectedLang, this.effTarget, this.settings.ignoreEnglish, words, confidentLanguage(words), this.prior.family(), this.prior.cantonese())) {
        this.skip(msg, localised('skipDetected', 'the translation service found it was already in your language'), 'skip_engine_same', true);
        removeAllArtifacts(msg.injectionTarget);
        return;
      }
      const same = readsTheSame(said, slang?.typed ?? restoreNames(words, words));
      const home = this.channelLang?.slug === msg.channel ? this.channelLang.lang : undefined;
      // The phrase table's row is no guess: nothing to doubt, nothing to ask the channel again.
      const doubt = !slang && !same && !opts.channelAsked && result.provider !== 'local' && home !== undefined && !confidentLanguage(words) && isDoubtfulVerdict(result.detectedLang, words, home);
      const left = this.leftByVerdict(result, words, this.langAwaited.has(msg), opts.channelAsked);
      // A doubted answer names no language to act on until the channel's own has been asked.
      if (left?.group === 'skip_lang' && !doubt) return this.leaveLine(msg, left);
      if (same || doubt) {
        // The engine handed the line straight back. On stretched chat that is
        // usually why: "BINNNNNNNGOOOOOOO" and "muuuuy biennnn" both return
        // unchanged, and flattened they come back as "BINGO" and "très bien".
        // Retrying here rather than flattening every line up front is deliberate:
        // Google already copes with some stretching, and normalising first turns
        // "sooo goood" from "tellement bon" into "alors mon Dieu". After a refusal
        // there is nothing left to spoil.
        const flat = normalizeElongation(real);
        if (same && !slang && !opts.normalized && flat !== real && flat.length > 0) {
          if (__KT_METRICS__) metrics.count('retry.normalized');
          void this.retryNormalized(msg, flat);
          return;
        }
        // Slang handed back is not asked in the channel's language: its own is known.
        const channelLang = opts.channelAsked || slang ? undefined : this.channelLangToAsk(msg.channel, words, result.detectedLang, doubt);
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
          this.skip(msg, own ? localised('skipSameLang', 'it is already in your language') : localised('skipSame', 'the translation came back the same as the original'), 'skip_engine_same', own);
          removeAllArtifacts(msg.injectionTarget);
          return;
        }
      }
      if (left) {
        if (left.group === 'skip_rule') this.markAnswered(msg, true);
        return this.leaveLine(msg, left);
      }
    }
    this.markAnswered(msg, false);
    if (opts.store) {
      // A hit rate of zero says nothing on its own: never written and never
      // asked again look identical from the read side.
      if (__KT_METRICS__) {
        metrics.count('cache.mem.store');
        metrics.timing('cache.mem.size', memCache.size());
      }
      this.remember(msg, real, result, opts.origin);
    }
    const full: TranslationResult = {
      messageId: msg.id,
      translatedText: tt,
      detectedLang: result.detectedLang,
      provider: result.provider,
      cached: false,
    };
    inject(msg.injectionTarget, full, this.settings, () => void this.forceRetranslate(msg, real), msg.text);
    this.note(msg.text, 'translated');
    if (this.firstCount(msg, this.shownCounted)) incrementFloatingCount();
    if (msg.channel === this.news.channel) Object.assign(this.news, { translated: true, throttled: 0 });
    this.tellBar();
    updateActiveProvider(result.provider);
    // Provider switch notification.
    if (this.lastProvider && this.lastProvider !== result.provider) {
      this.maybeToast(localised('toastSwitched', 'Switched to $PROVIDER$', [result.provider]));
    }
    this.lastProvider = result.provider;
  }

  /** Track provider switches to notify the user. */
  private lastProvider: string | undefined;

  /**
   * The service named the language of a line: one the reader already reads, or, for a line nobody
   * could name before (`unnamed`), one outside the allowlist. The line stays as it is. A line already
   * found to be in the allowlist is not judged again: the service takes short lines for a neighbour.
   * A model on the device only repeats the language it was told. The phrase table asks nobody either,
   * but its row is written in one language: that one is judged, by the allowlist only where nothing named the line before.
   */
  private leftByVerdict(result: RawResult, text: string, unnamed: boolean, first?: string): Skip | undefined {
    if (result.provider === 'local') {
      // The words the table was asked: a name's placeholder is not one of them.
      const asked = wordsAlone(text);
      const row = rowLanguage(asked, this.effTarget);
      if (!row) return undefined;
      if (isReadLang(phraseLanguage(asked, this.effTarget), this.settings)) return leave(localised('skipReadLang', 'you already read its language'), 'skip_lang');
      const byRow = unnamed ? shouldDropBySourceLang(row, this.settings) : undefined;
      return byRow ? leave(dropReasons()[byRow] ?? byRow, 'skip_rule') : undefined;
    }
    const said = result.detectedLang;
    if (first !== undefined) {
      // Asked in the channel's language, the service only repeats it. The first answer counts, and that language where it saves the line.
      return unnamed && this.outside(first) && this.outside(said) ? leave(dropReasons().lang_not_allowed!, 'skip_rule') : undefined;
    }
    const sure = confidentLanguage(text);
    let langs = [said];
    if (sure && CHINESE.has(sure) && CHINESE.has(said.toLowerCase())) {
      // Services often say "zh" for every Chinese: which one it is, the characters told us, and the stream when it is Cantonese.
      const named = sourceHintForStream(sure, text, this.prior.family(), this.prior.cantonese()) ?? sure;
      langs = [sure, named === sure || said.toLowerCase() === 'zh' ? named : said];
    }
    if (langs.every((l) => isReadLang(l, this.settings)) && skipOnVerdictForStream(said, said, true, text, sure, this.prior.family(), this.prior.cantonese())) {
      return leave(localised('skipReadLang', 'you already read its language'), 'skip_lang');
    }
    // "топ" alone comes back as Kazakh, "да" as Macedonian: no reason to leave it from a list that holds a Cyrillic language.
    const taken = unnamed && !(isSharedCyrillic(text) && this.settings.sourceLangAllowlist.some((code) => CYRILLIC_LANGS.has(code.toLowerCase())));
    const byLang = taken ? shouldDropBySourceLang(said, this.settings) : undefined;
    return byLang ? leave(dropReasons()[byLang] ?? byLang, 'skip_rule') : undefined;
  }

  private leaveLine(msg: IncomingDomMessage, left: Skip): void {
    this.skip(msg, left.reason, left.group, left.own);
    removeAllArtifacts(msg.injectionTarget);
  }

  /** The service answered: the allowlist's count takes a line that waited for it. */
  private markAnswered(msg: IncomingDomMessage, dropped: boolean): void {
    if (this.langAwaited.delete(msg) && msg.channel === this.langChannel) this.langMark(msg, dropped);
  }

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

  /** The answer as the reader sees it, and its words alone. The one place where names and links come back. */
  private shown(msg: IncomingDomMessage, real: string, result: RawResult): { text: string; words: string } {
    const { links: typed, mentions } = parseChatContent(msg.text);
    const kept = this.keptLinks.get(msg);
    const entries = kept ? glossaryWithMarks(this.settings.glossary, kept.links.map((l, i) => [l, linkMark(i)] as const).slice(kept.typed)) : this.settings.glossary;
    const glossary = (t: string): string => applyUserGlossary(t, entries);
    // The reader's glossary wins over a kept word ("Among Us -> AU"), but only an entry for the whole word: a link stays as typed.
    const links = kept ? kept.links.map((l, i) => (i < kept.typed ? l : applyWholeGlossary(l, this.settings.glossary))) : typed;
    return placeLinks(restoreNames(result.translatedText, real), msg.text, links, glossary, mentions);
  }

  /** The line was deleted while its answer was on the way: what is kept of it still takes the translation. */
  private translateDeleted(msg: IncomingDomMessage, real: string, result: RawResult, first?: string): void {
    if (shouldDropByUserOrChannel(msg, this.settings)) return;
    const { text: tt, words: said } = this.shown(msg, real, result);
    const typed = linkFree(real);
    if (!tt || readsTheSame(said, this.slangIn.get(msg)?.typed ?? restoreNames(typed, typed)) || isSameLanguageAsTarget(result.detectedLang, this.effTarget) || this.leftByVerdict(result, typed, this.langAwaited.has(msg), first)) return;
    translateKept(msg.rowElement, msg.text, tt, this.effTarget);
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

  /** Switched off, and this tab not told yet: the reader's choice, not a failure. Unmarked, the line is read when translation is back. */
  private leaveUnread(msg: IncomingDomMessage): void {
    if (this.leaveRecycled(msg)) return;
    removeAllArtifacts(msg.injectionTarget);
    msg.rowElement.removeAttribute('data-kt-id');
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
      if (asRead(row.textContent ?? '').includes(word) && extractMessageText(row) === text && !isDeletedRow(row) && !row.querySelector(HANDLED_SELECTOR)) {
        const target = pickInjectionTarget(row);
        return { row, target };
      }
    }
    return undefined;
  }
}
