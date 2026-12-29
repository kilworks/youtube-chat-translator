import { STORAGE_KEY_STATS } from '~/shared/constants';
import type { DayStat, ProviderId, UsageStats } from '~/shared/types';

const HISTORY_DAYS = 7;

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function empty(): UsageStats {
  return {
    totalRequests: 0,
    totalCacheHits: 0,
    totalErrors: 0,
    byProvider: {},
    byLang: {},
    byChannel: {},
    charsSent: 0,
    todayKey: todayKey(),
    history: [],
  };
}

/**
 * Fold a finished day into the retained history, newest last.
 * A day with no requests is dropped rather than stored as 0%: an unused day is
 * missing data, and charting it as a real hit rate would misreport it.
 */
export function archiveDay(prev: UsageStats, keep: number = HISTORY_DAYS): DayStat[] {
  const prior = (prev.history ?? []).filter((d) => d.day !== prev.todayKey);
  if (prev.totalRequests <= 0 || !prev.todayKey) return prior.slice(-keep);
  const entry: DayStat = {
    day: prev.todayKey,
    requests: prev.totalRequests,
    cacheHits: prev.totalCacheHits,
  };
  return [...prior, entry].slice(-keep);
}

/** Most distinct languages or channels the day's counters keep. */
const BY_KEY_MAX = 300;

/** The maps are keyed by what a page sends: own keys only, and no new one past the cap. */
function bump(map: Record<string, number>, key: string): void {
  if (key === '__proto__') return;
  const has = Object.hasOwn(map, key);
  if (!has && Object.keys(map).length >= BY_KEY_MAX) return;
  map[key] = (has ? map[key]! : 0) + 1;
}

/** How long counted requests wait before they are written to storage. */
export const STATS_FLUSH_MS = 15_000;
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const count = (v: unknown): number => (isCount(v) ? v : 0);
/** As todayKey() writes it. */
const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v));
const record = (v: unknown): Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const counts = (v: unknown): Record<string, number> =>
  Object.fromEntries(Object.entries(record(v)).filter((e): e is [string, number] => isCount(e[1])));

/**
 * The stored counters, whatever is there: a part that is missing or damaged counts from zero.
 * Taken as it was, one bad part made every translation of the day fail on the line that counts it.
 */
function readable(stored: unknown): UsageStats {
  const v = record(stored);
  const days = Array.isArray(v.history) ? (v.history as unknown[]).map(record) : [];
  return {
    ...empty(),
    totalRequests: count(v.totalRequests),
    totalCacheHits: count(v.totalCacheHits),
    totalErrors: count(v.totalErrors),
    byProvider: counts(v.byProvider),
    byLang: counts(v.byLang),
    byChannel: counts(v.byChannel),
    charsSent: count(v.charsSent),
    ...(typeof v.throttled === 'number' ? { throttled: count(v.throttled) } : {}),
    // Without its day, a count is of no day: not today's, and not one for the history.
    todayKey: isDay(v.todayKey) ? v.todayKey : '',
    history: days
      .filter((d) => isDay(d.day))
      .map((d) => ({ day: d.day as string, requests: count(d.requests), cacheHits: count(d.cacheHits) })),
  };
}

export class StatsTracker {
  private state: UsageStats = empty();
  private dirty = false;
  private flushHandle: ReturnType<typeof setTimeout> | undefined;

  async load(): Promise<UsageStats> {
    const stored = await chrome.storage.local.get(STORAGE_KEY_STATS);
    const found: unknown = stored[STORAGE_KEY_STATS];
    const v = found ? readable(found) : undefined;
    if (v && v.todayKey === todayKey()) {
      this.state = v;
    } else {
      // Day changed while the worker was down: keep the outgoing day before resetting.
      this.state = { ...empty(), history: v ? archiveDay(v) : [] };
      // Refused on a full disk: the counters stay in memory, and the worker goes on starting.
      await this.persist().catch(() => this.scheduleFlush());
    }
    return this.state;
  }

  /** Today's numbers: past midnight, a day with no line yet is empty, not yesterday's. */
  current(): UsageStats {
    this.rollover();
    return this.state;
  }

  /** Un message refuse par le budget par chaine. */
  recordThrottled(): void {
    this.rollover();
    this.state.throttled = (this.state.throttled ?? 0) + 1;
    this.scheduleFlush();
  }

  recordRequest(provider: ProviderId, sourceLang: string, chars: number, cached: boolean, channel?: string): void {
    this.rollover();
    this.state.totalRequests += 1;
    if (cached) this.state.totalCacheHits += 1;
    else {
      this.state.byProvider[provider] = (this.state.byProvider[provider] ?? 0) + 1;
      this.state.charsSent += chars;
    }
    if (sourceLang) bump(this.state.byLang, sourceLang);
    if (channel) bump(this.state.byChannel, channel);
    this.scheduleFlush();
  }

  recordError(): void {
    this.rollover();
    this.state.totalErrors += 1;
    this.scheduleFlush();
  }

  async reset(): Promise<UsageStats> {
    this.state = empty();
    await this.persist();
    return this.state;
  }

  private rollover(): void {
    const k = todayKey();
    if (this.state.todayKey !== k) {
      this.state = { ...empty(), history: archiveDay(this.state) };
    }
  }

  private scheduleFlush(): void {
    this.dirty = true;
    if (this.flushHandle) return;
    // Every write also fans an onChanged event out to every extension context and tab: 15 s
    // instead of 1.5 s is a tenth of that, and the last open tab flushes (see flush).
    this.flushHandle = setTimeout(() => {
      this.flushHandle = undefined;
      if (this.dirty) void this.persist().catch(() => undefined);
    }, STATS_FLUSH_MS);
  }

  /** Write what is waiting now: the last chat tab closed, the worker is about to sleep. */
  async flush(): Promise<void> {
    clearTimeout(this.flushHandle);
    this.flushHandle = undefined;
    if (this.dirty) await this.persist().catch(() => undefined);
  }

  private async persist(): Promise<void> {
    this.dirty = false;
    try {
      await chrome.storage.local.set({ [STORAGE_KEY_STATS]: this.state });
    } catch (err: unknown) {
      // Still to be written: the next count tries again.
      this.dirty = true;
      throw err;
    }
  }
}
