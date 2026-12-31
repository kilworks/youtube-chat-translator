import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultSettings } from '~/shared/settings';
import { getProviderStatus, resetProviderHealth, translateGroup } from './index';

/**
 * The cascade around `isTransliteration`.
 *
 * A provider that spells the input's sounds in the target's script answered
 * successfully and answered nothing: the reader gets ボンジュール where a
 * translation would have said こんにちは. Measured against the real Google web
 * endpoint on 90 pairs of a short expression and a non-Latin target, 18 come
 * back as a phonetic spelling.
 *
 * The chain treats that as unresolved so the next provider gets a turn, and
 * keeps the spelling so that everyone-transliterates still shows the reader
 * something instead of an error.
 *
 * Providers are exercised through a stubbed `fetch` rather than replaced, so
 * their own parsing runs. That is what caught the shape of Google's payload
 * mattering: the reply has to be redecoded by `google.ts` for this to mean
 * anything.
 */

const KATA = 'ボンジュール';
const SEMANTIC = 'こんにちは';

function settings(order: ('google' | 'mymemory' | 'lingva' | 'deepl')[]) {
  return { ...defaultSettings(), providerOrder: order, concurrency: 1 };
}

function googleBody(text: string): string {
  return JSON.stringify([[[text, 'bonjour', null, null, 10]], null, 'fr']);
}

function myMemoryBody(text: string): string {
  return JSON.stringify({ responseData: { translatedText: text }, responseStatus: 200 });
}

/** Answers per host, and records which hosts were actually asked. */
function stubFetch(answers: { google: string; mymemory: string }) {
  const seen: string[] = [];
  // Both providers under test call `fetch` with a string, so the stub takes one.
  globalThis.fetch = vi.fn(async (url: string) => {
    if (url.includes('translate.googleapis.com')) {
      seen.push('google');
      return new Response(googleBody(answers.google), { status: 200 });
    }
    if (url.includes('mymemory')) {
      seen.push('mymemory');
      return new Response(myMemoryBody(answers.mymemory), { status: 200 });
    }
    throw new Error(`unexpected host: ${url}`);
  }) as unknown as typeof fetch;
  return seen;
}

const req = (id: string, text: string) => ({ messageId: id, text, targetLang: 'ja' });

describe('translateGroup, transliteration cascade', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  // First in the file on purpose: the chain keeps a sticky provider in module
  // state, so this is the only test that can assert the order it was given.
  it('leaves a transliterated item unresolved so the next provider answers', async () => {
    const seen = stubFetch({ google: KATA, mymemory: SEMANTIC });

    const [out] = await translateGroup([req('1', 'bonjour')], settings(['google', 'mymemory']), 1);

    expect(seen).toEqual(['google', 'mymemory']);
    expect(out?.ok).toBe(true);
    if (out?.ok) {
      expect(out.result.translatedText).toBe(SEMANTIC);
      expect(out.result.provider).toBe('mymemory');
    }
  });

  // The placeholder of a link is not Latin: it hid the spelling from the check.
  it('sees a transliteration beside a link too', async () => {
    stubFetch({ google: `テスト \u27e61\u27e7`, mymemory: `${SEMANTIC} \u27e61\u27e7` });
    for (const text of ['test youtu.be/a', 'test \u27e61\u27e7']) {
      const [out] = await translateGroup([req('l', text)], settings(['google', 'mymemory']), 1);
      expect(out?.ok && out.result.translatedText, text).toContain(SEMANTIC);
    }
  });

  // "the ⟦1⟧" into Japanese: there is no word to give back. Taken for a failure, it put the engine on hold.
  it('leaves a line as typed when the answer holds only the place of its link, and keeps the engine', async () => {
    for (const texts of [['the x.com/a'], ['the x.com/a', 'the x.com/b']]) {
      stubFetch({ google: '\u27e61\u27e7', mymemory: `${SEMANTIC} \u27e61\u27e7` });
      vi.resetModules();
      const fresh = await import('./index');
      const s = settings(['google', 'mymemory']);
      const out = await fresh.translateGroup(texts.map((t, i) => req(`b${i}`, t)), s, 1);
      expect(out.map((o) => o.ok && [o.result.translatedText, o.result.provider])).toEqual(texts.map((t) => [t, 'google']));
      expect(fresh.getProviderStatus(s).find((p) => p.id === 'google')).toMatchObject({ available: true, lastError: undefined });
    }
  });

  it('keeps the spelling rather than failing when every provider transliterates', async () => {
    stubFetch({ google: KATA, mymemory: KATA });

    const [out] = await translateGroup([req('2', 'bonjour')], settings(['google', 'mymemory']), 1);

    // A kept transliteration beats a hard failure: the row shows something and
    // the retry arrow is still there.
    expect(out?.ok).toBe(true);
    if (out?.ok) expect(out.result.translatedText).toBe(KATA);
  });

  it('does not cascade a real translation', async () => {
    const seen = stubFetch({ google: SEMANTIC, mymemory: KATA });

    const [out] = await translateGroup([req('3', 'bonjour')], settings(['google', 'mymemory']), 1);

    expect(seen).not.toContain('mymemory');
    if (out?.ok) expect(out.result.translatedText).toBe(SEMANTIC);
  });

  it('does not cascade katakana for a target the guard does not cover', async () => {
    const seen = stubFetch({ google: KATA, mymemory: SEMANTIC });

    const [out] = await translateGroup(
      [{ messageId: '4', text: 'bonjour', targetLang: 'fr' }],
      settings(['google', 'mymemory']),
      1,
    );

    // Nothing about a Latin target can be a phonetic spelling in this sense, and
    // the guard returns false before looking at the output at all.
    expect(seen).not.toContain('mymemory');
    if (out?.ok) expect(out.result.translatedText).toBe(KATA);
  });
});

