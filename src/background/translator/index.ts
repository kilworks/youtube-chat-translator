import type { ProviderStatus, TranslationOutcome, TranslationRequest } from '~/shared/types';
import type { CloudProviderId, Settings } from '~/shared/settings';
import { rootLogger } from '~/shared/logger';
import { createMetrics } from '~/shared/metrics';
import { decodeHtmlEntities } from '~/shared/decode';
import { isDeeplPremium, routeForBudget } from '~/shared/langTiers';
import { normalizeLang } from '~/shared/languages';
import { isTransliteration } from '~/shared/transliterationGuard';
import { maskLinks, unmaskLinks, wordsAlone } from '~/shared/links';
import { CLOUD_ANSWER_DEADLINE_MS, PROVIDER_BATCH_DEADLINE_MS, PROVIDER_ITEM_DEADLINE_MS } from '~/shared/constants';
import { ConcurrencyQueue } from '../queue';
import { BlankAnswer, googleProvider } from './google';
import { deeplProvider } from './deepl';
import { myMemoryProvider } from './mymemory';
import { lingvaProvider } from './lingva';
import { ProviderError, type ProviderContext, type TranslationProvider } from './types';

const log = rootLogger.child('translator');
const metrics = createMetrics('sw');

// On-device ('local') runs in the content script (localEngine.ts) — the SW chain
// is cloud-only.
const PROVIDERS: Record<CloudProviderId, TranslationProvider> = {
  google: googleProvider,
  deepl: deeplProvider,
  mymemory: myMemoryProvider,
  lingva: lingvaProvider,
};

interface ProviderHealth {
  lastError?: string;
  lastCode?: string;
  lastErrorMs?: number;
  lastUsedMs?: number;
  consecutiveFailures: number;
  cooldownUntilMs: number;
}

const health: Record<CloudProviderId, ProviderHealth> = {
  google: { consecutiveFailures: 0, cooldownUntilMs: 0 },
  deepl: { consecutiveFailures: 0, cooldownUntilMs: 0 },
  mymemory: { consecutiveFailures: 0, cooldownUntilMs: 0 },
  lingva: { consecutiveFailures: 0, cooldownUntilMs: 0 },
};

/**
 * Forget what a provider did under a key or an address that has just been replaced.
 * A new object, not a cleared one: a request still out with the old key marks the old one.
 */
export function resetProviderHealth(id: CloudProviderId): void {
  health[id] = { consecutiveFailures: 0, cooldownUntilMs: 0 };
  // Nor does the engine that stood in for it keep the lead.
  stickyProvider = undefined;
}

function buildContext(settings: Settings, signal?: AbortSignal): ProviderContext {
  return {
    deeplApiKey: settings.deeplApiKey,
    deeplPlan: settings.deeplPlan,
    lingvaInstance: settings.lingvaInstance,
    myMemoryEmail: settings.myMemoryEmail,
    signal,
    concurrency: settings.concurrency,
  };
}

/**
 * One provider attempt under its own deadline. The signal aborts the fetch, and
 * the race covers a provider that would not honour it: either way the attempt
 * fails as `network`, the rung of the backoff ladder a silent provider belongs on.
 */
function withDeadline<T>(id: CloudProviderId, ms: number, ctx: ProviderContext, run: (ctx: ProviderContext) => Promise<T>): Promise<T> {
  const ac = new AbortController();
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      ac.abort();
      reject(new ProviderError(id, 'network', `${id}: no answer in ${ms} ms`));
    }, ms);
    run({ ...ctx, signal: ac.signal })
      .then(resolve, reject)
      .finally(() => clearTimeout(timer));
  });
}

/** How long an engine still rests. Before the failure itself means the clock was set back: the rest is over. */
function restLeftMs(h: ProviderHealth): number {
  const now = Date.now();
  return now < (h.lastErrorMs ?? 0) ? 0 : Math.max(0, h.cooldownUntilMs - now);
}

