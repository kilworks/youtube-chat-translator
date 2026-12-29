import { afterEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEY_DEEPL_KEY, STORAGE_KEY_SETTINGS } from '~/shared/constants';
import type { RuntimeMessage, RuntimeResponse } from '~/shared/messages';
import type { Settings } from '~/shared/settings';

// The worker module wires listeners at import time. Its heavy neighbours (IndexedDB
// cache, alarms, usage counters) are not what these tests are about.
const gate = vi.hoisted(() => ({ warm: Promise.resolve() as Promise<void> }));
vi.mock('./cache', () => ({
  TranslationCache: class {
    setConfig(): void {}
    key(text: string, lang: string): string {
      return `${lang}::${text}`;
    }
    async get(): Promise<undefined> {
      return undefined;
    }
    async setMany(): Promise<void> {}
    warm(): Promise<void> {
      return gate.warm;
    }
    async clear(): Promise<void> {}
    async stats(): Promise<{ entries: number }> {
      return { entries: 0 };
    }
    async prune(): Promise<void> {}
  },
  warmTargets: () => [],
}));
vi.mock('./keepalive', () => ({
  listenKeepalive: () => undefined,
  armKeepalive: () => undefined,
  installKeepalive: async () => undefined,
  onLastTabGone: () => undefined,
}));
vi.mock('./updateChecker', () => ({
  installUpdateCheck: () => undefined,
  getUpdateStatus: async () => ({}),
}));
vi.mock('./lid', () => ({
  classifyLine: async (text: string) => (text === 'bonjour le monde' ? { lang: 'fr', p: 0.99 } : undefined),
}));
const counted = { providerErrors: 0 };
vi.mock('./usage', () => ({
  installUsage: () => undefined,
  addUsage: async () => undefined,
  dropUsage: async () => undefined,
  recordProviderError: async () => void counted.providerErrors++,
  recordTranslation: async () => undefined,
  flushUsage: async () => undefined,
  syncUsageAlarm: async () => undefined,
}));
vi.mock('./stats', () => ({
  StatsTracker: class {
    async load(): Promise<void> {}
    current(): { byLang: Record<string, number> } {
      return { byLang: {} };
    }
    recordRequest(): void {}
    recordThrottled(): void {}
    recordError(): void {}
    async flush(): Promise<void> {}
    async reset(): Promise<object> {
      return {};
    }
  },
}));

type Listener = (msg: RuntimeMessage, sender: chrome.runtime.MessageSender, reply: (r: RuntimeResponse) => void) => unknown;

const EXT = 'chrome-extension://abcdefghijklmnop/';
const YOUTUBE_TAB: chrome.runtime.MessageSender = { tab: { id: 1 } as chrome.tabs.Tab, url: 'https://www.youtube.com/watch?v=kTestLive01' };
const OPTIONS_PAGE: chrome.runtime.MessageSender = { url: `${EXT}src/options/index.html` };

async function loadWorker(
  sync: Record<string, unknown>,
  local: Record<string, unknown>,
  { slowSync = false } = {},
): Promise<{
  syncWrites: Record<string, unknown>[];
  alarms: string[];
  access: string[];
  sent: unknown[];
  queries: unknown[];
  ask: (m: RuntimeMessage, s: chrome.runtime.MessageSender) => Promise<RuntimeResponse>;
}> {
  const syncWrites: Record<string, unknown>[] = [];
  const alarms: string[] = [];
  const access: string[] = [];
  const sent: unknown[] = [];
  const queries: unknown[] = [];
  let listener: Listener | undefined;
  const area = (store: Record<string, unknown>, writes?: Record<string, unknown>[], slow = false) => ({
    get: async (key: string | string[]) => {
      if (slow) await new Promise((r) => setTimeout(r, 5));
      return Object.fromEntries([key].flat().filter((k) => k in store).map((k) => [k, structuredClone(store[k])]));
    },
    set: async (obj: Record<string, unknown>) => {
      writes?.push(structuredClone(obj));
      Object.assign(store, structuredClone(obj));
    },
    remove: async (key: string) => {
      delete store[key];
    },
    setAccessLevel: async (o: { accessLevel: string }) => void access.push(o.accessLevel),
  });
  // init() asks DeepL for its usage when a key is set: nothing leaves the test.
  vi.stubGlobal('fetch', async () => ({ ok: false }));
  vi.stubGlobal('chrome', {
    storage: {
      sync: area(structuredClone(sync), syncWrites, slowSync),
      local: area(structuredClone(local)),
      session: area({}),
      onChanged: { addListener: () => undefined, removeListener: () => undefined },
    },
    runtime: {
      id: 'abcdefghijklmnop',
      lastError: undefined,
      onMessage: { addListener: (l: Listener) => (listener = l) },
      onInstalled: { addListener: () => undefined },
      getManifest: () => ({ version: '3.6.2', content_scripts: [{ matches: ['https://www.youtube.com/*'] }] }),
      getURL: (p = '') => EXT + p,
      openOptionsPage: async () => undefined,
    },
    alarms: { create: (name: string) => void alarms.push(name), get: async () => undefined, onAlarm: { addListener: () => undefined } },
    commands: { onCommand: { addListener: () => undefined } },
    tabs: { query: async (q: unknown) => (queries.push(q), [{ id: 7 }]), sendMessage: async (id: number, m: unknown) => void sent.push([id, m]) },
    scripting: { executeScript: async () => [] },
  });
  vi.resetModules();
  await import('./index');
  const ask = (m: RuntimeMessage, s: chrome.runtime.MessageSender): Promise<RuntimeResponse> =>
    new Promise((resolve) => {
      listener!(m, s, resolve);
    });
  return { syncWrites, alarms, access, sent, queries, ask };
}