describe('the sticky provider expires', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.useRealTimers();
  });

  // Before the expiry, MyMemory resolved every later line for every target and Google
  // was never asked again. Witnessed red with the TTL check removed.
  it('hands the chain back to the user order after the TTL, and not before', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-03T12:00:00Z'));
    let seen = stubFetch({ google: '', mymemory: SEMANTIC });
    await translateGroup([req('s1', 'clutch')], settings(['google', 'mymemory']), 1);
    expect(seen.at(-1)).toBe('mymemory');

    // Inside the window the fallback keeps the lead: that is the anti-churn half.
    vi.setSystemTime(new Date('2026-11-03T12:00:30Z'));
    seen = stubFetch({ google: SEMANTIC, mymemory: SEMANTIC });
    await translateGroup([{ messageId: 's2', text: 'nice play', targetLang: 'fr' }], settings(['google', 'mymemory']), 1);
    expect(seen).toEqual(['mymemory']);

    // Past it, the user's first choice is asked first again.
    vi.setSystemTime(new Date('2026-11-03T12:01:01Z'));
    seen = stubFetch({ google: SEMANTIC, mymemory: SEMANTIC });
    await translateGroup([{ messageId: 's3', text: 'nice play', targetLang: 'fr' }], settings(['google', 'mymemory']), 1);
    expect(seen).toEqual(['google']);
  });

  // `clutch` to ja comes back in katakana: the next service gets that line, not the next minute of chat.
  it('keeps the lead of a provider that answered, when another finishes one line', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-03T13:00:00Z'));
    let seen = stubFetch({ google: KATA, mymemory: SEMANTIC });
    await translateGroup([req('k1', 'clutch')], settings(['google', 'mymemory']), 1);
    expect(seen).toEqual(['google', 'mymemory']);

    seen = stubFetch({ google: SEMANTIC, mymemory: SEMANTIC });
    await translateGroup([{ messageId: 'k2', text: 'nice play', targetLang: 'fr' }], settings(['google', 'mymemory']), 1);
    expect(seen).toEqual(['google']);
  });
});

