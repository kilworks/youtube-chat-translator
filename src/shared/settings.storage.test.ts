import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEY_DEEPL_KEY, STORAGE_KEY_MYMEMORY_EMAIL, STORAGE_KEY_SETTINGS } from './constants';
import { defaultSettings, exportSettings, importSettings, loadSettings, resetSettings, saveSettings } from './settings';

/**
 * Where the DeepL key is stored, asserted against the storage areas themselves.
 *
 * The schema keeps `deeplApiKey` on the Settings object, so every consumer and
 * every assertion about behaviour still passes whether the key is synced or not.
 * Only the areas can tell the difference, which is why these tests read them
 * directly instead of going through loadSettings.
 */

function fakeChrome() {
  const sync = new Map<string, unknown>();
  const local = new Map<string, unknown>();
  const fail = { syncSet: false, localSet: false };
  const area = (m: Map<string, unknown>, isSync: boolean) => ({
    get: (k: string) => Promise.resolve(m.has(k) ? { [k]: m.get(k) } : {}),
    set: (o: Record<string, unknown>) => {
      if (isSync && fail.syncSet) return Promise.reject(new Error('sync write failed'));
      if (!isSync && fail.localSet) return Promise.reject(new Error('local write failed'));
      for (const [k, v] of Object.entries(o)) m.set(k, v);
      return Promise.resolve();
    },
    remove: (k: string) => {
      m.delete(k);
      return Promise.resolve();
    },
  });
  return { sync, local, fail, api: { storage: { sync: area(sync, true), local: area(local, false) } } };
}

let env: ReturnType<typeof fakeChrome>;
const syncedBlob = () => env.sync.get(STORAGE_KEY_SETTINGS) as Record<string, unknown> | undefined;
const heldKey = () => env.local.get(STORAGE_KEY_DEEPL_KEY) as string | undefined;

beforeEach(() => {
  env = fakeChrome();
  vi.stubGlobal('chrome', env.api);
});
afterEach(() => vi.unstubAllGlobals());

describe('the DeepL key never reaches synced storage', () => {
  it('keeps it out of the blob when it is saved', async () => {
    await saveSettings({ deeplApiKey: 'secret-abc', targetLang: 'fr' });
    expect(heldKey()).toBe('secret-abc');
    expect(syncedBlob()?.deeplApiKey).toBe('');
    // Control: the same call must still sync everything that is not the key, or
    // the assertion above would pass on a write that simply did nothing.
    expect(syncedBlob()?.targetLang).toBe('fr');
  });

  it('keeps it out on an unrelated later save', async () => {
    await saveSettings({ deeplApiKey: 'secret-abc' });
    await saveSettings({ targetLang: 'de' });
    expect(syncedBlob()?.deeplApiKey).toBe('');
    expect(heldKey()).toBe('secret-abc');
  });

  it('hands the key back on the Settings object so consumers see no change', async () => {
    await saveSettings({ deeplApiKey: 'secret-abc' });
    expect((await loadSettings()).deeplApiKey).toBe('secret-abc');
  });
});

describe('migration from a build that synced the key', () => {
  it('moves a stray key out of the blob and keeps serving it', async () => {
    env.sync.set(STORAGE_KEY_SETTINGS, { ...defaultSettings(), deeplApiKey: 'legacy-xyz' });
    const s = await loadSettings();
    expect(s.deeplApiKey).toBe('legacy-xyz');
    expect(heldKey()).toBe('legacy-xyz');
    expect(syncedBlob()?.deeplApiKey).toBe('');
  });

  it('is idempotent', async () => {
    env.sync.set(STORAGE_KEY_SETTINGS, { ...defaultSettings(), deeplApiKey: 'legacy-xyz' });
    await loadSettings();
    const second = await loadSettings();
    expect(second.deeplApiKey).toBe('legacy-xyz');
    expect(syncedBlob()?.deeplApiKey).toBe('');
  });

  it('does not lose the key when clearing sync fails', async () => {
    // The ordering is the point: local is written first, so a failure on the
    // clear leaves the key in both places rather than in neither.
    env.sync.set(STORAGE_KEY_SETTINGS, { ...defaultSettings(), deeplApiKey: 'legacy-xyz' });
    env.fail.syncSet = true;
    await expect(loadSettings()).rejects.toThrow('sync write failed');
    expect(heldKey()).toBe('legacy-xyz');
    env.fail.syncSet = false;
    expect((await loadSettings()).deeplApiKey).toBe('legacy-xyz');
  });
});

