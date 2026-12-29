import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { googleProvider } from './google';
import { ProviderError } from './types';

describe('googleProvider', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('parses the gtx response and returns translated text + detected lang', async () => {
    globalThis.fetch = vi.fn(async () =>
      new Response(JSON.stringify([[['Hello', 'こんにちは', null, null, 1]], null, 'ja']), {
        status: 200,
      }),
    ) as unknown as typeof fetch;

    const res = await googleProvider.translate(
      { messageId: '1', text: 'こんにちは', targetLang: 'en' },
      { deeplApiKey: '', deeplPlan: 'free', lingvaInstance: '', myMemoryEmail: '', concurrency: 4 },
    );

    expect(res.translatedText).toBe('Hello');
    expect(res.detectedLang).toBe('ja');
  });

  it('throws ProviderError on rate-limit', async () => {
    globalThis.fetch = vi.fn(async () => new Response('', { status: 429 })) as unknown as typeof fetch;
    await expect(
      googleProvider.translate(
        { messageId: '1', text: 'x', targetLang: 'en' },
        { deeplApiKey: '', deeplPlan: 'free', lingvaInstance: '', myMemoryEmail: '', concurrency: 4 },
      ),
    ).rejects.toBeInstanceOf(ProviderError);
  });
});

const ctx = { deeplApiKey: '', deeplPlan: 'free' as const, lingvaInstance: '', myMemoryEmail: '', concurrency: 4 };

interface Seen {
  method: string;
  path: string;
  sl: string | null;
  q: string[];
}

/**
 * Answers both endpoints like Google does: `single` with its nested segments,
 * `t` with `[translation, detected]` per line, or a bare translation per line
 * when `sl` is given. `answer` decides the multi reply, line by line.
 */
function fakeGoogle(seen: Seen[], answer?: (q: string[], sl: string | null) => unknown) {
  globalThis.fetch = vi.fn(async (url: unknown, init?: RequestInit) => {
    const u = new URL(String(url));
    const sl = u.searchParams.get('sl');
    if (u.pathname.endsWith('/single')) {
      const q = u.searchParams.get('q') ?? '';
      seen.push({ method: 'GET', path: 'single', sl, q: [q] });
      return new Response(JSON.stringify([[[`T:${q}`, q, null, null, 1]], null, 'xx']), { status: 200 });
    }
    const q = (init?.body as URLSearchParams).getAll('q');
    seen.push({ method: init?.method ?? 'GET', path: 't', sl, q });
    const body = answer ? answer(q, sl) : q.map((l) => (sl === 'auto' ? [`T:${l}`, `d:${l.slice(0, 2)}`] : `T:${l}`));
    return new Response(JSON.stringify(body), { status: 200 });
  }) as unknown as typeof fetch;
}

const req = (id: string, text: string, sourceLangHint?: string) => ({ messageId: id, text, targetLang: 'fr', sourceLangHint });

/**
 * A batch used to be one text joined with newlines, and Google detects ONE
 * source for a text: measured on the free endpoint, 41 of 84 foreign lines in
 * mixed batches came back untouched and 38 garbled. translate_a/t takes each
 * line as its own `q` and detects each one; replayed on the same batches, 84 of
 * 84 matched their translation alone, in one request per batch.
 */