// Writing in a Japanese chat goes to Google (DeepL is kept for the languages it wins at).
// That one answer then put Google ahead of a DeepL that had failed nothing, for a minute of reading.
describe('the sticky provider and an engine that works', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('keeps DeepL first for a French reader after a message written in Japanese', async () => {
    vi.resetModules();
    const { translateGroup: fresh } = await import('./index');
    globalThis.fetch = vi.fn(async (url: string) =>
      new URL(url).hostname.endsWith('.deepl.com')
        ? new Response(JSON.stringify({ translations: [{ detected_source_language: 'EN', text: 'bien joué' }] }), { status: 200 })
        : new Response(googleBody(SEMANTIC), { status: 200 }),
    ) as unknown as typeof fetch;
    const s = { ...settings(['deepl', 'google']), deeplApiKey: 'k:fx' };
    const provider = async (targetLang: string) => {
      const [o] = await fresh([{ messageId: targetLang, text: 'nice play', targetLang }], s, 1);
      return o?.ok ? o.result.provider : undefined;
    };
    expect(await provider('ja')).toBe('google');
    expect(await provider('fr')).toBe('deepl');
  });
});

describe('the detected language comes back in the product codes', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  // Measured on the free endpoint: a Hebrew line is detected 'iw' and a Chinese
  // one 'zh-CN'. Neither is a key of the language table, so the badge printed
  // "IW" and "ZH-CN" instead of the language's name.
  for (const [google, ours] of [['iw', 'he'], ['zh-CN', 'zh']] as const) {
    it(`reads Google's ${google} as ${ours}`, async () => {
      globalThis.fetch = vi.fn(async () =>
        new Response(JSON.stringify([[['hello', 'x', null, null, 10]], null, google]), { status: 200 }),
      ) as unknown as typeof fetch;
      const [out] = await translateGroup([{ messageId: '1', text: 'x', targetLang: 'en' }], settings(['google']), 1);
      expect(out?.ok && out.result.detectedLang).toBe(ours);
    });
  }
});

// A refused key rests DeepL for five minutes. The corrected key inherited that rest.
describe('a corrected DeepL key', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });
  const line = [{ messageId: 'd1', text: 'hello there', targetLang: 'fr' }];
  const withKey = (deeplApiKey: string) => ({ ...settings(['deepl', 'google']), deeplApiKey });

  it('is tried at once, even when a request sent with the old key is refused after the change', async () => {
    vi.resetModules();
    const { translateGroup: fresh, getProviderStatus, resetProviderHealth } = await import('./index');
    let refuseLate: () => void = () => undefined;
    let asked = 0;
    globalThis.fetch = vi.fn(async (url: string, init?: RequestInit) => {
      if (new URL(url).hostname === 'translate.googleapis.com') return new Response(googleBody('google'), { status: 200 });
      asked++;
      const auth = new Headers(init?.headers).get('Authorization') ?? '';
      if (auth.includes('good')) {
        return new Response(JSON.stringify({ translations: [{ detected_source_language: 'EN', text: 'deepl' }] }), { status: 200 });
      }
      if (asked === 3) await new Promise<void>((r) => (refuseLate = r));
      return new Response('', { status: 403 });
    }) as unknown as typeof fetch;
    const provider = (o: Awaited<ReturnType<typeof fresh>>) => (o[0]?.ok ? o[0].result.provider : undefined);

    expect(provider(await fresh(line, withKey('bad'), 1))).toBe('google');
    expect(provider(await fresh(line, withKey('bad'), 1)), 'a refused key rests').toBe('google');
    expect(asked).toBe(1);

    resetProviderHealth('deepl');
    expect(provider(await fresh(line, withKey('good'), 1)), 'the new key').toBe('deepl');
    const late = fresh(line, withKey('bad'), 1);
    await vi.waitFor(() => expect(asked).toBe(3));
    resetProviderHealth('deepl');
    refuseLate();
    await late;
    expect(getProviderStatus(withKey('good')).find((p) => p.id === 'deepl')?.cooldownLeftSec).toBe(0);
  });
});

