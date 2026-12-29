import { afterEach, describe, expect, it, vi } from 'vitest';
import type { UsageStats } from '~/shared/types';
import { STORAGE_KEY_STATS } from '~/shared/constants';
import { archiveDay, StatsTracker, STATS_FLUSH_MS } from './stats';

function day(todayKey: string, totalRequests: number, totalCacheHits: number, history?: UsageStats['history']): UsageStats {
  return {
    totalRequests,
    totalCacheHits,
    totalErrors: 0,
    byProvider: {},
    byLang: {},
    byChannel: {},
    charsSent: 0,
    todayKey,
    history,
  };
}

function stubStorage(initial: Record<string, unknown>): void {
  const store: Record<string, unknown> = { ...initial };
  vi.stubGlobal('chrome', {
    storage: {
      local: {
        get: (key: string) => Promise.resolve(key in store ? { [key]: store[key] } : {}),
        set: (obj: Record<string, unknown>) => {
          Object.assign(store, obj);
          return Promise.resolve();
        },
      },
    },
  });
}

describe('StatsTracker.load', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  // The worker is normally restarted after midnight rather than kept alive across
  // the rollover, so this is the path that actually retains a day.
  it('archives the stored day when it loads on a later date', async () => {
    stubStorage({ [STORAGE_KEY_STATS]: day('2020-01-01', 10, 4) });

    const state = await new StatsTracker().load();

    expect(state.todayKey).not.toBe('2020-01-01');
    expect(state.totalRequests).toBe(0);
    expect(state.history).toEqual([{ day: '2020-01-01', requests: 10, cacheHits: 4 }]);
  });

  it('keeps an unfinished day and tolerates a record without history', async () => {
    const today = new Date().toISOString().slice(0, 10);
    stubStorage({ [STORAGE_KEY_STATS]: day(today, 7, 3) });

    const state = await new StatsTracker().load();

    expect(state.totalRequests).toBe(7);
    expect(state.history).toEqual([]);
  });

  it('starts clean when nothing is stored yet', async () => {
    stubStorage({});

    const state = await new StatsTracker().load();

    expect(state.totalRequests).toBe(0);
    expect(state.history).toEqual([]);
  });
});

describe('archiveDay', () => {
  it('appends the finished day, newest last', () => {
    const out = archiveDay(day('2026-08-11', 10, 4, [{ day: '2026-08-10', requests: 5, cacheHits: 1 }]));
    expect(out).toEqual([
      { day: '2026-08-10', requests: 5, cacheHits: 1 },
      { day: '2026-08-11', requests: 10, cacheHits: 4 },
    ]);
  });

  it('drops a day with no traffic instead of storing it as 0%', () => {
    const prior = [{ day: '2026-08-10', requests: 5, cacheHits: 1 }];
    expect(archiveDay(day('2026-08-11', 0, 0, prior))).toEqual(prior);
  });

  it('tolerates a record stored before history existed', () => {
    expect(archiveDay(day('2026-08-11', 3, 2))).toEqual([{ day: '2026-08-11', requests: 3, cacheHits: 2 }]);
  });

  it('keeps only the most recent days', () => {
    const prior = Array.from({ length: 7 }, (_, i) => ({
      day: `2026-08-0${i + 1}`,
      requests: 1,
      cacheHits: 0,
    }));
    const out = archiveDay(day('2026-08-11', 9, 9, prior), 7);
    expect(out).toHaveLength(7);
    expect(out[0]?.day).toBe('2026-08-02');
    expect(out[6]?.day).toBe('2026-08-11');
  });

  it('does not duplicate a day already present in history', () => {
    const prior = [{ day: '2026-08-11', requests: 2, cacheHits: 1 }];
    const out = archiveDay(day('2026-08-11', 8, 5, prior));
    expect(out).toEqual([{ day: '2026-08-11', requests: 8, cacheHits: 5 }]);
  });
});


/**
 * Le compteur de refus du budget par chaine.
 *
 * Sans lui, le reglage qui plafonne ce seau ne peut pas dire s'il a deja servi
 * a quelque chose, et le lecteur regle un nombre a l'aveugle. C'est le meme
 * defaut que le cache muet, sur un autre champ de la meme carte.
 */
