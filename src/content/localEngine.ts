import { rootLogger } from '~/shared/logger';
import { createMetrics } from '~/shared/metrics';

const log = rootLogger.child('local');
const metrics = createMetrics('content');

// On-device translation via Chromium's built-in Translator API (Chrome >= 138).
// Runs in the CONTENT SCRIPT (page window) because:
//   - the API global lives in window/page contexts, not reliably in MV3 SWs;
//   - the first model download per language pair REQUIRES a user gesture, which
//     we can only obtain from a click inside the page (the floating bar button).
// Once a pair's model is downloaded it becomes "available" and translates
// locally, unlimited, offline, instantly — no per-IP ceiling.

export type PairState = 'unknown' | 'unavailable' | 'downloadable' | 'downloading' | 'available';

interface TranslatorInstance {
  translate(text: string): Promise<string>;
  destroy?(): void;
}

/** What one line went through: the load it waited for, the translator it asked, and when. */
interface Used {
  creating?: Promise<TranslatorInstance>;
  inst?: TranslatorInstance;
  askedAt?: number;
}
interface TranslatorCtor {
  availability(opts: { sourceLanguage: string; targetLanguage: string }): Promise<PairState>;
  create(opts: {
    sourceLanguage: string;
    targetLanguage: string;
    monitor?: (m: EventTarget) => void;
  }): Promise<TranslatorInstance>;
}

function ctor(): TranslatorCtor | undefined {
  return (self as unknown as { Translator?: TranslatorCtor }).Translator;
}

function pairKey(src: string, tgt: string): string {
  return `${src}>${tgt}`;
}

// The Translator API's own tags. Everything else is cut to its primary subtag,
// so pt-BR asks for `pt`. Traditional Chinese is the one variant the API names
// (`zh-Hant`, beside `zh`, in Chrome's published list): cut to `zh`, a zh-tw line
// was translated from the simplified model, and a zh-tw reader got simplified
// characters back while the cloud path answers zh-TW. No fallback to `zh` when
// a browser calls zh-Hant unavailable: the cloud then answers in the right script.
const TRANSLATOR_TAGS: Record<string, string> = { 'zh-tw': 'zh-Hant', 'zh-hant': 'zh-Hant' };

function norm(code: string): string {
  const lower = code.toLowerCase();
  return TRANSLATOR_TAGS[lower] ?? lower.split('-')[0] ?? lower;
}

type StateListener = () => void;

/** How long a line waits for the model before it is given up on and falls back. */
const LOCAL_DEADLINE_MS = 20_000;
/** Translators in a row that never answered a line before the pair is left alone, and for how long. */
const LOCAL_FAILURES_MAX = 3;
const LOCAL_REST_MS = 60_000;

class LocalEngine {
  private state = new Map<string, PairState>();
  private instances = new Map<string, TranslatorInstance>();
  /** When each translator last answered: one that still answers other lines is not dead. */
  private answeredAt = new WeakMap<TranslatorInstance, number>();
  /** Per pair: translators let go since the last answer, and until when no new one is made. */
  private failures = new Map<string, number>();
  private restUntil = new Map<string, number>();
  private creating = new Map<string, Promise<TranslatorInstance>>();
  /** Pairs a click is downloading: a second click waits for nothing and starts nothing. */
  private downloads = new Set<string>();
  private progress = new Map<string, number>();
  // Keyed by the API's tags, valued with the codes the caller used, so a pair
  // offered for download carries `zh-tw` back to a caller that compares it with
  // its own target, not `zh-Hant`.
  private seen = new Map<string, { src: string; tgt: string }>();
  private listeners = new Set<StateListener>();

  present(): boolean {
    return ctor() !== undefined;
  }

  onChange(cb: StateListener): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private emit(): void {
    for (const cb of this.listeners) cb();
  }

  stateOf(src: string, tgt: string): PairState {
    return this.state.get(pairKey(norm(src), norm(tgt))) ?? 'unknown';
  }

  progressOf(src: string, tgt: string): number {
    return this.progress.get(pairKey(norm(src), norm(tgt))) ?? 0;
  }

  isReady(src: string, tgt: string): boolean {
    return this.stateOf(src, tgt) === 'available';
  }

  /** Note a language pair we've seen in chat; probe its availability lazily. */
  noteSeen(src: string, tgt: string): void {
    const s = norm(src);
    const t = norm(tgt);
    if (!s || s === 'auto' || s === 'und' || s === t) return;
    const key = pairKey(s, t);
    this.seen.set(key, { src, tgt });
    if (!this.state.has(key)) void this.probe(s, t);
  }

  /** True if any seen source language has a downloaded model for this target. */
  hasReadyForTarget(tgt: string): boolean {
    const suffix = `>${norm(tgt)}`;
    for (const key of this.seen.keys()) {
      if (key.endsWith(suffix) && this.state.get(key) === 'available') return true;
    }
    return false;
  }

  /** Pairs we've seen that could be enabled with one user gesture. */
  downloadablePairs(): { src: string; tgt: string }[] {
    const out: { src: string; tgt: string }[] = [];
    for (const [key, pair] of this.seen) {
      const st = this.state.get(key);
      if (st === 'downloadable' || st === 'downloading') out.push(pair);
    }
    return out;
  }