describe('a provider that never answers', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.useRealTimers();
  });

  /** Google hangs and ignores its signal; MyMemory answers at once. */
  function hangingGoogle(): string[] {
    const seen: string[] = [];
    globalThis.fetch = vi.fn((url: string) => {
      if (new URL(url).hostname === 'translate.googleapis.com') {
        seen.push('google');
        return new Promise<Response>(() => undefined);
      }
      seen.push('mymemory');
      return Promise.resolve(new Response(myMemoryBody('bonjour'), { status: 200 }));
    }) as unknown as typeof fetch;
    return seen;
  }

  // Nothing bounded a provider call: one that never settled held its flush, and
  // every tab waiting on that flush with its rows on "…", until the network gave
  // up or the browser stopped the worker. A fresh module each time, since the
  // failure cools Google down for whatever runs next.
  it('gives up on a line at its deadline, as a network failure, and the next provider answers', async () => {
    vi.resetModules();
    const { translateGroup: fresh, getProviderStatus } = await import('./index');
    vi.useFakeTimers();
    const seen = hangingGoogle();
    const pending = fresh([{ messageId: 'h1', text: 'hello there', targetLang: 'fr' }], settings(['google', 'mymemory']), 1);
    await vi.advanceTimersByTimeAsync(60_000);
    const [out] = await pending;
    expect(seen).toEqual(['google', 'mymemory']);
    expect(out?.ok && out.result.translatedText).toBe('bonjour');
    // The network rung of the backoff ladder, never the five-minute quota one.
    const google = getProviderStatus(settings(['google', 'mymemory'])).find((s) => s.id === 'google');
    expect(google?.cooldownLeftSec).toBe(0);
  });

  it('gives up on a batch at its deadline and the next provider answers every line', async () => {
    vi.resetModules();
    const { translateGroup: fresh } = await import('./index');
    vi.useFakeTimers();
    const seen = hangingGoogle();
    const pending = fresh(
      [
        { messageId: 'b1', text: 'hello there', targetLang: 'fr' },
        { messageId: 'b2', text: 'good game', targetLang: 'fr' },
      ],
      settings(['google', 'mymemory']),
      1,
    );
    await vi.advanceTimersByTimeAsync(60_000);
    const out = await pending;
    expect(seen).toEqual(['google', 'mymemory', 'mymemory']);
    expect(out.map((o) => o.ok)).toEqual([true, true]);
  });

  // The test above runs on a clock that is never late. A real timer often is by a
  // millisecond, and one was enough to read "no time left": no second provider was asked.
  it('still asks the next provider when the batch deadline fires a little late', async () => {
    vi.resetModules();
    const { translateGroup: fresh } = await import('./index');
    vi.useFakeTimers();
    const onTime = Date.now.bind(Date);
    const start = onTime();
    const late = vi.spyOn(Date, 'now').mockImplementation(() => (onTime() > start ? onTime() + 20 : start));
    try {
      const seen = hangingGoogle();
      const pending = fresh(
        [
          { messageId: 'l1', text: 'hello there', targetLang: 'fr' },
          { messageId: 'l2', text: 'good game', targetLang: 'fr' },
        ],
        settings(['google', 'mymemory']),
        1,
      );
      await vi.advanceTimersByTimeAsync(60_000);
      expect((await pending).map((o) => o.ok)).toEqual([true, true]);
      expect(seen).toEqual(['google', 'mymemory', 'mymemory']);
    } finally {
      late.mockRestore();
    }
  });

  it('stops cascading to a third provider once the page answer deadline leaves no room', async () => {
    vi.resetModules();
    const { translateGroup: fresh } = await import('./index');
    vi.useFakeTimers();
    const seen: string[] = [];
    globalThis.fetch = vi.fn((url: string) => {
      if (new URL(url).hostname === 'translate.googleapis.com') {
        seen.push('google');
        return new Promise<Response>(() => undefined);
      }
      if (new URL(url).hostname === 'api.mymemory.translated.net') {
        seen.push('mymemory');
        return new Promise<Response>(() => undefined);
      }
      seen.push('lingva');
      return Promise.resolve(new Response(JSON.stringify({ translation: 'late' }), { status: 200 }));
    }) as unknown as typeof fetch;
    const s = { ...settings(['google', 'mymemory', 'lingva']), lingvaInstance: 'https://lingva.example' };
    const pending = fresh(
      [
        { messageId: 'c1', text: 'hello there', targetLang: 'fr' },
        { messageId: 'c2', text: 'good game', targetLang: 'fr' },
      ],
      s,
      1,
    );
    await vi.advanceTimersByTimeAsync(60_000);
    const out = await pending;
    expect(seen).toEqual(['google', 'mymemory']);
    expect(out.every((o) => !o.ok)).toBe(true);
  });
});