describe('throttle counter', () => {
  it('starts absent rather than at zero, for records written before it existed', () => {
    const s = new StatsTracker();
    expect(s.current().throttled).toBeUndefined();
  });

  it('counts each refusal', () => {
    const s = new StatsTracker();
    s.recordThrottled();
    s.recordThrottled();
    expect(s.current().throttled).toBe(2);
  });

  // Il ne doit pas compter les messages qui PASSENT : un compteur qui monte
  // tout seul ferait croire a un plafond atteint en permanence.
  it('is untouched by a request that goes through', () => {
    const s = new StatsTracker();
    s.recordRequest('google', 'fr', 10, false);
    expect(s.current().throttled).toBeUndefined();
  });
});

// P15: stats were written every 1.5 s while chat ran, and every write is an onChanged event
// in every extension context.
// R-02: the language and channel maps are keyed by what a page sends.
describe('StatsTracker keys', () => {
  it('takes no new language or channel past its cap, and keeps counting the known ones', () => {
    const t = new StatsTracker();
    for (let i = 0; i < 400; i++) t.recordRequest('google', `l${i}`, 1, false, `c${i}`);
    expect(Object.keys(t.current().byLang)).toHaveLength(300);
    expect(Object.keys(t.current().byChannel)).toHaveLength(300);
    t.recordRequest('google', 'l0', 1, false, 'c0');
    expect(t.current().byLang['l0']).toBe(2);
  });
});

describe('StatsTracker writes', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('holds a burst of requests for STATS_FLUSH_MS, and flush() writes it at once', async () => {
    vi.useFakeTimers();
    const writes: unknown[] = [];
    vi.stubGlobal('chrome', {
      storage: { local: { get: async () => ({}), set: async (o: unknown) => void writes.push(o) } },
    });
    const t = new StatsTracker();
    await t.load();
    writes.length = 0;
    t.recordRequest('google', 'es', 10, false);
    await vi.advanceTimersByTimeAsync(STATS_FLUSH_MS - 1);
    t.recordRequest('google', 'es', 10, false);
    expect(writes).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(2);
    expect(writes).toHaveLength(1);
    t.recordError();
    await t.flush();
    expect(writes).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(STATS_FLUSH_MS * 2);
    expect(writes).toHaveLength(2);
  });
});

describe('StatsTracker.recordRequest, keys that name a prototype member', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('counts them as numbers and leaves __proto__ out', async () => {
    stubStorage({});
    const t = new StatsTracker();
    await t.load();
    for (const n of [1, 2]) {
      for (const k of ['constructor', 'toString', '__proto__']) t.recordRequest('google', k, 3, true, k);
      for (const map of [t.current().byLang, t.current().byChannel]) {
        expect(Object.entries(map)).toEqual([['constructor', n], ['toString', n]]);
        expect(Object.getPrototypeOf(map)).toBe(Object.prototype);
      }
    }
    await t.flush();
  });
});

describe('StatsTracker.current', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  // A worker kept awake by an open tab, on a chat with nothing to translate: the popup's
  // "Today" showed yesterday's numbers until the first line of the new day.
  it('starts the new day even when no line has come since midnight', async () => {
    vi.useFakeTimers({ now: new Date('2026-08-11T23:50:00Z') });
    stubStorage({ [STORAGE_KEY_STATS]: day('2026-08-11', 10, 4) });
    const tracker = new StatsTracker();
    await tracker.load();
    expect(tracker.current().totalRequests).toBe(10);

    vi.setSystemTime(new Date('2026-08-12T00:10:00Z'));
    expect(tracker.current().totalRequests).toBe(0);
    expect(tracker.current().history).toEqual([{ day: '2026-08-11', requests: 10, cacheHits: 4 }]);
  });
});

describe('StatsTracker on a full disk', () => {
  it('says that a reset was refused, and writes a refused day later', async () => {
    vi.useFakeTimers();
    let full = true;
    const set = vi.fn(async () => (full ? Promise.reject(new Error('quota')) : undefined));
    vi.stubGlobal('chrome', { storage: { local: { get: async () => ({}), set } } });
    try {
      const t = new StatsTracker();
      await t.load();
      await expect(t.reset()).rejects.toThrow('quota');
      full = false;
      await vi.advanceTimersByTimeAsync(20_000);
      expect(set).toHaveBeenCalledTimes(3);
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });
});