describe('googleProvider batch', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('sends the lines as separate fields of one POST and reads each answer back', async () => {
    const seen: Seen[] = [];
    fakeGoogle(seen);
    const out = await googleProvider.translateBatch!([req('1', 'so close'), req('2', 'moje lacze'), req('3', 'que golazo')], ctx);
    expect(seen).toEqual([{ method: 'POST', path: 't', sl: 'auto', q: ['so close', 'moje lacze', 'que golazo'] }]);
    expect(out.map((r) => r.translatedText)).toEqual(['T:so close', 'T:moje lacze', 'T:que golazo']);
    expect(out.map((r) => r.detectedLang)).toEqual(['d:so', 'd:mo', 'd:qu']);
  });

  it('announces a source only when every line has the same looked-up one', async () => {
    const seen: Seen[] = [];
    fakeGoogle(seen);
    await googleProvider.translateBatch!([req('1', 'konbanwa', 'ja'), req('2', 'masa alkhayr', 'ar')], ctx);
    const out = await googleProvider.translateBatch!([req('1', 'buenas', 'es'), req('2', 'hasta luego', 'es')], ctx);
    expect(seen.map((s) => s.sl)).toEqual(['auto', 'es']);
    // With `sl` Google answers bare strings, and the hint is the language.
    expect(out.map((r) => [r.translatedText, r.detectedLang])).toEqual([['T:buenas', 'es'], ['T:hasta luego', 'es']]);
  });

  it('prefers a looked-up language over Google\'s detection for the badge', async () => {
    const seen: Seen[] = [];
    fakeGoogle(seen, (q) => q.map((l) => [`T:${l}`, 'ar']));
    const out = await googleProvider.translateBatch!([req('1', 'سلام چطوری', 'fa'), req('2', 'hello')], ctx);
    expect(out.map((r) => r.detectedLang)).toEqual(['fa', 'ar']);
  });

  it('asks a line again alone when its answer comes back blank', async () => {
    const seen: Seen[] = [];
    fakeGoogle(seen, (q) => q.map((l, i) => [i === 1 ? '' : `T:${l}`, 'en']));
    const out = await googleProvider.translateBatch!([req('1', 'one'), req('2', 'two'), req('3', 'three')], ctx);
    expect(seen.map((s) => s.path)).toEqual(['t', 'single']);
    expect(out.map((r) => r.translatedText)).toEqual(['T:one', 'T:two', 'T:three']);
  });

  // Seen for two minutes on Japanese to French: every group came back blank from both clients, while each
  // line asked alone was translated. Google was rested for every language.
  it('asks the lines alone when a whole group comes back blank', async () => {
    const seen: Seen[] = [];
    fakeGoogle(seen, (q) => q.map(() => ['', 'ja']));
    const out = await googleProvider.translateBatch!([req('1', 'PS5 ほしい'), req('2', 'おはよう'), req('3', '감사')], ctx);
    expect(seen.map((s) => s.path)).toEqual(['t', 't', 'single', 'single', 'single']);
    expect(out.map((r) => r.translatedText)).toEqual(['T:PS5 ほしい', 'T:おはよう', 'T:감사']);
  });

  it('asks one line only when Google answers nothing at all', async () => {
    const asked: string[] = [];
    globalThis.fetch = vi.fn(async (url: string) => {
      const single = new URL(url).pathname.endsWith('/single');
      asked.push(single ? 'single' : 't');
      return new Response(JSON.stringify(single ? [[['', 'x']], null, 'ja'] : [[''], [''], ['']]), { status: 200 });
    }) as unknown as typeof fetch;
    await expect(googleProvider.translateBatch!([req('1', 'a'), req('2', 'b'), req('3', 'c')], ctx)).rejects.toMatchObject({ code: 'rate_limit' });
    // Both clients for the group, both for the one line.
    expect(asked).toEqual(['t', 't', 'single', 'single']);
  });

  it('treats an empty reply as a soft block, like the single endpoint', async () => {
    const seen: Seen[] = [];
    fakeGoogle(seen, () => []);
    await expect(googleProvider.translateBatch!([req('1', 'a'), req('2', 'b')], ctx)).rejects.toMatchObject({ code: 'rate_limit' });
  });
});

/**
 * When the reply does not line up with the lines sent, nothing is handed out
 * by position: each line is asked alone. That fallback was once serial, forty
 * round trips end to end, measured at a peak concurrency of 1.
 */
describe('googleProvider per-message fallback', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  function countingFetch() {
    let inFlight = 0;
    const seen = { requests: 0, peak: 0 };
    globalThis.fetch = vi.fn(async (url: unknown) => {
      seen.requests += 1;
      inFlight += 1;
      seen.peak = Math.max(seen.peak, inFlight);
      await new Promise((r) => setTimeout(r, 5));
      inFlight -= 1;
      const u = new URL(String(url));
      if (u.pathname.endsWith('/t')) return new Response(JSON.stringify([['une seule ligne', 'es']]), { status: 200 });
      return new Response(JSON.stringify([[['ok', 'x', null, null, 1]], null, 'es']), { status: 200 });
    }) as unknown as typeof fetch;
    return seen;
  }

  it('does not translate the messages one after another', async () => {
    const N = 40;
    const seen = countingFetch();
    const reqs = Array.from({ length: N }, (_, i) => ({ messageId: String(i), text: `mensaje ${i}`, targetLang: 'en' }));
    const out = await googleProvider.translateBatch!(reqs, ctx);
    expect(out).toHaveLength(N);
    expect(seen.requests, 'the per-message fallback never ran').toBeGreaterThan(N);
    expect(seen.peak, 'the fallback is still serial').toBeGreaterThan(1);
    expect(seen.peak, 'the fallback is unbounded').toBeLessThanOrEqual(4);
  });

  it('still answers in the order it was asked', async () => {
    countingFetch();
    const reqs = Array.from({ length: 6 }, (_, i) => ({ messageId: String(i), text: `mensaje ${i}`, targetLang: 'en' }));
    const out = await googleProvider.translateBatch!(reqs, ctx);
    expect(out).toHaveLength(6);
    for (const r of out) expect(r.translatedText).toBe('ok');
  });
});

