import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEY_STATS } from '~/shared/constants';
import { StatsTracker } from './stats';

/** Damaged records of this device: they count from zero, they never stop a translation. */

const local = new Map<string, unknown>();
beforeEach(() => {
  local.clear();
  vi.stubGlobal('chrome', {
    storage: {
      local: {
        get: (k: string | string[]) => Promise.resolve(Object.fromEntries([k].flat().filter((x) => local.has(x)).map((x) => [x, local.get(x)]))),
        set: (o: Record<string, unknown>) => Promise.resolve(void Object.entries(o).forEach(([k, v]) => local.set(k, v))),
        remove: (k: string) => Promise.resolve(void local.delete(k)),
      },
    },
  });
});
afterEach(() => vi.unstubAllGlobals());

const today = new Date().toISOString().slice(0, 10);
const good = { totalRequests: 5, totalCacheHits: 1, totalErrors: 0, byProvider: { google: 4 }, byLang: { es: 5 }, byChannel: { a: 5 }, charsSent: 10, todayKey: today };

describe('damaged counters', () => {
  it.each([
    ['byProvider', 1],
    ['byLang', ''],
    ['byChannel', null],
    ['history', 0],
  ])('a damaged %s does not stop counting, and the rest is kept', async (key, value) => {
    local.set(STORAGE_KEY_STATS, { ...good, [key]: value });
    const t = new StatsTracker();
    await t.load();
    t.recordRequest('google', 'de', 3, false, 'b');
    expect(t.current().totalRequests).toBe(6);
    expect(Array.isArray(t.current().history)).toBe(true);
  });
});

describe('counters that lost their day', () => {
  it('are not shown as today, nor archived', async () => {
    local.set(STORAGE_KEY_STATS, { ...good, todayKey: 42 });
    const t = new StatsTracker();
    await t.load();
    expect(t.current()).toMatchObject({ totalRequests: 0, history: [] });
  });
});

describe('counters no day could give', () => {
  it.each(['zz', '', '2026-13-45', '1 January'])('a day that reads %o is neither today nor one of the history', async (todayKey) => {
    local.set(STORAGE_KEY_STATS, { ...good, todayKey, history: [{ day: todayKey, requests: 2, cacheHits: 0 }, { day: '2026-01-01', requests: 1, cacheHits: 0 }] });
    const t = new StatsTracker();
    await t.load();
    expect(t.current()).toMatchObject({ totalRequests: 0, history: [{ day: '2026-01-01', requests: 1, cacheHits: 0 }] });
  });

  it('a negative count starts from zero', async () => {
    local.set(STORAGE_KEY_STATS, { ...good, totalRequests: -9, charsSent: -1, byLang: { es: -5, de: 2 } });
    const t = new StatsTracker();
    await t.load();
    expect(t.current()).toMatchObject({ totalRequests: 0, charsSent: 0, byLang: { de: 2 } });
  });
});