function markFailure(id: CloudProviderId, h: ProviderHealth, code: string, message: string): void {
  // 'unsupported' = the provider can't translate to this target — not a health
  // problem. Skip it for this request without cooling the provider down.
  if (code === 'unsupported') return;
  h.lastError = message;
  h.lastCode = code;
  h.lastErrorMs = Date.now();
  h.consecutiveFailures += 1;
  const cf = h.consecutiveFailures;
  let backoffMs: number;
  if (code === 'rate_limit') {
    // Transient throttle — recover fast (seconds), never black out for minutes.
    backoffMs = Math.min(10_000, 1500 * 2 ** (cf - 1));
  } else if (code === 'quota' || code === 'daily_cap' || code === 'auth' || code === 'no_key') {
    // Configuration / monthly-quota problems won't fix themselves soon.
    backoffMs = 5 * 60_000;
  } else {
    // Network / unknown — moderate exponential, capped at 1 min.
    backoffMs = Math.min(60_000, 2000 * 2 ** (cf - 1));
  }
  h.cooldownUntilMs = Date.now() + backoffMs;
  // Which provider cools down, on what code, and for how long. Those are the
  // three numbers the backoff ladder above was guessed from, and none of them
  // has ever been read back.
  if (__KT_METRICS__) metrics.count(`cooldown.trip.${id}.${code}`);
  if (__KT_METRICS__) metrics.timing(`cooldown.ms.${id}`, backoffMs);
}

/** `lead`: nobody answered before it in this group. Finishing one line another could not does not earn the next ones. */
function markSuccess(id: CloudProviderId, lead: boolean): void {
  const h = health[id];
  h.consecutiveFailures = 0;
  h.cooldownUntilMs = 0;
  h.lastError = undefined;
  h.lastUsedMs = Date.now();
  if (lead && stickyProvider !== id) {
    stickyProvider = id;
    stickySinceMs = Date.now();
  }
}

function ok(req: TranslationRequest, id: CloudProviderId, translatedText: string, detectedLang: string): TranslationOutcome {
  return {
    ok: true,
    result: {
      messageId: req.messageId,
      translatedText: decodeHtmlEntities(translatedText),
      // Providers answer in their own codes: Google says 'zh-CN' and 'iw', DeepL
      // 'NB'. The badge, the stats and the same-language check all look codes up
      // in the product's own table, where those three are not keys.
      detectedLang: normalizeLang(detectedLang),
      provider: id,
      cached: false,
    },
  };
}

// Provider sticky: prefer the last provider that succeeded to avoid unnecessary
// switching (and toast spam). Only overridden when that provider enters cooldown.
//
// It expires. Unbounded, one fallback was forever: Google was never asked again,
// for any target, until MyMemory itself failed. The clock starts when the sticky
// provider changes, not on each success, or a fallback that keeps answering would
// never expire.
// shortcut: 60 s is the longest network cooldown below, not a measured optimum;
// revisit with the cooldown.trip metrics once a real session reads them.
const STICKY_TTL_MS = 60_000;
let stickyProvider: CloudProviderId | undefined;
let stickySinceMs = 0;

/** How late a deadline's timer may fire and still count as on time. */
const TIMER_SLACK_MS = 500;

const itemPool = new ConcurrencyQueue(1);

/** Configured (ignores transient cooldown). */
function isConfiguredAndAllowed(id: CloudProviderId, ctx: ProviderContext): boolean {
  const p = PROVIDERS[id];
  if (!p) return false;
  return p.isConfigured(ctx);
}