/** Measured on the live service: as typed, romaji comes back untouched even with `sl=ja`; in kana it is translated. */
describe('googleProvider and Japanese in Latin letters', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('sends a line alone in kana, as Japanese, in one request', async () => {
    const seen: Seen[] = [];
    fakeGoogle(seen);
    await googleProvider.translate(req('1', 'kore wa kateru'), ctx);
    expect(seen).toEqual([{ method: 'GET', path: 'single', sl: 'ja', q: ['これはかてる'] }]);
  });

  it('sends it in kana inside a batch and leaves the other lines as typed', async () => {
    const seen: Seen[] = [];
    fakeGoogle(seen);
    const out = await googleProvider.translateBatch!([req('1', 'nani kore yabai'), req('2', 'so kawaii')], ctx);
    expect(seen.map((s) => [s.sl, s.q])).toEqual([['auto', ['なにこれやばい', 'so kawaii']]]);
    expect(out[0]!.detectedLang).toBe('ja');
  });

  it('gives the line back as typed when the kana come back untranslated', async () => {
    globalThis.fetch = vi.fn(async (url: unknown) =>
      String(url).includes('translate_a/t')
        ? Response.json([['なにこれ やばい。', 'ja'], ['hola', 'en']])
        : Response.json([[['これは かてる']], null, 'ja']),
    ) as unknown as typeof fetch;
    const alone = await googleProvider.translate(req('1', 'kore wa kateru'), ctx);
    expect(alone).toMatchObject({ translatedText: 'kore wa kateru', detectedLang: 'ja' });
    const out = await googleProvider.translateBatch!([req('1', 'nani kore yabai'), req('2', 'hello')], ctx);
    expect(out.map((r) => r.translatedText)).toEqual(['nani kore yabai', 'hola']);
  });

  it('keeps a line as typed when a word is not Japanese, or when another source is asked for', async () => {
    const seen: Seen[] = [];
    fakeGoogle(seen);
    await googleProvider.translate(req('1', 'arigatou for the stream'), ctx);
    await googleProvider.translate(req('2', 'kore wa kateru', 'pt'), ctx);
    await googleProvider.translate(req('3', 'arigatou amigo'), ctx);
    expect(seen.map((s) => [s.sl, s.q[0]])).toEqual([['auto', 'arigatou for the stream'], ['pt', 'kore wa kateru'], ['auto', 'arigatou amigo']]);
  });
});

describe('googleProvider language codes', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  // Le cantonais est le premier code que GOOGLE_CODES ne touche pas et qui
  // n'est pas non plus un code a deux lettres : il passe tel quel, et c'est la
  // seule chose a verifier. Mesure directe sur l'endpoint gratuit, sl=yue et
  // tl=yue repondent tous les deux, et tl=yue rend 唔, un mot que zh-TW ne
  // produit jamais. Sans ce test, une entree ajoutee par erreur dans
  // GOOGLE_CODES casserait la langue sans que rien ne le dise.
  it('passe yue tel quel, sans le confondre avec une variante du chinois', async () => {
    const seen: Seen[] = [];
    fakeGoogle(seen);
    await googleProvider.translate(
      { messageId: '1', text: '佢哋去咗邊度呀', targetLang: 'en', sourceLangHint: 'yue' },
      {} as never,
    );
    expect(seen.map((x) => x.sl)).toEqual(['yue']);
  });
});

/** Seen live: one HTTP 500 among 57 answers, MyMemory over its daily quota, and four lines in a row failed. */
describe('googleProvider on a server error', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  /** The first request gets `status`, the next ones an answer. Returns the clients asked. */
  function failsOnce(status: number): (string | null)[] {
    const clients: (string | null)[] = [];
    globalThis.fetch = vi.fn(async (url: unknown) => {
      const u = new URL(String(url));
      clients.push(u.searchParams.get('client'));
      if (clients.length === 1) return new Response('', { status });
      return new Response(JSON.stringify(u.pathname.endsWith('/t') ? [['un', 'de'], ['deux', 'de']] : [[['un']], null, 'de']), { status: 200 });
    }) as unknown as typeof fetch;
    return clients;
  }

  it('asks the other client for the line', async () => {
    const clients = failsOnce(500);
    expect((await googleProvider.translate(req('1', 'eins'), ctx)).translatedText).toBe('un');
    expect(new Set(clients).size).toBe(2);
  });

  it('asks the other client for the group', async () => {
    const clients = failsOnce(503);
    const out = await googleProvider.translateBatch!([req('1', 'eins'), req('2', 'zwei')], ctx);
    expect(out.map((r) => r.translatedText)).toEqual(['un', 'deux']);
    expect(new Set(clients).size).toBe(2);
  });

  it('does not repeat a request Google calls wrong', async () => {
    const clients = failsOnce(400);
    await expect(googleProvider.translate(req('1', 'eins'), ctx)).rejects.toMatchObject({ code: 'http_400' });
    expect(clients).toHaveLength(1);
  });
});

