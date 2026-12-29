import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEY_STATS } from '~/shared/constants';
import type { UsageStats } from '~/shared/types';
import { StatsTracker } from './stats';

/** What each event adds to the day's counters, on the day it happens. */

let written: UsageStats | undefined;
let writes = 0;
beforeEach(() => {
  written = undefined;
  writes = 0;
  vi.useFakeTimers({ now: new Date('2026-03-01T12:00:00Z') });
  vi.stubGlobal('chrome', {
    storage: {
      local: {
        get: async () => (written ? { [STORAGE_KEY_STATS]: written } : {}),
        set: async (o: Record<string, UsageStats>) => {
          writes++;
          written = structuredClone(o[STORAGE_KEY_STATS]);
        },
      },
    },
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('counts requests, hits, engines, characters, errors and refusals, and keeps them across a restart', async () => {
  const t = new StatsTracker();
  await t.load();
  t.recordRequest('google', 'es', 10, false, 'a');
  t.recordRequest('google', 'es', 7, false, 'a');
  t.recordRequest('deepl', 'de', 5, true, 'b');
  t.recordError();
  t.recordThrottled();
  t.recordThrottled();
  const want = { totalRequests: 3, totalCacheHits: 1, totalErrors: 1, throttled: 2, charsSent: 17, byProvider: { google: 2 }, byLang: { es: 2, de: 1 }, byChannel: { a: 2, b: 1 } };
  expect(t.current()).toMatchObject(want);
  await t.flush();
  const again = new StatsTracker();
  await again.load();
  expect(again.current()).toMatchObject(want);
});

it('writes once, 15 s after the first count, and at once when flushed', async () => {
  const t = new StatsTracker();
  await t.load();
  writes = 0;
  t.recordError();
  t.recordError();
  await vi.advanceTimersByTimeAsync(14_000);
  expect(writes).toBe(0);
  await vi.advanceTimersByTimeAsync(1_000);
  expect(writes).toBe(1);
  await t.flush();
  expect(writes).toBe(1);
  t.recordThrottled();
  await t.flush();
  expect(writes).toBe(2);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(writes).toBe(2);
});

describe.each<[string, (t: StatsTracker) => void, Partial<UsageStats>]>([
  ['a request', (t) => t.recordRequest('google', 'es', 1, false), { totalRequests: 1 }],
  ['an error', (t) => t.recordError(), { totalErrors: 1 }],
  ['a refusal', (t) => t.recordThrottled(), { throttled: 1 }],
])('%s after midnight', (_name, record, want) => {
  it('starts the new day, and the day before goes to the history', async () => {
    const t = new StatsTracker();
    await t.load();
    t.recordRequest('google', 'es', 4, false);
    t.recordError();
    vi.setSystemTime(new Date('2026-03-02T00:00:01Z'));
    record(t);
    expect(t.current()).toMatchObject({ ...want, todayKey: '2026-03-02', history: [{ day: '2026-03-01', requests: 1, cacheHits: 0 }] });
  });
});

it('a reset empties the counters and writes it at once', async () => {
  const t = new StatsTracker();
  await t.load();
  t.recordRequest('google', 'es', 4, false, 'a');
  await t.flush();
  await t.reset();
  expect(written).toMatchObject({ totalRequests: 0, byProvider: {}, byLang: {}, byChannel: {}, charsSent: 0 });
  expect(t.current().totalRequests).toBe(0);
});

it('keeps seven finished days', async () => {
  const t = new StatsTracker();
  await t.load();
  for (let d = 1; d <= 10; d++) {
    vi.setSystemTime(new Date(`2026-03-${String(d).padStart(2, '0')}T12:00:00Z`));
    t.recordRequest('google', 'es', 1, false);
  }
  expect(t.current().history?.map((h) => h.day)).toEqual(['2026-03-03', '2026-03-04', '2026-03-05', '2026-03-06', '2026-03-07', '2026-03-08', '2026-03-09']);
});