function eligibleOrder(settings: Settings, ctx: ProviderContext, targetLang?: string): CloudProviderId[] {
  const smart = settings.deeplSmartRouting;
  // Budget-aware: for targets DeepL doesn't measurably win at, push it to the end
  // so the free engines spend first and the DeepL quota lasts.
  const baseOrder = routeForBudget(settings.providerOrder, targetLang, smart);
  const deeplDemoted = smart && !isDeeplPremium(targetLang);

  const live = baseOrder.filter(
    (id) => isConfiguredAndAllowed(id, ctx) && restLeftMs(health[id]) === 0,
  );
  if (live.length === 0) {
    // Everyone cooling down: try the one recovering soonest (still respects config).
    return baseOrder
      .filter((id) => isConfiguredAndAllowed(id, ctx))
      .sort((a, b) => health[a].cooldownUntilMs - health[b].cooldownUntilMs);
  }
  // Sticky: keep the last good provider first to avoid churn — but never re-promote
  // DeepL when budget routing has deliberately demoted it for this target.
  if (
    stickyProvider &&
    Date.now() - stickySinceMs < STICKY_TTL_MS &&
    !(deeplDemoted && stickyProvider === 'deepl') &&
    live.includes(stickyProvider) &&
    live[0] !== stickyProvider
  ) {
    // It passes only the engines that failed: one that works keeps the place the
    // reader gave it. An answer for another language can make a lower one sticky.
    const working = live.slice(0, live.indexOf(stickyProvider)).filter((id) => health[id].consecutiveFailures === 0);
    return [...new Set([...working, stickyProvider, ...live])];
  }
  return live;
}

/**
 * Translate a group of requests that share the same target language.
 * Returns outcomes aligned by index. Uses batch calls where the provider
 * supports it, otherwise per-item with a concurrency cap. Unresolved items
 * cascade to the next provider in the chain.
 */
export async function translateGroup(
  reqs: TranslationRequest[],
  settings: Settings,
  concurrency: number,
): Promise<TranslationOutcome[]> {
  // Every engine gets a link as a placeholder and the reader gets it back as typed
  // (shared/links.ts): Google rewrote `x.com/someone` as `x.com/alguien`.
  const sent = reqs.map((r) => maskLinks(r.text));
  const outcomes = await translateMasked(
    reqs.map((r, i) => (sent[i]!.links.length > 0 ? { ...r, text: sent[i]!.text } : r)),
    settings,
    concurrency,
  );
  return outcomes.map((o, i) =>
    o.ok && sent[i]!.links.length > 0
      ? { ...o, result: { ...o.result, translatedText: unmaskLinks(o.result.translatedText, sent[i]!.links) } }
      : o,
  );
}

/**
 * What an engine said to a line. Only the place of a link back ("the ⟦1⟧" into Japanese) is an answer:
 * nothing there to translate, so the line stays as typed, and the engine did not fail.
 */
const saidTo = (req: TranslationRequest, answer: string): string => (answer.trim() && !wordsAlone(answer) ? req.text : answer);

/** isTransliteration on the words alone: a placeholder's digit hid `テスト ⟦1⟧`, the sounds of "test ⟦1⟧". */
const spellsSounds = (req: TranslationRequest, answer: string): boolean =>
  isTransliteration(wordsAlone(req.text), wordsAlone(answer), req.targetLang);