  async probe(src: string, tgt: string): Promise<PairState> {
    const c = ctor();
    const key = pairKey(norm(src), norm(tgt));
    if (!c) {
      this.state.set(key, 'unavailable');
      this.emit();
      return 'unavailable';
    }
    try {
      const a = await c.availability({ sourceLanguage: norm(src), targetLanguage: norm(tgt) });
      // A download that started or ended while this was asked knows better.
      if (this.downloads.has(key) || this.instances.has(key)) return this.stateOf(src, tgt);
      this.state.set(key, a);
      // The one number that says whether the on-device path is even reachable
      // for the pairs this viewer actually meets. Without it, "why is anyone
      // still on the cloud" has three possible answers and no way to choose.
      if (__KT_METRICS__) metrics.count(`local.pair.${a}`);
      this.emit();
      return a;
    } catch (err: unknown) {
      log.debug('availability failed', err);
      this.state.set(key, 'unavailable');
      this.emit();
      return 'unavailable';
    }
  }

  /**
   * MUST be invoked from within a user-gesture handler the first time a pair is
   * downloaded. Creates (and downloads) translators for the given pairs.
   */
  async download(pairs: { src: string; tgt: string }[]): Promise<void> {
    const c = ctor();
    if (!c) return;
    for (const { src, tgt } of pairs) {
      const key = pairKey(norm(src), norm(tgt));
      if (this.instances.has(key) || this.downloads.has(key)) continue;
      this.downloads.add(key);
      this.state.set(key, 'downloading');
      this.emit();
      try {
        const inst = await c.create({
          sourceLanguage: norm(src),
          targetLanguage: norm(tgt),
          monitor: (m) => {
            m.addEventListener('downloadprogress', (ev: Event) => {
              const e = ev as Event & { loaded?: number };
              this.progress.set(key, typeof e.loaded === 'number' ? e.loaded : 0);
              this.emit();
            });
          },
        });
        this.instances.set(key, inst);
        this.state.set(key, 'available');
        this.progress.set(key, 1);
        this.emit();
        log.info('on-device ready:', key);
      } catch (err: unknown) {
        log.warn('download failed', key, err);
        this.state.set(key, 'downloadable');
        this.emit();
      } finally {
        this.downloads.delete(key);
      }
    }
  }

  /**
   * Translate locally. Throws if the pair isn't ready (caller falls back to cloud), or if the
   * model does not answer in LOCAL_DEADLINE_MS: a stalled model left one pending promise per
   * line, each holding its row, for the life of the page. The cloud path has had this bound
   * from the start.
   *
   * A translator that failed or stalled is let go, and the next line makes a new one. Chrome
   * runs the model in its own process: once that process is gone the translator never answers
   * again, and kept, it failed every line of the pair until the page was reloaded.
   */
  async translate(src: string, tgt: string, text: string): Promise<string> {
    const key = pairKey(norm(src), norm(tgt));
    const used: Used = {};
    const startedAt = Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('local_timeout')), LOCAL_DEADLINE_MS);
    });
    let out: string;
    try {
      out = await Promise.race([this.run(norm(src), norm(tgt), text, used), late]);
    } catch (err: unknown) {
      // Only the one this line used, and only if it answered nobody meanwhile: a slow model with
      // a queue of lines is not a dead one, and neither is one that just finished loading.
      const inst = used.inst;
      const stalled = !(err instanceof Error && err.message === 'local_timeout') || Date.now() - (used.askedAt ?? 0) >= LOCAL_DEADLINE_MS / 2;
      if (inst && stalled && (this.answeredAt.get(inst) ?? 0) < startedAt && this.instances.get(key) === inst) {
        this.instances.delete(key);
        this.noteFailure(key);
        this.retire(inst);
      }
      if (used.creating && this.creating.get(key) === used.creating) {
        this.creating.delete(key);
        // Counted once for all the lines that waited on it.
        if (!inst) this.noteFailure(key);
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
    // Blank is an answer about this line, not a broken translator.
    if (!out.trim()) throw new Error('empty');
    return out;
  }

  /** A model that never works here must not be loaded again for every line. */
  private noteFailure(key: string): void {
    const failures = (this.failures.get(key) ?? 0) + 1;
    this.failures.set(key, failures);
    if (failures >= LOCAL_FAILURES_MAX) this.restUntil.set(key, Date.now() + LOCAL_REST_MS);
  }

  private async run(
    s: string,
    t: string,
    text: string,
    used: Used,
  ): Promise<string> {
    const c = ctor();
    if (!c) throw new Error('local_absent');
    const key = pairKey(s, t);
    used.inst = this.instances.get(key);
    if (!used.inst) {
      if (this.state.get(key) !== 'available' || Date.now() < (this.restUntil.get(key) ?? 0)) throw new Error('not_ready');
      // 'available' means create() works without a gesture. One create per pair: the lines of
      // a burst that arrive while it is pending wait for it instead of each loading the model.
      let creating = this.creating.get(key);
      if (!creating) {
        creating = c.create({ sourceLanguage: s, targetLanguage: t });
        this.creating.set(key, creating);
      }
      used.creating = creating;
      const inst = await creating;
      if (this.creating.get(key) === creating) this.creating.delete(key);
      // A slow load that lands after its lines gave up still serves the next ones, unless it was replaced.
      const kept = this.instances.get(key);
      if (!kept) this.instances.set(key, inst);
      else if (kept !== inst) this.retire(inst);
      used.inst = inst;
    }
    used.askedAt = Date.now();
    const out = await used.inst.translate(text);
    this.answeredAt.set(used.inst, Date.now());
    // It works after all, even if it was slow enough for another line to give up on it.
    this.failures.delete(key);
    this.restUntil.delete(key);
    return out;
  }

  /** Free a model nobody will ask again, once the last line that may still wait on it has given up. */
  private retire(inst: TranslatorInstance): void {
    setTimeout(() => {
      try {
        inst.destroy?.();
      } catch {
        // Already gone with its process.
      }
    }, LOCAL_DEADLINE_MS);
  }
}

export const localEngine = new LocalEngine();