/** Google, one answer per line for a group and segments for a line alone. */
const googleAnswers = (input: unknown, init?: { body?: unknown }): Promise<Response> => {
  const asked = new URLSearchParams(init?.body as URLSearchParams | undefined).getAll('q');
  const alone = new URL(String(input)).searchParams.get('q') ?? '';
  return Promise.resolve(new Response(JSON.stringify(asked.length > 0 ? asked.map((q) => [`T:${q}`, 'es']) : [[[`T:${alone}`, alone]], null, 'es'])));
};

const settle = async (): Promise<void> => {
  for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0));
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('worker start with a DeepL key on the device', () => {
  // Removing DeepL from the chain is a choice. The worker used to put it back
  // first, and wrote the whole settings object, key included, into browser sync.
  it('neither syncs the key nor puts DeepL back into the chain', async () => {
    const { syncWrites } = await loadWorker(
      { [STORAGE_KEY_SETTINGS]: { providerOrder: ['google', 'mymemory'], engineModeMoved: true } },
      { [STORAGE_KEY_DEEPL_KEY]: 'secret-key:fx' },
    );
    await settle();
    for (const w of syncWrites) {
      const s = w[STORAGE_KEY_SETTINGS] as Partial<Settings>;
      expect(s.deeplApiKey ?? '').toBe('');
      expect(s.providerOrder).not.toContain('deepl');
    }
  });
});

describe('an expression the extension answers itself', () => {
  // The link travels in the line now: it hid the expression from the table, and the line went to an engine.
  it('is found beside a link, which keeps its place', async () => {
    const { ask } = await loadWorker({}, {});
    await settle();
    for (const [text, shown] of [
      ['merci', 'ありがとう'],
      ['merci youtu.be/AbC', 'ありがとう youtu.be/AbC'],
      ['youtu.be/AbC merci', 'youtu.be/AbC ありがとう'],
      ['youtu.be/a youtu.be/b merci !', 'youtu.be/a youtu.be/b ありがとう !'],
    ]) {
      const res = await ask({ type: 'translate', payload: { messageId: 'm', text: text!, targetLang: 'ja' } }, YOUTUBE_TAB);
      expect(res, text).toMatchObject({ payload: { ok: true, result: { translatedText: shown, provider: 'local' } } });
    }
  });
});

describe('an expression with a sign or words after its link', () => {
  // The link was moved behind them: "ありがとう ! youtu.be/AbC".
  it('is left to the engines, which keep the place of the link', async () => {
    for (const text of ['merci youtu.be/AbC!', 'good youtu.be/AbC morning']) {
      const { ask } = await loadWorker({}, {});
      await settle();
      const res = await ask({ type: 'translate', payload: { messageId: 'm', text, targetLang: 'ja' } }, YOUTUBE_TAB);
      expect(res, text).not.toMatchObject({ payload: { ok: true, result: { provider: 'local' } } });
    }
  });
});