// Each flush made its own pool, so two groups together ran twice the cap.
describe('translateGroup, concurrency cap across groups', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('never has more provider calls in flight than the setting, however many groups', async () => {
    let live = 0;
    let peak = 0;
    globalThis.fetch = vi.fn(async (url: string) => {
      live++;
      peak = Math.max(peak, live);
      await new Promise((r) => setTimeout(r, 5));
      live--;
      if (url.includes('mymemory')) return new Response(myMemoryBody('x'), { status: 200 });
      return new Response(googleBody('x'), { status: 200 });
    }) as unknown as typeof fetch;
    const s = { ...defaultSettings(), providerOrder: ['mymemory' as const], concurrency: 2 };
    const group = (tag: string) => translateGroup([1, 2, 3, 4].map((n) => req(`${tag}${n}`, `hello ${tag} ${n}`)), s, 2);
    await Promise.all([group('a'), group('b'), group('c')]);
    expect(peak).toBeLessThanOrEqual(2);
  });
});

// Measured on the free Google endpoint: a link written without https came back
// rewritten, `x.com/someone` as `x.com/alguien`, `www.example.com/path` as
// `www.exemple.com/chemin`. The stub rewrites the same words wherever it sees them.
describe('translateGroup, links', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  const rewrite = (q: string): string =>
    q.replace('follow me on', 'sígueme en').replace('go to', 've a').replace('someone', 'alguien').replace('example', 'exemple').replace('path', 'chemin');

  it('gives every link back as typed, alone and in a batch', async () => {
    globalThis.fetch = vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.body instanceof URLSearchParams) {
        return new Response(JSON.stringify(init.body.getAll('q').map((q) => [rewrite(q), 'en'])), { status: 200 });
      }
      return new Response(googleBody(rewrite(new URL(url).searchParams.get('q') ?? '')), { status: 200 });
    }) as unknown as typeof fetch;
    const s = { ...defaultSettings(), providerOrder: ['google' as const], concurrency: 1 };
    const one = { messageId: '1', text: 'follow me on x.com/someone', targetLang: 'es' };
    const two = { messageId: '2', text: 'go to www.example.com/path now', targetLang: 'es' };

    const [alone] = await translateGroup([one], s, 1);
    expect(alone?.ok && alone.result.translatedText).toBe('sígueme en x.com/someone');

    const batch = await translateGroup([one, two], s, 1);
    expect(batch.map((o) => o.ok && o.result.translatedText)).toEqual(['sígueme en x.com/someone', 've a www.example.com/path now']);
  });
});

/** How long each kind of failure rests a provider, read from the status the popup shows. */
describe('the rest after a failure', () => {
  const originalFetch = globalThis.fetch;
  beforeEach(() => vi.useFakeTimers({ now: 50_000_000 }));
  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.useRealTimers();
  });

  async function rests(response: () => Response, times: number): Promise<number[]> {
    vi.resetModules();
    const { translateGroup: fresh, getProviderStatus } = await import('./index');
    globalThis.fetch = vi.fn(async () => response()) as unknown as typeof fetch;
    const s = { ...settings(['mymemory']), concurrency: 1 };
    const out: number[] = [];
    for (let i = 0; i < times; i++) {
      await fresh([{ messageId: 'm', text: `linea ${i}`, targetLang: 'fr' }], s, 1);
      out.push(getProviderStatus(s)[0]!.cooldownLeftSec!);
      vi.advanceTimersByTime(11_000);
    }
    return out;
  }

  it('grows from 1.5 s to 10 s on a throttle', async () => {
    expect(await rests(() => new Response('', { status: 429 }), 5)).toEqual([2, 3, 6, 10, 10]);
  });

  it('is five minutes on a spent quota', async () => {
    const cap = 'MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY.';
    const [first] = await rests(() => new Response(JSON.stringify({ responseStatus: 429, responseDetails: cap }), { status: 429 }), 1);
    expect(first).toBe(300);
  });
});

