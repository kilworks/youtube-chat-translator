import { GOOGLE_CLIENTS, GOOGLE_MULTI_ENDPOINT, PROVIDER_ENDPOINTS } from '~/shared/constants';
import { ConcurrencyQueue } from '../queue';
import { createMetrics } from '~/shared/metrics';
import { readsAsRomaji, romajiToKana } from '~/shared/romaji';
import type { TranslationRequest } from '~/shared/types';
import { ProviderError, type ProviderContext, type ProviderResult, type TranslationProvider } from './types';

// Undocumented Google web endpoint — no API key, used by translate.google.com.
// Soft-bans per IP after bursts: returns HTTP 200 with EMPTY/`und` data instead
// of 429. We must treat that empty payload as a rate-limit so the dispatcher
// backs off, otherwise it would silently produce garbage forever.

const metrics = createMetrics('sw');

let clientIdx = 0;
function nextClient(): string {
  const c = GOOGLE_CLIENTS[clientIdx % GOOGLE_CLIENTS.length] ?? 'gtx';
  clientIdx += 1;
  return c;
}

// Google's web endpoint wants regional tags for Chinese; base codes elsewhere.
const GOOGLE_CODES: Record<string, string> = { zh: 'zh-CN', 'zh-tw': 'zh-TW', 'pt-br': 'pt' };
function googleLangCode(code: string): string {
  return GOOGLE_CODES[code.toLowerCase()] ?? code.toLowerCase();
}

/**
 * Google's bare `pt` writes Brazilian ("ônibus", "banheiro", "gol"), and our `pt` is Portugal.
 * Measured on both endpoints and both clients: `pt-PT` answers "autocarro", "casa de banho",
 * "golo", and only in that case: `pt-pt` answers Brazilian. As a source, `pt` reads both.
 */
function googleTargetCode(code: string): string {
  return code.toLowerCase() === 'pt' ? 'pt-PT' : googleLangCode(code);
}

/** A 200 with no translation in it: a soft block when nothing else answers, else a fact about that line. */
export class BlankAnswer extends ProviderError {}

