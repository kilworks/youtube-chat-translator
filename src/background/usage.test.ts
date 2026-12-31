import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultSettings } from '~/shared/settings';
import { STORAGE_KEY_USAGE } from '~/shared/constants';
import type * as Constants from '~/shared/constants';
import { SKIP_COUNTERS, USAGE_COUNTERS, addCounts, percentile } from '~/shared/usage';
import { buildEvent, buildSkipEvent, type Day } from './usage';

// This product ships without a stream, and an empty id sends nothing: the send path
// is tested against a stand-in stream.
vi.mock('~/shared/constants', async (orig) => ({
  ...(await orig<typeof Constants>()),
  GA_MEASUREMENT_ID: 'G-TEST',
  GA_API_SECRET: 'test',
}));

// Ce qui part chez GA, champ par champ. PRIVACY.md promet cette liste et rien
// d'autre : un champ ajoute ici sans y etre ecrit fait rougir ce test.
const PROMIS = [
  'ext_version', 'browser', 'ui_lang', 'target_lang', 'engine_mode', 'has_7tv', 'has_bttv', 'has_ffz', 'local_api',
  'lat_p50', 'lat_p95', 'engagement_time_msec', 'session_id', ...USAGE_COUNTERS,
].sort();

const jour: Day = {
  day: '2026-10-15',
  counts: { tr_google: 40, tr_cache: 5, skipped: 12, compose_insert: 2 },
  lat: [300, 900, 1200, 1500, 4000],
  seen: 5,
  env: { has7tv: true, hasBttv: false, hasFfz: true, localApi: false },
};

describe('the daily usage event', () => {
  const ev = buildEvent(jour, defaultSettings(), '1.0.0', 'brave', 'fr');

  it('carries exactly the fields the privacy policy lists', () => {
    expect(Object.keys(ev).sort()).toEqual(PROMIS);
  });

  it('stays within what GA4 accepts: 25 params, short values', () => {
    expect(Object.keys(ev).length).toBeLessThanOrEqual(25);
    for (const v of Object.values(ev)) expect(String(v).length).toBeLessThanOrEqual(100);
  });

  it('counts, and nothing that could carry a message', () => {
    expect(ev.tr_google).toBe(40);
    expect(ev.err_provider).toBe(0);
    expect(ev.has_7tv).toBe(1);
    expect(ev.has_bttv).toBe(0);
    expect(ev.has_ffz).toBe(1);
    expect(ev.lat_p50).toBe(1200);
    expect(ev.lat_p95).toBe(4000);
    expect(ev.ui_lang).toBe('fr'); // 'auto' resolved to the browser's language
    expect(ev.session_id).toBe(20261015);
  });
});

describe('usage helpers', () => {
  it('adds counts without inventing keys', () => {
    expect(addCounts({ skipped: 1 }, { skipped: 2, tr_local: 1 })).toEqual({ skipped: 3, tr_local: 1 });
    expect(addCounts({}, { nope: 3 } as never)).toEqual({});
    // S-05: a page sends the counts, so a string, a negative or an infinite one is not a count.
    expect(addCounts({ skipped: 1 }, { skipped: '5', tr_local: -2 } as never)).toEqual({ skipped: 1 });
    expect(addCounts({}, { skipped: Infinity } as never)).toEqual({});
    expect(addCounts({}, { skipped: 1e12 })).toEqual({ skipped: 1_000_000 });
  });

  it('takes a nearest-rank percentile', () => {
    expect(percentile([], 50)).toBe(0);
    expect(percentile([5], 95)).toBe(5);
    expect(percentile([1, 2, 3, 4, 100], 50)).toBe(3);
  });
});

// P03 and P14: a storage write per counted line, a permissions call per line on Firefox,
// and an hourly alarm for readers who never opted in.
describe('the worker side of the counts', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  async function boot(opts: { firefox?: boolean; consent: boolean }) {
    vi.resetModules();
    vi.useFakeTimers();
    const writes: unknown[] = [];
    const alarms = new Map<string, unknown>();
    const getAll = vi.fn(async () => ({ data_collection: opts.consent ? ['technicalAndInteraction'] : [] }));
    vi.stubGlobal('chrome', {
      runtime: { getURL: () => (opts.firefox ? 'moz-extension://x/' : 'chrome-extension://x/') },
      storage: { local: { get: async () => ({}), set: async (o: unknown) => void writes.push(o), remove: async () => undefined } },
      permissions: { getAll, onAdded: { addListener: () => undefined }, onRemoved: { addListener: () => undefined } },
      alarms: {
        get: async (n: string) => alarms.get(n),
        create: async (n: string) => void alarms.set(n, {}),
        clear: async (n: string) => void alarms.delete(n),
        onAlarm: { addListener: () => undefined },
      },
    });
    const settings = { ...defaultSettings(), usageStats: opts.consent };
    const usage = await import('./usage');
    usage.installUsage(() => settings, () => undefined, Promise.resolve());
    await usage.syncUsageAlarm(); // the worker does it as soon as the settings are read
    await vi.advanceTimersByTimeAsync(10);
    return { usage, writes, alarms, getAll };
  }

  it('writes a burst of counted lines once, and asks Firefox for consent once', async () => {
    const { usage, writes, getAll } = await boot({ firefox: true, consent: true });
    getAll.mockClear();
    writes.length = 0;
    for (let i = 0; i < 50; i++) await usage.recordTranslation('google', false, 40);
    expect(getAll).not.toHaveBeenCalled();
    expect(writes).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(2000);
    expect(writes).toHaveLength(1);
  });

  it('does not write back a day that was just dropped', async () => {
    const { usage, writes } = await boot({ consent: true });
    await usage.recordTranslation('google', false, 40);
    await usage.dropUsage();
    writes.length = 0;
    await usage.flushUsage();
    expect(writes).toHaveLength(0);
  });

  it('has the hourly alarm only while consent is given', async () => {
    const off = await boot({ consent: false });
    expect(off.alarms.has('kt-usage')).toBe(false);
    const on = await boot({ consent: true });
    expect(on.alarms.has('kt-usage')).toBe(true);
    await on.usage.syncUsageAlarm();
    expect(on.alarms.has('kt-usage')).toBe(true);
  });
});