/** A group that hangs uses up most of the page's 20 s: one more engine is asked, not two. */
describe('the chain under the page deadline', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.useRealTimers();
  });

  it('asks the next engine after a hung group, and none after that one hangs too', async () => {
    vi.resetModules();
    vi.useFakeTimers();
    const { translateGroup: fresh } = await import('./index');
    const asked = new Set<string>();
    globalThis.fetch = vi.fn((url: string, init?: RequestInit) => {
      asked.add(new URL(url).host);
      return new Promise((_, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))));
    }) as unknown as typeof fetch;
    const s = { ...settings(['google', 'deepl', 'mymemory']), deeplApiKey: 'k:fx', concurrency: 4 };
    const done = fresh([{ messageId: '1', text: 'uno', targetLang: 'fr' }, { messageId: '2', text: 'dos', targetLang: 'fr' }], s, 4);
    await vi.advanceTimersByTimeAsync(40_000);
    expect((await done).map((o) => o.ok)).toEqual([false, false]);
    expect([...asked]).toEqual(['translate.googleapis.com', 'api-free.deepl.com']);
  });
});

/** One line of a group too long for MyMemory must not hide that the others failed. */
describe('a group with a line the provider cannot take', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('still rests the provider and names the real failure, whichever answers last', async () => {
    vi.resetModules();
    const { translateGroup: fresh, getProviderStatus } = await import('./index');
    globalThis.fetch = vi.fn(async (url: string) => {
      if (!decodeURIComponent(url).includes('larga')) return new Response('', { status: 500 });
      await new Promise((r) => setTimeout(r, 20));
      return new Response(JSON.stringify({ responseStatus: '403', responseDetails: 'QUERY LENGTH LIMIT EXCEEDED. MAX ALLOWED QUERY : 500 CHARS' }));
    }) as unknown as typeof fetch;
    const s = { ...settings(['mymemory']), concurrency: 3 };
    const lines = ['corta', 'otra', 'larga'].map((text, i) => ({ messageId: `${i}`, text, targetLang: 'fr' }));
    const out = await fresh(lines, s, 3);
    expect(out.map((o) => !o.ok && o.error.code)).toEqual(['http_500', 'http_500', 'http_500']);
    expect(getProviderStatus(s)[0]!.available).toBe(false);
  });
});

