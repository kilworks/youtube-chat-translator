import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEY_DEEPL_KEY, STORAGE_KEY_MYMEMORY_EMAIL, STORAGE_KEY_SETTINGS } from './constants';
import { defaultSettings, exportSettings, importSettings, loadSettings, saveSettings, SettingsSchema, watchSettings } from './settings';

/** Edges of the settings that no test held. */

const sync = new Map<string, unknown>();
const local = new Map<string, unknown>();
let changed: ((changes: Record<string, unknown>, area: string) => void) | undefined;
const area = (m: Map<string, unknown>) => ({
  get: (k: string) => Promise.resolve(m.has(k) ? { [k]: m.get(k) } : {}),
  set: (o: Record<string, unknown>) => {
    for (const [k, v] of Object.entries(o)) m.set(k, v);
    return Promise.resolve();
  },
  remove: (k: string) => Promise.resolve(void m.delete(k)),
});

beforeEach(() => {
  sync.clear();
  local.clear();
  changed = undefined;
  vi.stubGlobal('chrome', {
    storage: {
      sync: area(sync),
      local: area(local),
      onChanged: { addListener: (l: typeof changed) => (changed = l), removeListener: () => (changed = undefined) },
    },
  });
});
afterEach(() => vi.unstubAllGlobals());

it('a new install reads these', () => {
  expect(defaultSettings()).toMatchObject({
    enabled: true, startMode: 'auto', targetLang: 'auto', displayStyle: 'below', showOriginal: true, showSourceBadge: true,
    showProviderBadge: false, showFloatingBar: true, keepDeleted: false, translatedFontScale: 1, translatedLineHeight: 1.35,
    rememberChannelLang: false, engineMode: 'cloud-first', localEnabled: true, providerOrder: ['google', 'mymemory'],
    deeplSmartRouting: true, minTextLength: 2, ignoreEnglish: true, translateSlang: true, ignoreBots: true, hideBlockedUsers: false,
    cacheMaxEntries: 15_000, cacheTtlHours: 72, concurrency: 4, perChannelBudgetPerMin: 200, pauseWhenHidden: true,
    debug: false, usageStats: false, composeEnabled: true, showComposerChip: true,
  });
});

it('a language this build does not know reads as auto, a known one stays', async () => {
  sync.set(STORAGE_KEY_SETTINGS, { ...defaultSettings(), targetLang: 'zz', composeTargetLang: 'ja' });
  expect(await loadSettings()).toMatchObject({ targetLang: 'auto', composeTargetLang: 'ja' });
});

it.each([[['a']], [null], [7]])('a record that is %o reads as the defaults', async (record) => {
  sync.set(STORAGE_KEY_SETTINGS, record);
  expect(await loadSettings()).toEqual(defaultSettings());
});

it('an address on this device that is no address does not stop settings from saving', async () => {
  local.set(STORAGE_KEY_MYMEMORY_EMAIL, 'not an address');
  await saveSettings({ targetLang: 'fr' });
  expect((await loadSettings()).targetLang).toBe('fr');
});

describe('the one-time moves hold on a device even when another drops their mark', () => {
  const old = (extra: Record<string, unknown>) => sync.set(STORAGE_KEY_SETTINGS, { ...defaultSettings(), engineModeMoved: undefined, ...extra });

  it('local-first picked afterwards stays', async () => {
    old({ engineMode: 'local-first' });
    expect((await loadSettings()).engineMode).toBe('cloud-first');
    old({ engineMode: 'local-first' });
    expect((await loadSettings()).engineMode).toBe('local-first');
  });

  it('the old default engines are cleaned once, and a chain the reader ordered is left alone', async () => {
    old({ providerOrder: ['google', 'lingva', 'mymemory'] });
    expect((await loadSettings()).providerOrder).toEqual(['google', 'lingva', 'mymemory']);
    old({ providerOrder: ['google', 'mymemory', 'lingva'] });
    expect((await loadSettings()).providerOrder).toEqual(['google', 'mymemory']);
    old({ providerOrder: ['google', 'mymemory', 'lingva'] });
    expect((await loadSettings()).providerOrder).toEqual(['google', 'mymemory', 'lingva']);
  });
});