// Its field says "Stays on this device", and 3.9.0 (1.4.0 on Twitch) synced it.
describe('the MyMemory email never reaches synced storage', () => {
  const heldEmail = () => env.local.get(STORAGE_KEY_MYMEMORY_EMAIL) as string | undefined;

  it('keeps it out of the blob, on its own save and on later ones', async () => {
    await saveSettings({ myMemoryEmail: 'me@example.com', targetLang: 'fr' });
    await saveSettings({ targetLang: 'de' });
    expect(heldEmail()).toBe('me@example.com');
    expect(JSON.stringify(syncedBlob())).not.toContain('me@example.com');
    expect(syncedBlob()?.targetLang).toBe('de');
    expect((await loadSettings()).myMemoryEmail).toBe('me@example.com');
  });

  it('moves an email already synced, and leaves the key of this device alone', async () => {
    env.local.set(STORAGE_KEY_DEEPL_KEY, 'mine');
    env.sync.set(STORAGE_KEY_SETTINGS, { ...defaultSettings(), myMemoryEmail: 'me@example.com' });
    const s = await loadSettings();
    expect(s).toMatchObject({ myMemoryEmail: 'me@example.com', deeplApiKey: 'mine' });
    expect(heldEmail()).toBe('me@example.com');
    expect(syncedBlob()?.myMemoryEmail).toBe('');
    expect((await loadSettings()).myMemoryEmail).toBe('me@example.com');
  });

  it('does not lose it when clearing sync fails', async () => {
    env.sync.set(STORAGE_KEY_SETTINGS, { ...defaultSettings(), myMemoryEmail: 'me@example.com' });
    env.fail.syncSet = true;
    await expect(loadSettings()).rejects.toThrow('sync write failed');
    expect(heldEmail()).toBe('me@example.com');
  });

  it('does not lose it when the local write fails under an older migration', async () => {
    // A blob from before engineModeMoved (2026-11-05) is rewritten by that migration,
    // and the rewrite clears the email: it has to be held here first.
    const old: Record<string, unknown> = { ...defaultSettings(), myMemoryEmail: 'me@example.com' };
    delete old.engineModeMoved;
    env.sync.set(STORAGE_KEY_SETTINGS, old);
    env.fail.localSet = true;
    await expect(loadSettings()).rejects.toThrow('local write failed');
    expect(syncedBlob()?.myMemoryEmail).toBe('me@example.com');
    env.fail.localSet = false;
    expect((await loadSettings()).myMemoryEmail).toBe('me@example.com');
    expect(heldEmail()).toBe('me@example.com');
    expect(syncedBlob()?.myMemoryEmail).toBe('');
  });

  it('can be emptied, and a reset clears it', async () => {
    await saveSettings({ myMemoryEmail: 'me@example.com' });
    await saveSettings({ myMemoryEmail: '' });
    expect((await loadSettings()).myMemoryEmail).toBe('');
    await saveSettings({ myMemoryEmail: 'me@example.com' });
    await resetSettings();
    expect(heldEmail()).toBeUndefined();
  });
});

describe('reset and import', () => {
  it('reset clears the key too', async () => {
    await saveSettings({ deeplApiKey: 'secret-abc' });
    await resetSettings();
    expect(heldKey()).toBeUndefined();
    expect((await loadSettings()).deeplApiKey).toBe('');
  });

  it('import ignores a key in the file: it is another account, or an old copy of the reader own', async () => {
    await saveSettings({ deeplApiKey: 'mine' });
    const backup = JSON.stringify({ ...defaultSettings(), deeplApiKey: 'from-backup', targetLang: 'ja' });
    const s = await importSettings(backup);
    expect(s.deeplApiKey).toBe('mine');
    expect(heldKey()).toBe('mine');
    expect(syncedBlob()?.deeplApiKey).toBe('');
    expect(syncedBlob()?.targetLang).toBe('ja');
  });
});

