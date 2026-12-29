import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEY_DEEPL_KEY, STORAGE_KEY_MYMEMORY_EMAIL, STORAGE_KEY_SETTINGS } from './constants';
import { vueDeChaine } from './channelLang';
import { defaultSettings, importSettings, loadSettings, resetSettings, saveSettings } from './settings';

/**
 * Stored settings this build cannot fully read: a newer version on another synced
 * device wrote a value unknown here, or a record was damaged. What cannot be read
 * costs that setting only, never the others, and never what the next save writes.
 */

const sync = new Map<string, unknown>();
const local = new Map<string, unknown>();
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
  vi.stubGlobal('chrome', { storage: { sync: area(sync), local: area(local) } });
});
afterEach(() => vi.unstubAllGlobals());

const mine = { targetLang: 'ja', blacklistUsers: ['someone'], glossary: ['a->b'], pauseWhenHidden: false };
const stored = (extra: Record<string, unknown>) => sync.set(STORAGE_KEY_SETTINGS, { ...defaultSettings(), ...mine, ...extra });
const blob = () => sync.get(STORAGE_KEY_SETTINGS) as Record<string, unknown>;

describe('a stored value this build cannot read', () => {
  it.each<[string, Record<string, unknown>]>([
    ['an interface language from a newer version', { uiLang: 'sw' }],
    ['a display style from a newer version', { displayStyle: 'bubble' }],
    ['a number out of bounds', { cacheMaxEntries: 9_000_000 }],
    ['a list of the wrong type', { channelLangs: 'oops' }],
    ['a language named as what every object carries', { composeTargetLang: 'constructor' }],
  ])('%s costs that setting only, and the next save keeps the rest', async (_name, extra) => {
    stored(extra);
    const read = await loadSettings();
    expect(read).toMatchObject(mine);
    const key = Object.keys(extra)[0] as keyof ReturnType<typeof defaultSettings>;
    expect(read[key]).toEqual(defaultSettings()[key]);
    await saveSettings({ showOriginal: false });
    expect(blob()).toMatchObject({ ...mine, showOriginal: false });
  });

  it('keeps the engines the reader had when one in the list is unknown, and adds none back', async () => {
    stored({ providerOrder: ['newengine', 'google'] });
    expect((await loadSettings()).providerOrder).toEqual(['google']);
  });

  it('keeps the default engines when every stored one is unknown', async () => {
    stored({ providerOrder: ['newengine'] });
    expect((await loadSettings()).providerOrder).toEqual(defaultSettings().providerOrder);
  });

  it.each([null, 5, 'google', {}, { a: 1 }])('an engine list that is %o reads as the default one', async (providerOrder) => {
    stored({ providerOrder });
    expect(await loadSettings()).toMatchObject({ ...mine, providerOrder: defaultSettings().providerOrder });
  });

  it('does not take a longer chain for the old default one', async () => {
    stored({ providerOrder: ['google', 'mymemory', 'lingva', 'newengine'] });
    expect((await loadSettings()).providerOrder).toEqual(['google', 'mymemory', 'lingva']);
  });

  it.each<[string, Record<string, unknown>, unknown]>([
    ['blacklistUsers', { blacklistUsers: ['someone', 'other', 5] }, ['someone', 'other']],
    ['blockedKeywords', { blockedKeywords: ['word', null] }, ['word']],
    ['favoriteLangs', { favoriteLangs: ['fr', 5, 'ja'] }, ['fr', 'ja']],
    ['channelLangs', { channelLangs: { a: 'de', b: { lang: 'fr' } } }, { a: 'de' }],
  ])('one bad entry in %s costs that entry only', async (key, extra, want) => {
    stored(extra);
    expect(((await loadSettings()) as unknown as Record<string, unknown>)[key]).toEqual(want);
  });

  it('a list of paused channels longer than this build adds keeps every one of them paused', async () => {
    const pausedChannels = Array.from({ length: 60 }, (_, i) => `c${i}`);
    stored({ pausedChannels });
    const read = await loadSettings();
    expect(pausedChannels.filter((c) => vueDeChaine(read, c).enabled)).toEqual([]);
    await saveSettings({ showOriginal: false });
    expect(blob().pausedChannels).toEqual(pausedChannels);
  });

  it('a record that is not an object reads as the defaults', async () => {
    sync.set(STORAGE_KEY_SETTINGS, 'garbage');
    expect(await loadSettings()).toEqual(defaultSettings());
  });

  it.each([STORAGE_KEY_DEEPL_KEY, STORAGE_KEY_MYMEMORY_EMAIL])('a damaged %s on this device does not stop settings from saving', async (key) => {
    local.set(key, 42);
    await saveSettings({ targetLang: 'fr' });
    expect((await loadSettings()).targetLang).toBe('fr');
  });
});