describe('the two Portugueses', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  async function asked(targetLang: string, sourceLangHint?: string): Promise<(string | null)[]> {
    const seen: (string | null)[] = [];
    globalThis.fetch = vi.fn(async (url: unknown) => {
      const u = new URL(String(url));
      seen.push(u.searchParams.get('sl'), u.searchParams.get('tl'));
      return new Response(JSON.stringify(u.pathname.endsWith('/single') ? [[['a', 'x']], null, 'en'] : [['a', 'en'], ['b', 'en']]), { status: 200 });
    }) as unknown as typeof fetch;
    const req = (messageId: string) => ({ messageId, text: `line ${messageId}`, targetLang, sourceLangHint });
    await googleProvider.translate(req('1'), ctx);
    await googleProvider.translateBatch!([req('1'), req('2')], ctx);
    return seen;
  }

  // The bare `pt` answers in Brazilian, and so does `pt-pt`: the case matters.
  it('asks for European Portuguese by its own tag, alone and in a group', async () => {
    expect(await asked('pt')).toEqual(['auto', 'pt-PT', 'auto', 'pt-PT']);
  });

  it('keeps Brazilian as it was, and one tag for both as a source', async () => {
    expect(await asked('pt-br')).toEqual(['auto', 'pt', 'auto', 'pt']);
    expect(await asked('en', 'pt')).toEqual(['pt', 'en', 'pt', 'en']);
  });
});

/** A connection dropped under a request fails it at once; the next one opens a new connection. */
describe('googleProvider on a dropped connection', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  function dropsOnce(): (string | null)[] {
    const clients: (string | null)[] = [];
    globalThis.fetch = vi.fn(async (url: unknown) => {
      const u = new URL(String(url));
      clients.push(u.searchParams.get('client'));
      if (clients.length === 1) throw new TypeError('NetworkError when attempting to fetch resource.');
      return new Response(JSON.stringify(u.pathname.endsWith('/t') ? [['un', 'de'], ['deux', 'de']] : [[['un']], null, 'de']), { status: 200 });
    }) as unknown as typeof fetch;
    return clients;
  }

  it('asks again for the line', async () => {
    const clients = dropsOnce();
    expect((await googleProvider.translate(req('1', 'eins'), ctx)).translatedText).toBe('un');
    expect(clients).toHaveLength(2);
  });

  it('asks again for the group', async () => {
    const clients = dropsOnce();
    const out = await googleProvider.translateBatch!([req('1', 'eins'), req('2', 'zwei')], ctx);
    expect(out.map((r) => r.translatedText)).toEqual(['un', 'deux']);
    expect(clients).toHaveLength(2);
  });

  it('does not ask again once the deadline has passed', async () => {
    const clients = dropsOnce();
    const gone = new AbortController();
    gone.abort();
    await expect(googleProvider.translate(req('1', 'eins'), { ...ctx, signal: gone.signal })).rejects.toMatchObject({ code: 'network' });
    expect(clients).toHaveLength(1);
  });
});

/** A 200 that is no translation is Google pushing back: the chain must read it as a throttle, not crash on it. */
describe('googleProvider on an answer that is no translation', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });
  const answers = (body: string): void => {
    globalThis.fetch = vi.fn(async () => new Response(body, { status: 200 })) as unknown as typeof fetch;
  };

  it.each(['<html>unusual traffic</html>', '{"error":1}', 'null', '[null,null,"es"]', '[[],null,"es"]', '[[[null]],null,"es"]', '[[["  "]],null,"es"]'])(
    'reads %s as a throttle',
    async (body) => {
      answers(body);
      await expect(googleProvider.translate(req('1', 'hola'), ctx)).rejects.toMatchObject({ code: 'rate_limit' });
    },
  );

  it('names no language when Google names none', async () => {
    answers('[[["salut"]]]');
    await expect(googleProvider.translate(req('1', 'hola'), ctx)).resolves.toEqual({ translatedText: 'salut', detectedLang: 'auto' });
  });

  it('fails a group whose every line is refused when asked alone', async () => {
    globalThis.fetch = vi.fn(async (url: unknown) =>
      new URL(String(url)).pathname.endsWith('/t') ? new Response('[["a","es"]]') : new Response('', { status: 403 }),
    ) as unknown as typeof fetch;
    await expect(googleProvider.translateBatch!([req('1', 'uno'), req('2', 'dos')], ctx)).rejects.toMatchObject({ code: 'http_403' });
  });
});