/** Google refuses, and the next engine has nothing to say about this line: the reader is owed the refusal, or the bar reads "Translating" over a chat left as it is. */
describe('a line only the refusing engine could have taken', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it.each([
    ['too long for MyMemory', { responseStatus: '403', responseDetails: 'QUERY LENGTH LIMIT EXCEEDED. MAX ALLOWED QUERY : 500 CHARS' }],
    ['left blank by MyMemory', { responseStatus: 200, responseData: { translatedText: '' } }],
  ])('is refused by Google, then while Google rests (%s)', async (_, body) => {
    vi.resetModules();
    const { translateGroup: fresh } = await import('./index');
    globalThis.fetch = vi.fn(async (url: string) => (url.includes('mymemory') ? new Response(JSON.stringify(body)) : new Response('', { status: 429 }))) as unknown as typeof fetch;
    const ask = async () => (await fresh([{ messageId: '1', text: 'una linea', targetLang: 'fr' }], settings(['google', 'mymemory']), 1)).map((o) => !o.ok && o.error.code);
    expect(await ask()).toEqual(['rate_limit']);
    expect(await ask()).toEqual(['rate_limit']);
  });

  it.each([['a little', 240_000], ['an hour', 3_600_000]])('does not lengthen a short rest when the clock is set back %s', async (_by, back) => {
    vi.resetModules();
    const { translateGroup: fresh, getProviderStatus: status } = await import('./index');
    globalThis.fetch = vi.fn(async () => new Response('', { status: 429 })) as unknown as typeof fetch;
    const s = settings(['google']);
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const failedAt = Date.now();
      await fresh([{ messageId: '1', text: 'uno', targetLang: 'fr' }], s, 1);
      expect(status(s)[0]!.available).toBe(false);
      vi.setSystemTime(failedAt - back);
      expect(status(s)[0]!.available).toBe(true);
      // Nor does it come back when the clock nears the hour of the failure again.
      vi.setSystemTime(failedAt - 60_000);
      expect(status(s)[0]!.available).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('is the line\'s own fault when only a fallback rests', async () => {
    vi.resetModules();
    const { translateGroup: fresh } = await import('./index');
    globalThis.fetch = vi.fn(async (url: string) => {
      const u = new URL(url);
      if (u.host.includes('mymemory')) return new Response('', { status: 429 });
      return new Response(u.pathname.endsWith('/single') ? googleBody('') : JSON.stringify([['un', 'es'], ['', 'es']]));
    }) as unknown as typeof fetch;
    const ask = async () => (await fresh(['uno', 'dos'].map((text) => ({ messageId: text, text, targetLang: 'fr' })), settings(['google', 'mymemory']), 1)).map((o) => o.ok || o.error.code);
    await ask(); // MyMemory refuses, and rests from here on
    expect(await ask()).toEqual([true, 'empty']);
  });

  it('is not a refusal when DeepL rests, first in the list but asked last for this language', async () => {
    vi.resetModules();
    const { translateGroup: fresh } = await import('./index');
    globalThis.fetch = vi.fn(async (url: string) => {
      const u = new URL(url);
      if (u.host.includes('deepl')) return new Response('', { status: 429 });
      if (u.host.includes('mymemory')) return new Response(JSON.stringify({ responseStatus: 200, responseData: { translatedText: '' } }));
      return new Response(u.pathname.endsWith('/single') ? googleBody('') : JSON.stringify([['un', 'es'], ['', 'es']]));
    }) as unknown as typeof fetch;
    const s = { ...settings(['deepl', 'google', 'mymemory']), deeplApiKey: 'k', deeplSmartRouting: true };
    const ask = async (targetLang: string) => (await fresh(['uno', 'dos'].map((text) => ({ messageId: text, text, targetLang })), s, 1)).map((o) => o.ok || o.error.code);
    await ask('de'); // DeepL leads there, refuses, and rests
    expect(await ask('vi')).toEqual([true, 'empty']);
  });

  // Read as an outage, that one line stopped the other waiting lines from being asked again.
  // The second time, engines that all rest are all asked again. When only Google rests, it was not asked: nobody knows about the line.
  it.each([
    ['left blank by MyMemory', ['google', 'mymemory'], { responseStatus: 200, responseData: { translatedText: '' } }, 'empty', 'empty'],
    ['left blank by MyMemory, asked first', ['mymemory', 'google'], { responseStatus: 200, responseData: { translatedText: '' } }, 'empty', 'empty'],
    ['too long for MyMemory', ['google', 'mymemory'], { responseStatus: '403', responseDetails: 'QUERY LENGTH LIMIT EXCEEDED. MAX ALLOWED QUERY : 500 CHARS' }, 'unsupported', 'rate_limit'],
  ] as const)('is the line\'s own fault when Google leaves it blank (%s)', async (_, order, body, code, then) => {
    vi.resetModules();
    const { translateGroup: fresh, getProviderStatus: status } = await import('./index');
    globalThis.fetch = vi.fn(async (url: string) => new Response(url.includes('mymemory') ? JSON.stringify(body) : googleBody(''))) as unknown as typeof fetch;
    const s = settings([...order]);
    const ask = async () => (await fresh([{ messageId: '1', text: 'una linea', targetLang: 'fr' }], s, 1)).map((o) => !o.ok && o.error.code);
    expect(await ask()).toEqual([code]);
    expect(status(s).find((p) => p.id === 'google')!.available).toBe(false);
    expect(await ask()).toEqual([then]);
  });

  it('is a refusal when Google throttles one line of a group and leaves the other blank', async () => {
    vi.resetModules();
    const { translateGroup: fresh } = await import('./index');
    globalThis.fetch = vi.fn(async (url: string) => {
      const u = new URL(url);
      if (u.host.includes('mymemory')) return new Response(JSON.stringify({ responseStatus: 200, responseData: { translatedText: '' } }));
      if (!u.pathname.endsWith('/single')) return new Response(JSON.stringify([['one answer for two lines', 'en']]));
      return u.searchParams.get('q') === 'uno' ? new Response('', { status: 429 }) : new Response(googleBody(''));
    }) as unknown as typeof fetch;
    const out = await fresh(['uno', 'dos'].map((text) => ({ messageId: text, text, targetLang: 'fr' })), { ...settings(['google', 'mymemory']), concurrency: 1 }, 1);
    expect(out.map((o) => !o.ok && o.error.code)).toEqual(['rate_limit', 'rate_limit']);
  });

  it('is a refusal for the lines of a group Google throttled one by one', async () => {
    vi.resetModules();
    const { translateGroup: fresh } = await import('./index');
    globalThis.fetch = vi.fn(async (url: string) => {
      const u = new URL(url);
      if (u.host.includes('mymemory')) return new Response(JSON.stringify({ responseStatus: 200, responseData: { translatedText: '' } }));
      if (!u.pathname.endsWith('/single')) return new Response(JSON.stringify([['one answer for two lines', 'en']]));
      return u.searchParams.get('q') === 'dos' ? new Response('', { status: 429 }) : new Response(googleBody('un'));
    }) as unknown as typeof fetch;
    const out = await fresh(['uno', 'dos'].map((text) => ({ messageId: text, text, targetLang: 'fr' })), settings(['google', 'mymemory']), 1);
    expect(out.map((o) => o.ok || o.error.code)).toEqual([true, 'rate_limit']);
  });
});

describe('translateGroup, a service out for the day', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
    resetProviderHealth('google');
    resetProviderHealth('mymemory');
  });

  // Seen live: with Google unreachable, each line of the group asked MyMemory once its rest was over, all answered 429.
  it('stops asking it for the other lines of the group', async () => {
    let asked = 0;
    globalThis.fetch = vi.fn(async (url: string) => {
      if (!url.includes('mymemory')) throw new TypeError('Failed to fetch');
      asked++;
      // The live service's words.
      const body = { responseStatus: 429, responseDetails: 'MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY. NEXT AVAILABLE IN 24 HOURS' };
      return new Response(JSON.stringify(body), { status: 429, headers: { 'retry-after': '86400' } });
    }) as unknown as typeof fetch;
    const lines = Array.from({ length: 12 }, (_, i) => ({ messageId: String(i), text: `bonjour ${i}`, targetLang: 'de' }));

    const out = await translateGroup(lines, settings(['google', 'mymemory']), 2);

    expect(out.every((o) => !o.ok && o.error.code === 'daily_cap')).toBe(true);
    expect(asked).toBeLessThanOrEqual(2);
  });

  it('rests it on the quota, whatever the calls already out answer', async () => {
    let asked = 0;
    globalThis.fetch = vi.fn(async (url: string) => {
      if (!url.includes('mymemory')) throw new TypeError('Failed to fetch');
      // The first is answered, the second is refused for the day, the third was already out and fails after it.
      asked++;
      if (asked === 1) return new Response(myMemoryBody('hallo'), { status: 200 });
      if (asked === 2) return new Response(JSON.stringify({ responseDetails: 'YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY' }), { status: 429 });
      await new Promise((r) => setTimeout(r, 20));
      return new Response('', { status: 500 });
    }) as unknown as typeof fetch;
    const lines = Array.from({ length: 6 }, (_, i) => ({ messageId: String(i), text: `salut ${i}`, targetLang: 'de' }));

    const out = await translateGroup(lines, settings(['google', 'mymemory']), 2);

    expect(out.filter((o) => !o.ok).map((o) => !o.ok && o.error.code)).toEqual(Array(5).fill('daily_cap'));
    const resting = getProviderStatus(settings(['mymemory']))[0]!;
    expect(resting.cooldownLeftSec).toBeGreaterThan(200);
  });
});