describe('storage is closed to content scripts', () => {
  const stored = { [STORAGE_KEY_SETTINGS]: { providerOrder: ['deepl', 'google'] } };
  const key = { [STORAGE_KEY_DEEPL_KEY]: 'secret-key:fx' };

  // S-01: the DeepL key and the settings blob were readable and writable from a page's script.
  it('asks for trusted contexts on both areas, and an update keeps the key and the settings', async () => {
    const { access, ask } = await loadWorker(stored, key);
    await settle();
    expect(access).toEqual(['TRUSTED_CONTEXTS', 'TRUSTED_CONTEXTS']);
    const res = await ask({ type: 'settings.get' }, OPTIONS_PAGE);
    expect((res as { payload: Settings }).payload.deeplApiKey).toBe('secret-key:fx');
    expect((res as { payload: Settings }).payload.providerOrder).toEqual(['deepl', 'google']);
  });

  it('tells the chat tabs when settings change, once, and without the key', async () => {
    const { ask, sent } = await loadWorker(stored, key);
    await settle();
    sent.length = 0;
    await ask({ type: 'settings.set', payload: { targetLang: 'de' } }, OPTIONS_PAGE);
    await new Promise((r) => setTimeout(r, 120));
    expect(sent).toEqual([[7, { type: 'settings.changed' }]]);
  });

  // R-01: a chat embedded in another site lives in a tab whose own URL is not the platform's.
  it('asks every tab, not only those whose URL matches, so embedded chats hear it', async () => {
    const { ask, queries } = await loadWorker(stored, key);
    await settle();
    queries.length = 0;
    await ask({ type: 'settings.set', payload: { targetLang: 'fr' } }, OPTIONS_PAGE);
    await new Promise((r) => setTimeout(r, 120));
    expect(queries).toEqual([{}]);
  });

  // S-05: a page names its own text, channel and locale.
  it('refuses a request of the wrong shape and a locale that is not a catalogue', async () => {
    const { ask } = await loadWorker(stored, key);
    await settle();
    const bad = (payload: object) => ask({ type: 'translate', payload } as RuntimeMessage, YOUTUBE_TAB);
    const outcome = async (payload: object) => ((await bad(payload)) as { payload: { ok: boolean; error?: { code: string } } }).payload;
    expect((await outcome({ messageId: 'a', text: 'x'.repeat(2001), targetLang: 'fr' })).error?.code).toBe('invalid');
    expect((await outcome({ messageId: 'a', text: 5, targetLang: 'fr' })).error?.code).toBe('invalid');
    expect((await outcome({ messageId: 'a', text: 'hi', targetLang: 'fr', channel: 'c'.repeat(81) })).error?.code).toBe('invalid');
    expect(await ask({ type: 'i18n.chat', locale: 'constructor' }, YOUTUBE_TAB)).toEqual({ type: 'i18n.chat', payload: undefined });
    expect(((await ask({ type: 'i18n.chat', locale: 'fr' }, YOUTUBE_TAB)) as { payload?: object }).payload).toBeTypeOf('object');
  });

  // R-02: stats.local carried whatever a page put in it into the persisted counters.
  it('refuses a stats.local that is not a known language and a plain number', async () => {
    const { ask } = await loadWorker(stored, key);
    await settle();
    const send = (payload: unknown) => ask({ type: 'stats.local', payload } as RuntimeMessage, YOUTUBE_TAB);
    expect((await send({ lang: 'ja', chars: 12 })).type).toBe('ack');
    for (const bad of [{ lang: {}, chars: 1 }, { lang: 'ja', chars: 'abc' }, { lang: 'zz-nope', chars: 1 }, { lang: 'ja', chars: -1 }, { lang: 'ja', chars: 1e9 }, undefined]) {
      expect((await send(bad)).type).toBe('error');
    }
  });

  // R-03: a fresh channel name was a fresh budget.
  it('holds a ceiling over all channels together, whatever names a page rotates', async () => {
    const { ask } = await loadWorker(stored, key);
    await settle();
    const codes = await Promise.all(
      Array.from({ length: 900 }, (_, i) =>
        ask({ type: 'translate', payload: { messageId: `m${i}`, text: `hello ${i}`, targetLang: 'fr', channel: `chan${i}` } } as RuntimeMessage, YOUTUBE_TAB).then(
          (r) => (r as { payload?: { error?: { code: string }; message?: string } }).payload?.error?.code ?? (r as { payload?: { message?: string } }).payload?.message,
        ),
      ),
    );
    expect([...new Set(codes)]).toContain('channel_budget');
  }, 20_000);

  // The ceiling was charged before the channel's own budget: the lines one loud channel
  // was refused still used it up, and every other tab went untranslated with it.
  it('does not let the refused lines of one channel use up the ceiling of the others', async () => {
    const { ask } = await loadWorker({ [STORAGE_KEY_SETTINGS]: { perChannelBudgetPerMin: 10 } }, {});
    await settle();
    const tr = async (channel: string, targetLang: string) =>
      JSON.stringify(await ask({ type: 'translate', payload: { messageId: 'm', text: 'hello there', targetLang, channel, noCache: true } } as RuntimeMessage, YOUTUBE_TAB));
    // Ten languages spend the channel's ten requests, then 50 lines in an eleventh are refused.
    const loud = await Promise.all(
      ['fr', 'es', 'de', 'it', 'pl', 'pt', 'nl', 'sv', 'da', 'fi', ...Array<string>(50).fill('cs')].map((l) => tr('loud', l)),
    );
    expect(loud.filter((o) => o.includes('channel_budget'))).toHaveLength(50);
    expect(await tr('calm', 'fr')).not.toContain('channel_budget');
  });

  it('takes nothing from a channel for the lines the ceiling of all channels refuses', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const { ask } = await loadWorker({ [STORAGE_KEY_SETTINGS]: { perChannelBudgetPerMin: 10 } }, {});
      await settle();
      vi.stubGlobal('fetch', googleAnswers);
      vi.setSystemTime(Date.now() + 1_000);
      const refused = async (channel: string, targetLang: string) =>
        JSON.stringify(await ask({ type: 'translate', payload: { messageId: 'm', text: 'hello there', targetLang, channel, noCache: true } } as RuntimeMessage, YOUTUBE_TAB)).includes('channel_budget');
      // The ceiling is four channels of ten.
      const spent = await Promise.all(Array.from({ length: 40 }, (_, i) => refused(`c${i}`, 'fr')));
      expect(spent).not.toContain(true);
      const late = ['es', 'de', 'it', 'pl', 'pt', 'nl', 'sv', 'da', 'fi', 'cs'];
      expect(await Promise.all(late.map((l) => refused('late', l)))).not.toContain(false);
      // Six seconds give one request back to a channel, and four to the ceiling.
      vi.setSystemTime(Date.now() + 6_000);
      expect(await Promise.all(late.slice(0, 3).map((l) => refused('late', l)))).not.toContain(true);
    } finally {
      vi.useRealTimers();
    }
  });

  // A chat at the edge of its budget spent it a little faster than it came back, and once it was
  // empty lost the lines that opened a group.
  it('groups more once the budget runs low, instead of refusing lines', async () => {
    const w = await loadWorker({ [STORAGE_KEY_SETTINGS]: { engineModeMoved: true, perChannelBudgetPerMin: 200 } }, {});
    await settle();
    vi.stubGlobal('fetch', googleAnswers);
    vi.useFakeTimers();
    try {
      const refused: string[] = [];
      // Eight lines a second: with groups of 180 ms, 240 requests a minute for a budget of 200.
      for (let i = 0; i < 8 * 60 * 8; i++) {
        void w
          .ask({ type: 'translate', payload: { messageId: 'm', text: `steady line ${i}`, targetLang: 'fr', channel: 'steady', noCache: true } }, YOUTUBE_TAB)
          .then((r) => JSON.stringify(r).includes('channel_budget') && refused.push(`line ${i}`));
        await vi.advanceTimersByTimeAsync(125);
      }
      expect(refused).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });

  // Holding every group for the longest window under a quarter of the budget made one line in five
  // wait 260 ms more than it had to (2026-12-29): the wait follows what is left instead.
  it('holds a line no longer than the budget asks for', async () => {
    const w = await loadWorker({ [STORAGE_KEY_SETTINGS]: { engineModeMoved: true, perChannelBudgetPerMin: 200 } }, {});
    await settle();
    vi.stubGlobal('fetch', googleAnswers);
    vi.useFakeTimers();
    try {
      const waits: number[] = [];
      let refused = 0;
      // Five lines a second for five minutes: 300 requests a minute one by one, for a budget of 200.
      for (let i = 0; i < 5 * 60 * 5; i++) {
        const at = Date.now();
        void w.ask({ type: 'translate', payload: { messageId: 'm', text: `steady line ${i}`, targetLang: 'fr', channel: 'steady', noCache: true } }, YOUTUBE_TAB).then((r) => {
          waits.push(Date.now() - at);
          if (JSON.stringify(r).includes('channel_budget')) refused++;
        });
        await vi.advanceTimersByTimeAsync(i % 2 ? 130 : 270);
      }
      expect(refused).toBe(0);
      expect(waits.sort((a, b) => a - b)[Math.floor(waits.length * 0.95)]).toBeLessThan(250);
    } finally {
      vi.useRealTimers();
    }
  });

  // Google resting refuses every line before asking anything, yet each one spent the budget: ten
  // seconds of rest on a fast chat emptied it, and the lines after it were refused too.
  it('spends no budget on lines no service is asked for', async () => {
    const w = await loadWorker({ [STORAGE_KEY_SETTINGS]: { engineModeMoved: true, perChannelBudgetPerMin: 10, providerOrder: ['google'] } }, {});
    await settle();
    vi.useFakeTimers();
    try {
      const tr = async (text: string) => {
        const r = w.ask({ type: 'translate', payload: { messageId: 'm', text, targetLang: 'fr', channel: 'resting', noCache: true } }, YOUTUBE_TAB);
        await vi.advanceTimersByTimeAsync(400);
        return JSON.stringify(await r);
      };
      vi.stubGlobal('fetch', () => Promise.resolve(new Response('no', { status: 429 })));
      expect(await tr('refused by the service')).toContain('rate_limit');
      const errors = counted.providerErrors;
      const resting = await Promise.all(Array.from({ length: 50 }, (_, i) => tr(`while it rests ${i}`)));
      expect(resting.every((o) => o.includes('saturated'))).toBe(true);
      expect(counted.providerErrors, 'no service failed: none was asked').toBe(errors);
      await vi.advanceTimersByTimeAsync(3_000);
      vi.stubGlobal('fetch', googleAnswers);
      for (let i = 0; i < 5; i++) expect(await tr(`after its rest ${i}`)).toContain('"ok":true');
    } finally {
      vi.useRealTimers();
    }
  });

  // R-08: optional fields of a translate request reached the providers unchecked.
  it('refuses a translate request whose optional fields are not what they should be', async () => {
    const { ask } = await loadWorker(stored, key);
    await settle();
    const code = async (p: object) =>
      ((await ask({ type: 'translate', payload: { messageId: 'a', text: 'hi', targetLang: 'fr', ...p } } as RuntimeMessage, YOUTUBE_TAB)) as { payload: { error?: { code: string } } }).payload.error?.code;
    expect(await code({ sourceLangHint: { x: 1 } })).toBe('invalid');
    expect(await code({ noCache: 'yes' })).toBe('invalid');
    expect(await code({ messageId: 7 })).toBe('invalid');
  });

  it('keeps the hint counter for a tab, validated', async () => {
    const { ask } = await loadWorker(stored, key);
    await settle();
    expect((await ask({ type: 'hint.set', value: 3 }, YOUTUBE_TAB)).type).toBe('ack');
    expect(await ask({ type: 'hint.get' }, YOUTUBE_TAB)).toEqual({ type: 'hint', value: 3 });
    expect((await ask({ type: 'hint.set', value: 'x' as unknown as number }, YOUTUBE_TAB)).type).toBe('error');
  });
});