// Why lines were left alone goes out as a second event: daily_usage is at 23 of GA's 25 params.
describe('the daily skips event', () => {
  const ev = buildSkipEvent({ ...jour, counts: { skip_lang: 7, skip_filter: 3 } });

  it('carries the skip groups and nothing else', () => {
    expect(Object.keys(ev).sort()).toEqual([...SKIP_COUNTERS].sort());
    expect(ev.skip_lang).toBe(7);
    expect(ev.skip_no_model).toBe(0);
  });

  it('adds the groups to a day like any other count', () => {
    expect(addCounts({ skip_rule: 1 }, { skip_rule: 2, skip_engine_same: 1 })).toEqual({ skip_rule: 3, skip_engine_same: 1 });
  });
});

// A worker woken on a new day by a busy chat: each line in flight read yesterday from storage
// on its own and sent it. 60 daily events from 7 readers on 2026-12-02 (GA).
describe('the finished day', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  async function wake() {
    vi.resetModules();
    vi.useFakeTimers();
    let onAlarm: ((a: { name: string }) => void) | undefined;
    const stored: Day = { day: '2026-10-14', counts: { tr_google: 3 }, lat: [], seen: 0 };
    vi.stubGlobal('chrome', {
      runtime: { getURL: () => 'chrome-extension://x/', getManifest: () => ({ version: '1' }) },
      i18n: { getUILanguage: () => 'fr' },
      storage: {
        local: {
          // A fresh copy per read, as storage.local gives.
          get: async (k: string) => (k === STORAGE_KEY_USAGE ? { [k]: structuredClone(stored) } : {}),
          set: async () => undefined,
          remove: async () => undefined,
        },
      },
      alarms: { get: async () => undefined, create: async () => undefined, clear: async () => undefined, onAlarm: { addListener: (l: typeof onAlarm) => void (onAlarm = l) } },
    });
    const sent = vi.fn(async (_url: string, _init: RequestInit) => new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', sent);
    return { sent, m: await import('./usage'), fire: (name: string) => onAlarm?.({ name }) };
  }

  it('is sent once when a burst of lines wakes the worker on a new day', async () => {
    const { sent, m } = await wake();
    m.installUsage(() => ({ ...defaultSettings(), usageStats: true }), () => undefined, Promise.resolve());
    await Promise.all(Array.from({ length: 8 }, () => m.recordTranslation('google', false, 100)));
    expect(sent).toHaveBeenCalledTimes(1);
    const body = JSON.parse(sent.mock.calls[0]?.[1].body as string) as { events: { name: string }[] };
    expect(body.events.map((e) => e.name)).toEqual(['daily_usage', 'daily_skips']);
  });

  // The hourly alarm is what wakes an idle worker: judged on the defaults (no consent), the day was dropped.
  it('waits for the stored settings before it is closed', async () => {
    const { sent, m, fire } = await wake();
    let s = defaultSettings();
    let loaded: () => void = () => undefined;
    m.installUsage(() => s, () => undefined, new Promise<void>((r) => (loaded = r)));
    fire('kt-usage');
    await vi.advanceTimersByTimeAsync(10);
    s = { ...s, usageStats: true };
    loaded();
    await vi.advanceTimersByTimeAsync(10);
    expect(sent).toHaveBeenCalledTimes(1);
  });
});

// Forgotten with the consent, the day came back with the line that was being counted.
it('writes nothing for a line that was being counted when consent is withdrawn', async () => {
  const store: Record<string, unknown> = {};
  let read: () => void = () => undefined;
  vi.stubGlobal('chrome', {
    storage: {
      local: {
        get: () => new Promise((resolve) => (read = () => resolve({}))),
        set: async (o: Record<string, unknown>) => void Object.assign(store, structuredClone(o)),
        remove: async (k: string) => void delete store[k],
      },
    },
    runtime: { getURL: () => 'chrome-extension://id/' },
    alarms: { onAlarm: { addListener: () => undefined } },
  });
  vi.resetModules();
  const usage = await import('./usage');
  let usageStats = true;
  usage.installUsage(() => ({ ...defaultSettings(), usageStats }), () => undefined, Promise.resolve());
  const counted = Promise.all([usage.addUsage({ skipped: 2 }, undefined), usage.recordTranslation('google', false, 40), usage.recordProviderError()]);
  await new Promise((r) => setTimeout(r, 0));
  usageStats = false;
  await usage.dropUsage();
  read();
  await counted;
  await usage.flushUsage();
  expect(store[STORAGE_KEY_USAGE]).toBeUndefined();
  vi.unstubAllGlobals();
});