async function translateMasked(
  reqs: TranslationRequest[],
  settings: Settings,
  concurrency: number,
): Promise<TranslationOutcome[]> {
  const ctx = buildContext(settings);
  // The health these settings answer for: see resetProviderHealth.
  const healthThen = { ...health };
  const results = new Array<TranslationOutcome | undefined>(reqs.length);
  const unresolved = new Set<number>(reqs.map((_, i) => i));
  const order = eligibleOrder(settings, ctx, reqs[0]?.targetLang);
  // The first engine resting on a throttle is a refusal too: what the others cannot say about a line does not hide it.
  const first = routeForBudget(settings.providerOrder, reqs[0]?.targetLang, settings.deeplSmartRouting).find((id) => isConfiguredAndAllowed(id, ctx));
  let lastError =
    first && !order.includes(first) && health[first].lastCode === 'rate_limit' ? new ProviderError(first, 'rate_limit', health[first].lastError ?? 'resting') : undefined;
  // A blank from Google is about the line as soon as another engine has nothing to say either: it hides no refusal and is hidden by any reason.
  const failed = (err: ProviderError): void => {
    if (!lastError || lastError instanceof BlankAnswer || (err.code !== 'unsupported' && err.code !== 'empty' && !(err instanceof BlankAnswer))) lastError = err;
  };

  // How deep the chain had to go before something answered. `byProvider` in
  // stats.ts only ever counted the winner, so a first choice that fails on every
  // call and a first choice that always answers look identical there.
  let depth = 0;
  let answered = false;

  // A provider that spelled the input's sounds in the target's script answered
  // successfully and answered nothing. The item stays unresolved so the next
  // provider gets a turn, and the spelling is kept here so that all-providers-
  // transliterate returns a bad translation rather than a failure.
  //
  // Its ceiling, measured, because this layer looks stronger than it is. It can
  // only see Japanese: pure katakana out of Latin input is visible, while a
  // phonetic spelling in hangul, hanzi, Cyrillic or Arabic looks exactly like a
  // word, so 14 of the 18 transliterations found on 90 pairs are invisible to it.
  // On 50 short Latin lines outside the override table it fires 3 times and one
  // of those is repaired by the next provider; the other two are `clutch` and
  // `sheesh`, whose katakana is the correct Japanese. The cost of a false
  // positive is one round trip and never a worse answer.
  const translitFallback = new Map<number, TranslationOutcome>();
  const startedAt = Date.now();
  // Stop cascading once too little of the page's 20 s answer deadline remains for
  // another provider attempt to land before the row is already marked failed.
  // A hung batch ends exactly at that limit, and a timer is often a millisecond late:
  // without the slack, that millisecond meant no other provider was asked.
  const cascadeBudgetMs = CLOUD_ANSWER_DEADLINE_MS - PROVIDER_ITEM_DEADLINE_MS + TIMER_SLACK_MS;

  for (const id of order) {
    if (unresolved.size === 0) break;
    if (depth > 0 && Date.now() - startedAt > cascadeBudgetMs) break;
    const provider = PROVIDERS[id];
    if (!provider) continue;
    const indices = [...unresolved];
    depth += 1;
    if (__KT_METRICS__) metrics.count(`chain.attempt.${id}`);

    const batchFn = provider.translateBatch?.bind(provider);
    if (provider.supportsBatch && batchFn && indices.length > 1) {
      const batchReqs = indices.map((i) => reqs[i]!);
      // BATCH_WINDOW_MS and BATCH_MAX_ITEMS are guesses. This is the distribution
      // that says whether the window is closing too early or too late.
      if (__KT_METRICS__) metrics.timing('batch.items', batchReqs.length);
      try {
        const runBatch = (): ReturnType<typeof batchFn> =>
          withDeadline(id, PROVIDER_BATCH_DEADLINE_MS, ctx, (c) => batchFn(batchReqs, c));
        const out = __KT_METRICS__ ? await metrics.measure(`provider.${id}.batch`, runBatch) : await runBatch();
        const throttled = out.find((r) => r.throttled)?.throttled;
        if (throttled) markFailure(id, healthThen[id], throttled.code, throttled.message);
        else markSuccess(id, !answered);
        answered = true;
        if (__KT_METRICS__) metrics.count(`chain.depth.${depth}`);
        out.forEach((r, k) => {
          const idx = indices[k]!;
          if (!r.translatedText.trim()) {
            failed(r.throttled ?? new ProviderError(id, 'empty', 'empty'));
            return;
          }
          const outcome = ok(reqs[idx]!, id, saidTo(reqs[idx]!, r.translatedText), r.detectedLang);
          if (spellsSounds(reqs[idx]!, r.translatedText)) {
            if (!translitFallback.has(idx)) translitFallback.set(idx, outcome);
            return;
          }
          results[idx] = outcome;
          unresolved.delete(idx);
        });
        continue;
      } catch (err: unknown) {
        const error = asProviderError(id, err);
        failed(error);
        log.warn(`batch ${id} failed:`, error.code, error.message);
        markFailure(id, healthThen[id], error.code, error.message);
        // fall through to next provider with the same unresolved set
        continue;
      }
    }

    // Per-item path with concurrency cap, the same pool for every group: one
    // per call let overlapping flushes of a fast chat run 30 to 60 side by side
    // against a provider that was already slow.
    itemPool.setLimit(Math.max(1, concurrency));
    const pool = itemPool;
    let anySuccess = false;
    let anyFail = false;
    let itemError: ProviderError | undefined;
    // Its quota is gone: the answer holds for every line, and asking each one would hammer it for nothing.
    let refusal: ProviderError | undefined;
    await Promise.all(
      indices.map((idx) =>
        pool.add(async () => {
          if (refusal || Date.now() - startedAt >= CLOUD_ANSWER_DEADLINE_MS) return;
          try {
            // The deadline is armed here, when the line's call starts, not when it was queued.
            const runItem = (): ReturnType<typeof provider.translate> =>
              withDeadline(id, PROVIDER_ITEM_DEADLINE_MS, ctx, (c) => provider.translate(reqs[idx]!, c));
            const r = __KT_METRICS__ ? await metrics.measure(`provider.${id}.item`, runItem) : await runItem();
            if (!r.translatedText.trim()) throw new ProviderError(id, 'empty', 'empty');
            // Marked before the guard: the provider did answer, so its health is
            // not in question, only the usefulness of what it said.
            anySuccess = true;
            const outcome = ok(reqs[idx]!, id, saidTo(reqs[idx]!, r.translatedText), r.detectedLang);
            if (spellsSounds(reqs[idx]!, r.translatedText)) {
              if (!translitFallback.has(idx)) translitFallback.set(idx, outcome);
              return;
            }
            results[idx] = outcome;
            unresolved.delete(idx);
          } catch (err: unknown) {
            const error = asProviderError(id, err);
            // A line it cannot take must not stand for the ones it failed: the rest and the reason are theirs.
            if (error.code !== 'unsupported' || !anyFail) itemError = error;
            anyFail ||= error.code !== 'unsupported';
            if (error.code === 'daily_cap' || error.code === 'quota') refusal = error;
          }
        }),
      ),
    );
    // Also over the calls already out, which answered or failed after it.
    itemError = refusal ?? itemError;
    if (itemError) failed(itemError);
    if (refusal) {
      answered ||= anySuccess;
      markFailure(id, healthThen[id], refusal.code, refusal.message);
    } else if (anySuccess) {
      markSuccess(id, !answered);
      answered = true;
      if (__KT_METRICS__) metrics.count(`chain.depth.${depth}`);
    } else if (anyFail) {
      markFailure(id, healthThen[id], itemError?.code ?? 'unknown', itemError?.message ?? 'failed');
    }
  }

  // A kept transliteration beats a failure: the reader sees something, and the
  // retry arrow on the row is still there.
  return reqs.map((req, i) => results[i] ?? translitFallback.get(i) ?? failOutcome(req, lastError));
}