it('a watcher is told of a change of the settings or of a key on this device, and of nothing else', async () => {
  const seen = vi.fn();
  watchSettings(seen);
  changed!({ other: {} }, 'sync');
  changed!({ other: {} }, 'local');
  changed!({ [STORAGE_KEY_SETTINGS]: {} }, 'local');
  await new Promise((ok) => setTimeout(ok, 10));
  expect(seen).not.toHaveBeenCalled();
  changed!({ [STORAGE_KEY_SETTINGS]: {} }, 'sync');
  changed!({ [STORAGE_KEY_DEEPL_KEY]: {} }, 'local');
  await new Promise((ok) => setTimeout(ok, 10));
  expect(seen).toHaveBeenCalledTimes(2);
});

describe('a settings file from the sister extension, whose accents are not all the same', () => {
  const own = SettingsSchema.shape.accent;
  it.each(['violet', 'green', 'cyan', 'a-later-colour'])('takes the file, and the colour %s only where it exists', async (accent) => {
    await saveSettings({ accent: 'amber' });
    const file = JSON.stringify({ ...(JSON.parse(await exportSettings()) as object), accent, blockedKeywords: ['word'] });
    const next = await importSettings(file);
    expect(next.blockedKeywords).toEqual(['word']);
    // 'kick' is the name both extensions store for the colour of their own site.
    expect(next.accent).toBe(own.safeParse(accent).success ? accent : 'kick');
    expect((await loadSettings()).accent).toBe(next.accent);
  });

  it('still refuses a file whose accent is not a colour name', async () => {
    await expect(importSettings(JSON.stringify({ accent: 5 }))).rejects.toThrow();
  });
});

describe('a settings file from another version', () => {
  it('brings what can be read when one setting cannot', async () => {
    const file = { ...defaultSettings(), targetLang: 'ja', displayStyle: 'bubble', providerOrder: ['google', 'newengine'], blockedKeywords: ['spam', 7] };
    expect(await importSettings(JSON.stringify(file))).toMatchObject({ targetLang: 'ja', displayStyle: 'below', providerOrder: ['google'], blockedKeywords: ['spam'] });
  });

  it('leaves alone what this device had, for a value unknown here', async () => {
    await saveSettings({ engineMode: 'local-only', displayStyle: 'inline', targetLang: 'fr' });
    const next = await importSettings(JSON.stringify({ ...defaultSettings(), engineMode: 'later', displayStyle: 'bubble', targetLang: 'ja' }));
    expect(next).toMatchObject({ engineMode: 'local-only', displayStyle: 'inline', targetLang: 'ja' });
    expect(await loadSettings()).toEqual(next);
  });

  it('is refused when it is no settings file', async () => {
    for (const json of ['[]', 'null', '7', '{}', '{"foo":1}', '{"displayStyle":"bubble"}', '{"enabled":true,"name":"other"}', '{"debug":true,"targetLang":"fr"}']) await expect(importSettings(json), json).rejects.toThrow();
  });

  // Every save before 2026-11-05 wrote local-first down, picked or not: the file gets the move the storage got.
  it('does not bring the old default engine back, and keeps one picked since', async () => {
    const { engineModeMoved: _, ...old } = defaultSettings();
    expect((await importSettings(JSON.stringify({ ...old, engineMode: 'local-first' }))).engineMode).toBe('cloud-first');
    expect((await importSettings(JSON.stringify({ ...old, engineMode: 'local-only' }))).engineMode).toBe('local-only');
    expect((await importSettings(JSON.stringify({ ...defaultSettings(), engineMode: 'local-first' }))).engineMode).toBe('local-first');
  });
});