// P10: every message waited for the cache warm-up, the content script's first one included.
describe('a slow cache warm-up', () => {
  afterEach(() => {
    gate.warm = Promise.resolve();
  });

  it('does not hold up the settings a page asks for at start', async () => {
    gate.warm = new Promise(() => undefined);
    const { ask } = await loadWorker({ [STORAGE_KEY_SETTINGS]: { targetLang: 'ja' } }, {});
    const res = await Promise.race([
      ask({ type: 'settings.get' }, YOUTUBE_TAB),
      new Promise<'late'>((r) => setTimeout(() => r('late'), 300)),
    ]);
    expect(res).not.toBe('late');
    expect((res as { payload: Settings }).payload.targetLang).toBe('ja');
  });
});

// The worker kept DeepL on its five-minute rest after the key that earned it was replaced.
describe('correcting a refused DeepL key', () => {
  it('puts DeepL back in the chain once the new key is typed', async () => {
    const { ask } = await loadWorker(
      { [STORAGE_KEY_SETTINGS]: { providerOrder: ['deepl', 'google'], engineModeMoved: true, targetLang: 'fr' } },
      { [STORAGE_KEY_DEEPL_KEY]: 'wrong:fx' },
    );
    await settle();
    vi.stubGlobal('fetch', async (url: string) =>
      new URL(url).hostname.endsWith('.deepl.com')
        ? new Response('', { status: 403 })
        : new Response(JSON.stringify([[['bonjour', 'hello', null, null, 10]], null, 'en']), { status: 200 }),
    );
    const cooldown = async (): Promise<number | undefined> => {
      const res = await ask({ type: 'providers.status' }, OPTIONS_PAGE);
      return res.type === 'providers' ? res.payload.find((p) => p.id === 'deepl')?.cooldownLeftSec : undefined;
    };
    await ask({ type: 'translate', payload: { messageId: '1', text: 'hello there friend', targetLang: 'fr', noCache: true } }, OPTIONS_PAGE);
    expect(await cooldown()).toBeGreaterThan(0);
    await ask({ type: 'settings.set', payload: { debug: false } }, OPTIONS_PAGE);
    expect(await cooldown(), 'another setting changes nothing').toBeGreaterThan(0);
    await ask({ type: 'settings.set', payload: { deeplApiKey: 'right:fx' } }, OPTIONS_PAGE);
    expect(await cooldown(), 'still typing').toBeGreaterThan(0);
    await vi.waitFor(async () => expect(await cooldown()).toBe(0), { timeout: 3_000 });
  });
});