describe('what this build cannot read stays in sync as it was', () => {
  const newer = {
    accent: 'future', targetLang: 'xx-future', providerOrder: ['google', 'newengine'], blacklistUsers: ['someone', 5],
    pausedChannels: ['a', { slug: 'b' }], futureSetting: { on: true },
  };

  it('a save of another setting leaves it, and a choice made here replaces it', async () => {
    stored(newer);
    await saveSettings({ showOriginal: false });
    expect(blob()).toMatchObject({ ...newer, showOriginal: false });
    await saveSettings({ accent: 'violet', blacklistUsers: ['other'], targetLang: 'auto' });
    expect(blob()).toMatchObject({ ...newer, accent: 'violet', blacklistUsers: ['other'], targetLang: 'auto' });
  });

  it.each<[string, Record<string, unknown>]>([
    ['the engine mark is missing', { engineModeMoved: undefined }],
    ['the engine mark is damaged', { engineModeMoved: 'x' }],
    ['the retired engine is cleaned', { providerOrder: ['google', 'mymemory', 'lingva'] }],
    ['on-device only had on-device off', { engineMode: 'local-only', localEnabled: false }],
    ['a DeepL key was still synced', { deeplApiKey: 'k:fx' }],
  ])('reading alone never drops it, when %s', async (_name, extra) => {
    stored({ ...newer, ...extra });
    await loadSettings();
    const { providerOrder: _engines, ...others } = newer;
    expect(blob()).toMatchObject(others);
    expect(blob().deeplApiKey).toBe('');
  });

  it('an import leaves it, a reset does not', async () => {
    stored(newer);
    await importSettings(JSON.stringify({ ...defaultSettings(), glossary: ['c->d'] }));
    expect(blob()).toMatchObject({ accent: 'future', futureSetting: { on: true }, glossary: ['c->d'] });
    await resetSettings();
    expect(blob()).toEqual(defaultSettings());
  });

  it('never leaves a key or an address in sync, readable or not', async () => {
    stored({ deeplApiKey: 42, myMemoryEmail: 'not an address' });
    await saveSettings({ showOriginal: false });
    expect(blob()).toMatchObject({ deeplApiKey: '', myMemoryEmail: '' });
  });
});

describe('the key and the email never stay in sync, readable or not', () => {
  it('an email with spaces around it moves to this device, without them', async () => {
    stored({ myMemoryEmail: ' me@example.com ' });
    expect((await loadSettings()).myMemoryEmail).toBe('me@example.com');
    expect(local.get(STORAGE_KEY_MYMEMORY_EMAIL)).toBe('me@example.com');
    expect(blob()).toMatchObject({ ...mine, myMemoryEmail: '' });
  });

  it.each<[string, unknown]>([
    ['deeplApiKey', 12345],
    ['deeplApiKey', { key: 'secret' }],
    ['deeplApiKey', ['secret']],
    ['myMemoryEmail', 'me at example'],
    ['myMemoryEmail', '   '],
    ['myMemoryEmail', ['me@example.com']],
  ])('%s stored as %o is taken off by a read, which touches nothing else', async (field, value) => {
    local.set(STORAGE_KEY_DEEPL_KEY, 'mine:fx');
    local.set(STORAGE_KEY_MYMEMORY_EMAIL, 'mine@example.com');
    stored({ [field]: value, uiLang: 'sw' });
    const held = { deeplApiKey: 'mine:fx', myMemoryEmail: 'mine@example.com' };
    expect(await loadSettings()).toMatchObject({ ...mine, ...held });
    expect(blob()).toMatchObject({ ...mine, uiLang: 'sw', deeplApiKey: '', myMemoryEmail: '' });
    // Once: a write on every read would answer itself for ever through onChanged.
    const write = vi.spyOn(chrome.storage.sync, 'set');
    expect(await loadSettings()).toMatchObject(held);
    expect(write).not.toHaveBeenCalled();
  });

  it('a change saved while a read moves them is kept', async () => {
    stored({ myMemoryEmail: ' me@example.com ', deeplApiKey: 5 });
    const set = chrome.storage.local.set.bind(chrome.storage.local);
    // Another page saves at the very moment this one puts the address away.
    chrome.storage.local.set = ((o: object) => {
      sync.set(STORAGE_KEY_SETTINGS, { ...blob(), pausedChannels: ['paused_meanwhile'] });
      return set(o);
    }) as typeof set;
    await loadSettings();
    expect(blob()).toMatchObject({ pausedChannels: ['paused_meanwhile'], myMemoryEmail: '', deeplApiKey: '' });
  });

  it.each([{ deeplApiKey: 5 }, { myMemoryEmail: ' me@example.com ' }])('%o that cannot be taken off yet does not cost the settings', async (extra) => {
    stored(extra);
    vi.spyOn(chrome.storage.sync, 'set').mockRejectedValue(new Error('refused'));
    expect(await loadSettings()).toMatchObject(mine);
  });
});
