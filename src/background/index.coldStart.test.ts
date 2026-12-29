/** A worker whose first read of the settings fails must not serve the factory ones for as long as it lives. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEY_SETTINGS } from '~/shared/constants';

vi.mock('./cache', () => ({
  TranslationCache: class {
    setConfig(): void {}
    async warm(): Promise<void> {}
  },
  warmTargets: () => [],
}));
vi.mock('./keepalive', () => ({ listenKeepalive: () => undefined, armKeepalive: () => undefined, installKeepalive: async () => undefined, onLastTabGone: () => undefined }));
vi.mock('./updateChecker', () => ({ installUpdateCheck: () => undefined, getUpdateStatus: async () => ({}) }));

type Listener = (msg: unknown, sender: chrome.runtime.MessageSender, reply: (r: unknown) => void) => unknown;

afterEach(() => vi.unstubAllGlobals());

describe('the first read of the settings', () => {
  it('is tried again when it fails', async () => {
    let failures = 1;
    let listener: Listener | undefined;
    const area = (store: Record<string, unknown>, sync = false) => ({
      get: async () => {
        if (sync && failures > 0) {
          failures--;
          throw new Error('storage read failed');
        }
        return structuredClone(store);
      },
      set: async () => undefined,
      remove: async () => undefined,
    });
    const nothing = { addListener: () => undefined };
    vi.stubGlobal('chrome', {
      storage: { sync: area({ [STORAGE_KEY_SETTINGS]: { targetLang: 'fr', engineMode: 'local-only', engineModeMoved: true } }, true), local: area({}), onChanged: nothing },
      runtime: {
        onMessage: { addListener: (l: Listener) => (listener = l) },
        onInstalled: nothing,
        getManifest: () => ({ version: '0.0.0' }),
        getURL: (p = '') => `chrome-extension://id/${p}`,
      },
      alarms: { get: async () => ({}), create: async () => undefined, clear: async () => true, onAlarm: nothing },
      tabs: { query: async () => [] },
    });
    await import('./index');
    const answer = await new Promise((resolve) => listener!({ type: 'settings.get' }, { url: 'https://example.invalid/', tab: { id: 1 } as chrome.tabs.Tab }, resolve));
    expect(answer).toMatchObject({ type: 'settings', payload: { targetLang: 'fr', engineMode: 'local-only' } });
  });
});

// The first write of a new day is the counters'. Refused, it stopped the whole start, the daily cleaning of the cache included.
it('starts on a full disk', async () => {
  vi.resetModules();
  const alarms: string[] = [];
  const full = { get: async () => ({}), set: async () => Promise.reject(new Error('QUOTA_BYTES quota exceeded')), remove: async () => undefined };
  const nothing = { addListener: () => undefined };
  vi.stubGlobal('chrome', {
    storage: { sync: { ...full, set: async () => undefined }, local: full, onChanged: nothing },
    runtime: { onMessage: nothing, onInstalled: nothing, getManifest: () => ({ version: '0.0.0' }), getURL: (p = '') => `chrome-extension://id/${p}` },
    alarms: { get: async () => undefined, create: async (name: string) => void alarms.push(name), clear: async () => true, onAlarm: nothing },
    tabs: { query: async () => [] },
  });
  await import('./index');
  await vi.waitFor(() => expect(alarms.some((name) => /prune/i.test(name))).toBe(true));
});