describe('cache housekeeping', () => {
  it('schedules the daily prune at start', async () => {
    const { alarms } = await loadWorker({}, {});
    await settle();
    expect(alarms).toContain('kt-cache-prune');
  });
});

/**
 * A YouTube tab is the least trusted place that can reach the worker: a renderer
 * compromised through the page can send anything the content script can. It
 * used to get the DeepL key with every settings answer, and could reset
 * everything, clear the cache or point the chat at another server.
 */
describe('what a YouTube tab may ask the worker', () => {
  const stored = { [STORAGE_KEY_SETTINGS]: { providerOrder: ['deepl', 'google'], myMemoryEmail: 'me@example.com', lingvaInstance: 'https://lingva.example/secret-token' } };
  const key = { [STORAGE_KEY_DEEPL_KEY]: 'secret-key:fx' };

  it('gets settings without the DeepL key or the MyMemory email', async () => {
    const { ask } = await loadWorker(stored, key);
    await settle();
    const res = await ask({ type: 'settings.get' }, YOUTUBE_TAB);
    expect(res.type).toBe('settings');
    expect((res as { payload: Settings }).payload.deeplApiKey).toBe('');
    expect((res as { payload: Settings }).payload.myMemoryEmail).toBe('');
  });

  it('takes the answer to the stats question once, then never again', async () => {
    const { ask } = await loadWorker({ [STORAGE_KEY_SETTINGS]: { usageStatsAsked: false } }, key);
    await settle();
    const res = await ask({ type: 'settings.set', payload: { usageStats: true, usageStatsAsked: true } }, YOUTUBE_TAB);
    expect((res as { payload: Settings }).payload.usageStats).toBe(true);
    expect((await ask({ type: 'settings.set', payload: { usageStats: false } }, YOUTUBE_TAB)).type).toBe('error');
  });

  it('cannot reset the settings or clear the cache', async () => {
    const { ask } = await loadWorker(stored, key);
    await settle();
    expect((await ask({ type: 'settings.reset' }, YOUTUBE_TAB)).type).toBe('error');
    expect((await ask({ type: 'cache.clear' }, YOUTUBE_TAB)).type).toBe('error');
  });

  it('never reads the address of your own Lingva server', async () => {
    const { ask } = await loadWorker(stored, key);
    await settle();
    for (const m of [{ type: 'settings.get' }, { type: 'settings.set', payload: { targetLang: 'de' } }] as const) {
      expect(JSON.stringify(await ask(m, YOUTUBE_TAB))).not.toContain('secret-token');
    }
  });

  it('cannot write the key, the engines or the Lingva server', async () => {
    const { ask, syncWrites } = await loadWorker(stored, key);
    await settle();
    syncWrites.length = 0;
    for (const payload of [{ deeplApiKey: 'x' }, { providerOrder: ['lingva'] as Settings['providerOrder'] }, { lingvaInstance: 'https://evil.example' }]) {
      expect((await ask({ type: 'settings.set', payload }, YOUTUBE_TAB)).type).toBe('error');
    }
    expect(syncWrites).toEqual([]);
  });

  it('can still write what the chat bar and the composer write', async () => {
    const { ask } = await loadWorker(stored, key);
    await settle();
    const res = await ask({ type: 'settings.set', payload: { targetLang: 'de' }, pause: { slug: 'x', on: true } }, YOUTUBE_TAB);
    expect(res.type).toBe('settings');
    expect((res as { payload: Settings }).payload.deeplApiKey).toBe('');
    expect((res as { payload: Settings }).payload.myMemoryEmail).toBe('');
  });

  it('keeps every channel paused or resumed at the same instant by several tabs', async () => {
    const { ask } = await loadWorker({ [STORAGE_KEY_SETTINGS]: { ...stored[STORAGE_KEY_SETTINGS], pausedChannels: ['old', 'kept'] } }, key);
    await settle();
    const press = (slug: string, on: boolean) => ask({ type: 'settings.set', payload: {}, pause: { slug, on } }, YOUTUBE_TAB);
    await Promise.all([press('aaa', true), press('bbb', true), press('old', false), press('aaa', true)]);
    const res = (await ask({ type: 'settings.get' }, OPTIONS_PAGE)) as { payload: Settings };
    expect([...res.payload.pausedChannels].sort()).toEqual(['aaa', 'bbb', 'kept']);
  });

  it('refuses the pause past the last place, and a pause that is not one', async () => {
    const pausedChannels = Array.from({ length: 49 }, (_, i) => `c${i}`);
    const { ask } = await loadWorker({ [STORAGE_KEY_SETTINGS]: { ...stored[STORAGE_KEY_SETTINGS], pausedChannels } }, key);
    await settle();
    const send = (pause: unknown) => ask({ type: 'settings.set', payload: {}, pause } as RuntimeMessage, YOUTUBE_TAB);
    const types = (await Promise.all([send({ slug: 'aaa', on: true }), send({ slug: 'bbb', on: true })])).map((r) => r.type);
    expect(types).toEqual(['settings', 'error']);
    for (const bad of [null, 'aaa', {}, { slug: 5, on: true }, { slug: '', on: true }, { slug: 'x'.repeat(200), on: true }, { slug: 'c1', on: 'no' }]) {
      expect((await send(bad)).type).toBe('error');
    }
    expect((await ask({ type: 'settings.set', payload: { pausedChannels: [] } }, YOUTUBE_TAB)).type).toBe('error');
    const res = (await ask({ type: 'settings.get' }, OPTIONS_PAGE)) as { payload: Settings };
    expect(res.payload.pausedChannels).toEqual(['aaa', ...pausedChannels]);
  });

  it('leaves the options page every right, the key included', async () => {
    const { ask } = await loadWorker(stored, key);
    await settle();
    const res = await ask({ type: 'settings.get' }, OPTIONS_PAGE);
    expect((res as { payload: Settings }).payload.deeplApiKey).toBe('secret-key:fx');
    expect((res as { payload: Settings }).payload.myMemoryEmail).toBe('me@example.com');
    expect((res as { payload: Settings }).payload.lingvaInstance).toBe('https://lingva.example/secret-token');
    expect((await ask({ type: 'cache.clear' }, OPTIONS_PAGE)).type).toBe('ack');
  });

  it('answers lid.detect for valid strings and rejects oversized or non-string payloads', async () => {
    const { ask } = await loadWorker(stored, key);
    await settle();
    expect(await ask({ type: 'lid.detect', text: 'bonjour le monde' }, YOUTUBE_TAB)).toEqual({
      type: 'lid.result',
      payload: { lang: 'fr', p: 0.99 },
    });
    expect((await ask({ type: 'lid.detect', text: 'x'.repeat(2001) }, YOUTUBE_TAB)).type).toBe('error');
    expect((await ask({ type: 'lid.detect', text: 42 as unknown as string }, YOUTUBE_TAB)).type).toBe('error');
  });
});