async function tryWithClient(req: TranslationRequest, client: string, signal?: AbortSignal): Promise<ProviderResult> {
  const url = new URL(PROVIDER_ENDPOINTS.google);
  url.searchParams.set('client', client);
  url.searchParams.set('sl', req.sourceLangHint ? googleLangCode(req.sourceLangHint) : 'auto');
  url.searchParams.set('tl', googleTargetCode(req.targetLang));
  url.searchParams.set('dt', 't');
  url.searchParams.set('q', req.text);

  let res: Response;
  try {
    res = await fetch(url.toString(), { method: 'GET', signal, credentials: 'omit' });
  } catch (err: unknown) {
    throw new ProviderError('google', 'network', err instanceof Error ? err.message : 'fetch failed');
  }

  if (res.status === 429) throw new ProviderError('google', 'rate_limit', 'Google rate-limited');
  if (!res.ok) throw new ProviderError('google', `http_${res.status}`, `Google HTTP ${res.status}`);

  let data: unknown;
  try {
    data = await res.json();
  } catch {
    throw new ProviderError('google', 'rate_limit', 'Google: non-JSON (soft block)');
  }

  if (!Array.isArray(data)) {
    throw new ProviderError('google', 'rate_limit', 'Google: unexpected payload (soft block)');
  }

  const segments = data[0];
  if (!Array.isArray(segments) || segments.length === 0) {
    throw new BlankAnswer('google', 'rate_limit', 'Google: empty segments (soft block)');
  }

  const translated = segments
    .map((seg) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
    .join('');

  if (!translated.trim()) {
    throw new BlankAnswer('google', 'rate_limit', 'Google: blank translation (soft block)');
  }

  const detected = typeof data[2] === 'string' ? data[2] : 'auto';
  return { translatedText: translated, detectedLang: detected };
}

/**
 * Worth asking the other client at once: a throttle, a server error or a dropped connection, gone on the next
 * request. Not a connection cut by our own deadline: the line has no time left.
 */
function otherClientMayAnswer(err: unknown, signal?: AbortSignal): boolean {
  if (!(err instanceof ProviderError)) return false;
  return err.code === 'rate_limit' || err.code.startsWith('http_5') || (err.code === 'network' && !signal?.aborted);
}

/**
 * Japanese typed in Latin letters goes out in kana. As typed, Google hands it back
 * ("kore wa kateru") or takes it for another language ("ohayou" came back as "oh you").
 */
function inKana(req: TranslationRequest): TranslationRequest {
  if ((req.sourceLangHint && req.sourceLangHint !== 'ja') || !readsAsRomaji(req.text)) return req;
  return { ...req, text: romajiToKana(req.text) ?? req.text, sourceLangHint: 'ja' };
}

const lettersOf = (text: string): string => text.replace(/\P{L}+/gu, '');

/** Kana handed back untranslated are not what the chatter typed: the line comes back as it was, like any other Google leaves. */
function asTyped(req: TranslationRequest, res: ProviderResult): ProviderResult {
  const sent = inKana(req).text;
  return sent !== req.text && lettersOf(res.translatedText) === lettersOf(sent) ? { ...res, translatedText: req.text } : res;
}

// Smart client rotation: on rate-limit, immediately retry with the alternate
// client instead of failing the whole request. Doubles effective free capacity.
async function call(req: TranslationRequest, ctx: ProviderContext): Promise<ProviderResult> {
  const primary = nextClient();
  try {
    return await tryWithClient(req, primary, ctx.signal);
  } catch (err: unknown) {
    if (otherClientMayAnswer(err, ctx.signal)) {
      // Try the other client before giving up.
      const fallback = GOOGLE_CLIENTS.find((c) => c !== primary) ?? primary;
      if (fallback !== primary) {
        return tryWithClient(req, fallback, ctx.signal).catch((second: unknown) => {
          // A refusal stays one, whatever blank the other client then gave.
          throw second instanceof BlankAnswer ? err : second;
        });
      }
    }
    throw err;
  }
}

/**
 * Batch: one request, one entry per line, and Google translates and detects
 * each entry on its own.
 *
 * This used to join the lines with \n into one text, and Google detects ONE
 * source for a text. Measured on the free endpoint with the chat corpora, one
 * batch per reader language for all 42 targets, six English lines and two
 * foreign ones each: 5 of 84 foreign lines came back right, 41 untouched (the
 * content script drops those) and 38 garbled and shown as a translation, such
 * as Hebrew "same thing again" rendered in Dutch as "I think it is fine".
 * Splitting the batch by language fixed that at 215 requests for the 42
 * batches. `translate_a/t` takes the lines as repeated `q` fields and answers
 * `[translation, detected]` per line (a bare translation when `sl` is given),
 * so the lines stay apart inside one request: replayed on the same batches,
 * 84 of 84 foreign lines and 252 of 252 English
 * lines matched their translation alone, Google's per-line detection was right
 * on 182 of 184, in 42 requests, one per batch, as before the split.
 *
 * A looked-up source is sent as `sl` only when every line shares it.
 */
async function batchCall(reqs: TranslationRequest[], ctx: ProviderContext): Promise<ProviderResult[]> {
  if (reqs.length <= 1) {
    const r = await call(reqs[0]!, ctx);
    return [r];
  }
  return multiCall(reqs, ctx);
}

/** Thrown when the reply does not line up with the request, never seen by the chain. */
class ShapeError extends Error {}

async function multiWithClient(reqs: TranslationRequest[], client: string, signal?: AbortSignal): Promise<ProviderResult[]> {
  const first = reqs[0]!;
  // A source is announced only when every line has the same looked-up one.
  const hints = new Set(reqs.map((r) => r.sourceLangHint));
  const sl = hints.size === 1 ? first.sourceLangHint : undefined;
  const url = new URL(GOOGLE_MULTI_ENDPOINT);
  url.searchParams.set('client', client);
  url.searchParams.set('sl', sl ? googleLangCode(sl) : 'auto');
  url.searchParams.set('tl', googleTargetCode(first.targetLang));
  // POST: forty lines of non-Latin chat percent-encode past what a URL carries.
  const body = new URLSearchParams();
  for (const r of reqs) body.append('q', r.text);

  let res: Response;
  try {
    res = await fetch(url.toString(), { method: 'POST', body, signal, credentials: 'omit' });
  } catch (err: unknown) {
    throw new ProviderError('google', 'network', err instanceof Error ? err.message : 'fetch failed');
  }
  if (res.status === 429) throw new ProviderError('google', 'rate_limit', 'Google rate-limited');
  if (!res.ok) throw new ProviderError('google', `http_${res.status}`, `Google HTTP ${res.status}`);

  let data: unknown;
  try {
    data = await res.json();
  } catch {
    throw new ProviderError('google', 'rate_limit', 'Google: non-JSON (soft block)');
  }
  if (!Array.isArray(data) || data.length === 0) {
    throw new ProviderError('google', 'rate_limit', 'Google: unexpected payload (soft block)');
  }
  if (data.length !== reqs.length) throw new ShapeError(`${data.length} answers for ${reqs.length} lines`);
  const out = data.map((entry: unknown, i): ProviderResult => {
    const pair = Array.isArray(entry) ? entry : [entry];
    if (typeof pair[0] !== 'string') throw new ShapeError(`entry ${i} is not a translation`);
    // A looked-up language beats Google's guess for the badge: Persian is
    // looked up from its letters, and Google may still call it Arabic.
    const detected = reqs[i]!.sourceLangHint ?? (typeof pair[1] === 'string' ? pair[1] : 'auto');
    return { translatedText: pair[0], detectedLang: detected };
  });
  if (out.every((r) => !r.translatedText.trim())) {
    throw new BlankAnswer('google', 'rate_limit', 'Google: blank translations (soft block)');
  }
  return out;
}

/** One request for a group of lines, with the client rotation `call` uses. */
async function multiCall(reqs: TranslationRequest[], ctx: ProviderContext): Promise<ProviderResult[]> {
  if (reqs.length === 1) return [await call(reqs[0]!, ctx)];
  let out: ProviderResult[];
  let groupAnswered = true;
  try {
    const primary = nextClient();
    try {
      out = await multiWithClient(reqs, primary, ctx.signal);
    } catch (err: unknown) {
      const fallback = GOOGLE_CLIENTS.find((c) => c !== primary) ?? primary;
      if (!otherClientMayAnswer(err, ctx.signal) || fallback === primary) throw err;
      out = await multiWithClient(reqs, fallback, ctx.signal).catch(async (second: unknown) => {
        if (!(second instanceof BlankAnswer)) throw second;
        // A refusal stays one, whatever blank the other client then gave.
        if (!(err instanceof BlankAnswer)) throw err;
        // The group endpoint can go blank for one pair of languages while the other endpoint still
        // answers. One line asks: when it gets nothing either, this throws and Google rests.
        const alone = await call(reqs[0]!, ctx);
        groupAnswered = false;
        return [alone, ...reqs.slice(1).map((): ProviderResult => ({ translatedText: '', detectedLang: 'auto' }))];
      });
    }
  } catch (err: unknown) {
    if (!(err instanceof ShapeError)) throw err;
    // How often this path is taken at all decides whether it deserves to exist.
    if (__KT_METRICS__) {
      metrics.count('google.batch.fallback');
      metrics.timing('google.batch.fallback.items', reqs.length);
    }
    return perLine(reqs, reqs.map((_, i) => i), ctx, [], false);
  }
  // A blank line among answered ones is asked again alone rather than shown blank.
  const blank = out.flatMap((r, i) => (r.translatedText.trim() ? [] : [i]));
  return blank.length > 0 ? perLine(reqs, blank, ctx, out, groupAnswered) : out;
}

/**
 * Per-line calls, capped on the user's own concurrency.
 *
 * The cap matters: this was once `for (const r of reqs) await call(r)`, forty
 * round trips end to end, measured at 40 requests at a peak concurrency of 1.
 * Indexed writes, not pushes, or completion order would hand each translation
 * to the wrong chat line.
 *
 * A refused line stays blank, which the chain hands to the next provider: one
 * refusal used to reject the answered lines with it. Nothing answered is a failure.
 * Throttling is reported only when no group reply came back (`groupAnswered` false):
 * beside one that did, one refused line says nothing about Google.
 * A blank answer is no refusal either: all of them blank is the failure above.
 */
async function perLine(
  reqs: TranslationRequest[],
  which: number[],
  ctx: ProviderContext,
  base: ProviderResult[],
  groupAnswered: boolean,
): Promise<ProviderResult[]> {
  const results = [...base];
  let refused: Error | undefined;
  const pool = new ConcurrencyQueue(Math.max(1, ctx.concurrency || 1));
  await Promise.all(
    which.map((i) =>
      pool.add(async () => {
        results[i] = await call(reqs[i]!, ctx).catch((err: unknown) => {
          // A blank after a throttle leaves the throttle as the reason.
          if (!(err instanceof BlankAnswer && refused instanceof ProviderError && refused.code === 'rate_limit')) refused = err instanceof Error ? err : new ProviderError('google', 'unknown', String(err));
          const throttled = !groupAnswered && err instanceof ProviderError && err.code === 'rate_limit' && !(err instanceof BlankAnswer) ? err : undefined;
          return { translatedText: '', detectedLang: 'auto', throttled };
        });
      }),
    ),
  );
  if (refused && results.every((r) => !r.translatedText.trim())) throw refused;
  return results;
}

export const googleProvider: TranslationProvider = {
  id: 'google',
  requiresKey: false,
  supportsBatch: true,
  isConfigured: () => true,
  translate: async (req, ctx) => asTyped(req, await call(inKana(req), ctx)),
  translateBatch: async (reqs, ctx) => (await batchCall(reqs.map(inKana), ctx)).map((res, i) => asTyped(reqs[i]!, res)),
};