// A settings file gets shared: to ask for help on Discord, or as "optimised
// settings" from someone else. It carried the DeepL key in clear, importing one
// without a key erased the key on this device, and its Lingva server became
// the one every chat line went to, with nothing on screen to say so.
describe('settings backup files', () => {
  it('never export the DeepL key', async () => {
    await saveSettings({ deeplApiKey: 'secret-abc', targetLang: 'fr' });
    const file = JSON.parse(await exportSettings()) as Record<string, unknown>;
    expect(file.deeplApiKey ?? '').toBe('');
    expect(file.targetLang).toBe('fr');
  });

  it('keep the key on this device when the imported file has none', async () => {
    await saveSettings({ deeplApiKey: 'secret-abc' });
    await importSettings(JSON.stringify({ ...defaultSettings(), targetLang: 'ja' }));
    expect(heldKey()).toBe('secret-abc');
    expect((await loadSettings()).deeplApiKey).toBe('secret-abc');
    expect(syncedBlob()?.targetLang).toBe('ja');
  });

  it("keep this device's Lingva server, whatever the file says", async () => {
    await saveSettings({ lingvaInstance: '' });
    const s = await importSettings(
      JSON.stringify({ ...defaultSettings(), lingvaInstance: 'https://lingva.example', providerOrder: ['lingva'] }),
    );
    expect(s.lingvaInstance).toBe('');
    expect(syncedBlob()?.lingvaInstance).toBe('');
    expect(syncedBlob()?.providerOrder).toEqual(['lingva']);
  });
});

// "On-device only" with on-device switched off translated nothing at all
// (engineMode.combos.test.ts). The mode is the stronger promise, no network,
// so it is the switch that follows, and every other pair stays as saved.
describe('the contradictory engine pair', () => {
  const stored = (extra: Record<string, unknown>) =>
    env.sync.set(STORAGE_KEY_SETTINGS, { ...defaultSettings(), ...extra });

  it('turns on-device back on under local-only, and writes it down', async () => {
    stored({ engineMode: 'local-only', localEnabled: false, targetLang: 'fr' });
    const s = await loadSettings();
    expect(s).toMatchObject({ engineMode: 'local-only', localEnabled: true, targetLang: 'fr' });
    expect(syncedBlob()).toMatchObject({ engineMode: 'local-only', localEnabled: true });
  });

  it('leaves the five other pairs exactly as saved', async () => {
    for (const engineMode of ['local-first', 'cloud-first', 'local-only'] as const) {
      for (const localEnabled of [true, false]) {
        if (engineMode === 'local-only' && !localEnabled) continue;
        stored({ engineMode, localEnabled });
        expect(await loadSettings()).toMatchObject({ engineMode, localEnabled });
      }
    }
  });
});

// UI-08: cloud first is the default, as in Kick Chat Translator. A blob written while
// on-device first was the default says nothing about a choice, so it moves once.
describe('the engine default moved to cloud first', () => {
  const old = (engineMode: string) => {
    const { engineModeMoved: _flag, ...rest } = defaultSettings();
    env.sync.set(STORAGE_KEY_SETTINGS, { ...rest, engineMode, targetLang: 'fr' });
  };

  it('starts a new reader on cloud first', async () => {
    expect((await loadSettings()).engineMode).toBe('cloud-first');
  });

  it('moves a reader still on the old default, once, and keeps every other setting', async () => {
    old('local-first');
    expect(await loadSettings()).toMatchObject({ engineMode: 'cloud-first', targetLang: 'fr' });
    expect(syncedBlob()).toMatchObject({ engineMode: 'cloud-first', engineModeMoved: true });
  });

  it('keeps on-device only for the reader who chose it', async () => {
    old('local-only');
    expect((await loadSettings()).engineMode).toBe('local-only');
  });

  // R-11: a device on the previous version strips the flag when it saves, and the move ran again.
  it('does not move a deliberate on-device first again when an older device strips the flag', async () => {
    old('local-first');
    await loadSettings();
    await saveSettings({ engineMode: 'local-first' });
    const { engineModeMoved: _gone, ...stripped } = syncedBlob() as Record<string, unknown>;
    env.sync.set(STORAGE_KEY_SETTINGS, stripped);
    expect((await loadSettings()).engineMode).toBe('local-first');
  });

  it('holds on-device first once the reader picks it again', async () => {
    old('local-first');
    await loadSettings();
    await saveSettings({ engineMode: 'local-first' });
    expect((await loadSettings()).engineMode).toBe('local-first');
  });
});