// A message can wake the worker and arrive before init() has read storage:
// it used to be answered with the defaults, not the reader's settings.
describe('a message that wakes the worker', () => {
  it('is answered with the stored settings, not the defaults', async () => {
    const { ask } = await loadWorker({ [STORAGE_KEY_SETTINGS]: { targetLang: 'ja', engineModeMoved: true } }, {}, { slowSync: true });
    const res = await ask({ type: 'settings.get' }, OPTIONS_PAGE);
    expect((res as { payload: Settings }).payload.targetLang).toBe('ja');
  });
});

// "On-device only" is a promise about the network: the draft went to Google, then to MyMemory.
describe('on-device only', () => {
  it('sends neither a chat line nor a draft to an engine', async () => {
    const { ask } = await loadWorker({ [STORAGE_KEY_SETTINGS]: { engineMode: 'local-only', engineModeMoved: true } }, {});
    await settle();
    const fetched: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => (fetched.push(String(url)), { ok: false, status: 503 }));
    for (const messageId of ['dom', 'compose:1']) {
      const res = await ask({ type: 'translate', payload: { messageId, text: `mon texte ${messageId}`, targetLang: 'zh' } } as RuntimeMessage, YOUTUBE_TAB);
      expect(fetched).toEqual([]);
      expect((res as { payload: { error?: { code: string } } }).payload.error?.code).toBe('disabled');
    }
  });
});