function asProviderError(id: CloudProviderId, err: unknown): ProviderError {
  return err instanceof ProviderError
    ? err
    : new ProviderError(id, 'unknown', err instanceof Error ? err.message : String(err));
}

function failOutcome(_req: TranslationRequest, lastError?: ProviderError): TranslationOutcome {
  return {
    ok: false,
    error: {
      code: lastError?.code ?? 'no_provider',
      message: lastError?.message ?? 'All providers failed',
      provider: lastError?.provider,
    },
  };
}

export function getProviderStatus(settings: Settings): ProviderStatus[] {
  const ctx = buildContext(settings);
  return settings.providerOrder.map((id) => {
    const provider = PROVIDERS[id];
    const h = health[id];
    const configured = provider ? provider.isConfigured(ctx) : false;
    const cooldownLeft = Math.ceil(restLeftMs(h) / 1000);
    return {
      id,
      available: Boolean(provider) && configured && cooldownLeft === 0,
      lastError: h.lastError,
      lastUsedMs: h.lastUsedMs,
      cooldownLeftSec: cooldownLeft,
    };
  });
}

export function anyProviderReady(settings: Settings): boolean {
  const ctx = buildContext(settings);
  // eligibleOrder falls back to the cooling providers when none is live (translate
  // itself relies on that), so "ready" means at least one is out of cooldown.
  return eligibleOrder(settings, ctx).some((id) => restLeftMs(health[id]) === 0);
}