// S-03 and S-04: what a shared file may carry in, and what it carries out.
describe('what a settings file may change on this device', () => {
  it('cannot switch on usage statistics, set the e-mail, or touch the watched channels', async () => {
    await saveSettings({ usageStats: false, usageStatsAsked: false, myMemoryEmail: 'me@example.com', pausedChannels: ['mine'], channelLangs: { mine: 'fr' } });
    const s = await importSettings(
      JSON.stringify({
        ...defaultSettings(),
        usageStats: true,
        usageStatsAsked: true,
        myMemoryEmail: 'attacker@example.com',
        pausedChannels: ['theirs'],
        channelLangs: { theirs: 'de' },
        targetLang: 'ja',
      }),
    );
    expect(s).toMatchObject({
      usageStats: false,
      usageStatsAsked: false,
      myMemoryEmail: 'me@example.com',
      pausedChannels: ['mine'],
      channelLangs: { mine: 'fr' },
      targetLang: 'ja',
    });
  });

  it('does not export the e-mail, the Lingva server or the channels watched', async () => {
    await saveSettings({
      myMemoryEmail: 'me@example.com',
      lingvaInstance: 'https://lingva.example/secret-token',
      pausedChannels: ['mine'],
      channelLangs: { mine: 'fr' },
      blockedKeywords: ['spoiler'],
      targetLang: 'fr',
      usageStats: true,
      usageStatsAsked: true,
    });
    const file = JSON.parse(await exportSettings()) as Record<string, unknown>;
    expect(file).toMatchObject({ myMemoryEmail: '', lingvaInstance: '', pausedChannels: [], channelLangs: {}, usageStats: false, usageStatsAsked: defaultSettings().usageStatsAsked });
    expect(file).toMatchObject({ blockedKeywords: ['spoiler'], targetLang: 'fr' });
  });
});

// R-12: a refused lock was swallowed, and nobody would know the protection was absent.
describe('restrictStorageAccess', () => {
  it('asks for trusted contexts on both areas and says when the browser refuses', async () => {
    const calls: string[] = [];
    vi.stubGlobal('chrome', {
      storage: {
        local: { setAccessLevel: async (o: { accessLevel: string }) => void calls.push(o.accessLevel) },
        sync: { setAccessLevel: async () => Promise.reject(new Error('refused')) },
      },
    });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { restrictStorageAccess } = await import('./settings');
    restrictStorageAccess();
    await new Promise((r) => setTimeout(r, 0));
    expect(calls).toEqual(['TRUSTED_CONTEXTS']);
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});

describe('two saves at once', () => {
  // The options page and a chat tab write through the same worker: each save read the settings
  // before the other had written, and the last one put the first change back.
  it('keeps both changes', async () => {
    await Promise.all([saveSettings({ targetLang: 'fr' }), saveSettings({ showOriginal: false })]);
    expect(await loadSettings()).toMatchObject({ targetLang: 'fr', showOriginal: false });
  });

  it('does not let one refused save block the next', async () => {
    env.fail.syncSet = true;
    const refused = saveSettings({ targetLang: 'fr' });
    await expect(refused).rejects.toThrow('sync write failed');
    env.fail.syncSet = false;
    await saveSettings({ showOriginal: false });
    expect(await loadSettings()).toMatchObject({ targetLang: 'auto', showOriginal: false });
  });

  it('a reset asked after a save is what stays', async () => {
    await Promise.all([saveSettings({ targetLang: 'fr' }), resetSettings()]);
    expect((await loadSettings()).targetLang).toBe('auto');
  });
});