/** The phrase table answers without a service: the language of its row is all that names the line. */
describe('a line the phrase table answers', () => {
  const tr = async (text: string, extra: Record<string, unknown> = {}) => {
    const { ask } = await loadWorker({ [STORAGE_KEY_SETTINGS]: { engineModeMoved: true } }, {});
    await settle();
    const res = (await ask({ type: 'translate', payload: { messageId: 'm', text, targetLang: 'ja', channel: 'c', ...extra } } as RuntimeMessage, YOUTUBE_TAB)) as {
      payload: { ok: boolean; result?: { detectedLang: string; provider: string } };
    };
    return res.payload.result;
  };

  it('names the language its row is written in', async () => {
    expect(await tr('good game!')).toMatchObject({ provider: 'local', detectedLang: 'en' });
    expect(await tr('merci')).toMatchObject({ provider: 'local', detectedLang: 'fr' });
    // A hint may be only what the stream supposed: the row knows better.
    expect(await tr('good game', { sourceLangHint: 'ja' })).toMatchObject({ detectedLang: 'en' });
  });

  it('names none for a row written in the language the reader reads', async () => {
    expect(await tr('arigatou')).toMatchObject({ provider: 'local', translatedText: 'ありがとう', detectedLang: 'auto' });
  });

  it('names none for a row written in several languages, and keeps a language the page already named', async () => {
    expect(await tr('bravo')).toMatchObject({ provider: 'local', detectedLang: 'auto' });
    expect(await tr('bravo', { sourceLangHint: 'it' })).toMatchObject({ detectedLang: 'it' });
  });
});

describe('the DeepL allowance', () => {
  // Kept 30 s to spare DeepL, whatever the key: the second account showed the first one's numbers.
  it('is asked again when the key changes', async () => {
    const { ask } = await loadWorker({}, { [STORAGE_KEY_DEEPL_KEY]: 'first:fx' });
    vi.stubGlobal('fetch', async (_url: string, init: { headers: { Authorization: string } }) => ({
      ok: true,
      json: async () => ({ character_count: init.headers.Authorization.includes('first') ? 1 : 2, character_limit: 500_000 }),
    }));
    expect(await ask({ type: 'deepl.usage' }, OPTIONS_PAGE)).toMatchObject({ payload: { count: 1 } });
    await ask({ type: 'settings.set', payload: { deeplApiKey: 'second:fx' } }, OPTIONS_PAGE);
    expect(await ask({ type: 'deepl.usage' }, OPTIONS_PAGE)).toMatchObject({ payload: { count: 2 } });
  });
});

// An email raises the MyMemory daily allowance: the reader who just gave one is not made to wait out the old cap.
describe('MyMemory email', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('asks MyMemory again as soon as the address changes', async () => {
    const worker = await loadWorker({ [STORAGE_KEY_SETTINGS]: { providerOrder: ['mymemory'] } }, {});
    const words = 'MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY.';
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ responseData: { translatedText: words }, responseStatus: 429, responseDetails: words }), { status: 429 }));
    const rest = async (): Promise<number | undefined> => {
      const r = await worker.ask({ type: 'providers.status' }, OPTIONS_PAGE);
      return r.type === 'providers' ? r.payload[0]?.cooldownLeftSec : undefined;
    };
    await worker.ask({ type: 'translate', payload: { messageId: '1', text: 'hola a todos', targetLang: 'fr', noCache: true } }, YOUTUBE_TAB);
    expect(await rest()).toBeGreaterThan(200);
    await worker.ask({ type: 'settings.set', payload: { myMemoryEmail: 'reader@example.com' } }, OPTIONS_PAGE);
    expect(await rest()).toBe(0);
  });
});
