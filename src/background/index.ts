import { defaultSettings, loadSettings, resetSettings, restrictStorageAccess, saveSettings, watchSettings, withoutKey, type Settings } from '~/shared/settings';
import type { ChannelPause } from '~/shared/channelLang';
import { onMessage, type RuntimeMessage, type RuntimeResponse } from '~/shared/messages';
import { rootLogger } from '~/shared/logger';
import { createMetrics } from '~/shared/metrics';
import { TranslationCache, warmTargets } from './cache';
import { isSupportedLang, resolveTargetLang } from '~/shared/languages';
import { TokenBucket } from './queue';
import { StatsTracker } from './stats';
import { TranslationCoalescer } from './coalescer';
import { anyProviderReady, getProviderStatus, resetProviderHealth } from './translator';
import { armKeepalive, installKeepalive, listenKeepalive, onLastTabGone } from './keepalive';
import { getUpdateStatus, installUpdateCheck } from './updateChecker';
import { DEEPL_KEY_SETTLE_MS, DEEPL_USAGE_FREE, DEEPL_USAGE_PRO, MAX_TEXT_LENGTH, YOUTUBE_TABS } from '~/shared/constants';
import { answerAround } from '~/shared/links';
import { getSemanticOverride, phraseLanguage } from '~/shared/transliterationGuard';
import { writeToYouTubeComposer } from './youtubeWrite';
import { getHint, setHint } from './memo';
import { CHAT_MESSAGES } from '~/content/i18n';
import { addUsage, dropUsage, flushUsage, installUsage, recordProviderError, recordTranslation, syncUsageAlarm } from './usage';
import { classifyLine } from './lid';
import type { ProviderId, TranslationOutcome, TranslationRequest } from '~/shared/types';

const log = rootLogger.child('sw');
const metrics = createMetrics('sw');

let settings: Settings = defaultSettings();
const cache = new TranslationCache(settings.cacheMaxEntries, settings.cacheTtlHours * 3_600_000);
const stats = new StatsTracker();
const channelBuckets = new Map<string, TokenBucket>();
/** All channels together, a multiple of one channel's budget: rotating channel names cannot get past it. */
const GLOBAL_BUDGET_FACTOR = 4;
const globalBucket = new TokenBucket(settings.perChannelBudgetPerMin * GLOBAL_BUDGET_FACTOR, settings.perChannelBudgetPerMin * GLOBAL_BUDGET_FACTOR);
const coalescer = new TranslationCoalescer({ getSettings: () => settings, cache, stats });

function bucketFor(channel: string): TokenBucket {
  let b = channelBuckets.get(channel);
  if (!b) {
    b = new TokenBucket(settings.perChannelBudgetPerMin, settings.perChannelBudgetPerMin);
    // A page names its own channel: bound the map so varying the name cannot grow it.
    if (channelBuckets.size >= 200) channelBuckets.delete(channelBuckets.keys().next().value!);
    channelBuckets.set(channel, b);
  }
  return b;
}

let announceTimer: ReturnType<typeof setTimeout> | undefined;

/**
 * Tell every chat tab that the settings changed. Content scripts cannot read or watch
 * storage (restrictStorageAccess), so this is how they hear of it: they ask for the
 * settings again, through settings.get, which comes without the DeepL key. Debounced:
 * one change reaches this twice, once from the handler and once from storage.onChanged.
 */
function announceSettings(): void {
  clearTimeout(announceTimer);
  announceTimer = setTimeout(() => {
    void (async () => {
      // Every tab, not the ones whose own URL matches: the content script also runs in
      // frames embedded in other sites (all_frames), and the tab URL filter never saw those.
      // A tab without the script answers "no receiving end", swallowed here.
      const tabs = await chrome.tabs.query({}).catch(() => []);
      for (const tab of tabs) {
        if (tab.id !== undefined) void chrome.tabs.sendMessage(tab.id, { type: 'settings.changed' }).catch(() => undefined);
      }
    })().catch(() => undefined);
  }, 50);
}

let deeplKeySettled: ReturnType<typeof setTimeout> | undefined;

function applySettings(next: Settings, announce = true): void {
  // Consent withdrawn: the day counted so far goes with it.
  if (settings.usageStats && !next.usageStats) void dropUsage();
  // A corrected key or address starts clean: a refused key rests DeepL for five minutes.
  // Once the typing stops: the field saves at every character, and each half-typed key would be tried.
  if (settings.deeplApiKey !== next.deeplApiKey || settings.deeplPlan !== next.deeplPlan) {
    clearTimeout(deeplKeySettled);
    deeplKeySettled = setTimeout(() => resetProviderHealth('deepl'), DEEPL_KEY_SETTLE_MS);
  }
  if (settings.lingvaInstance !== next.lingvaInstance) resetProviderHealth('lingva');
  // An address raises the daily allowance: the cap met without it is not the new one.
  if (settings.myMemoryEmail !== next.myMemoryEmail) resetProviderHealth('mymemory');
  settings = next;
  void syncUsageAlarm().catch(() => undefined);
  cache.setConfig(next.cacheMaxEntries, next.cacheTtlHours * 3_600_000);
  for (const b of channelBuckets.values()) {
    b.setRate(next.perChannelBudgetPerMin, next.perChannelBudgetPerMin);
  }
  globalBucket.setRate(next.perChannelBudgetPerMin * GLOBAL_BUDGET_FACTOR, next.perChannelBudgetPerMin * GLOBAL_BUDGET_FACTOR);
  rootLogger.setEnabled(next.debug);
  if (announce) announceSettings();
}

/** The page that sent it is the least trusted context: check the shape before spending a provider call on it. */
const wellFormed = (r: TranslationRequest | undefined): r is TranslationRequest =>
  typeof r?.text === 'string' && r.text.length <= 2000 &&
  typeof r.targetLang === 'string' && r.targetLang.length <= 20 &&
  (r.channel === undefined || (typeof r.channel === 'string' && r.channel.length <= 80)) &&
  typeof r.messageId === 'string' && r.messageId.length <= 80 &&
  (r.sourceLangHint === undefined || (typeof r.sourceLangHint === 'string' && r.sourceLangHint.length <= 20)) &&
  (r.noCache === undefined || typeof r.noCache === 'boolean') &&
  (r.skipCacheWrite === undefined || typeof r.skipCacheWrite === 'boolean') &&
  (r.formal === undefined || typeof r.formal === 'boolean');

async function handleTranslate(req: TranslationRequest): Promise<TranslationOutcome> {
  if (!wellFormed(req)) return { ok: false, error: { code: 'invalid', message: 'Invalid request' } };
  if (!settings.enabled) {
    return { ok: false, error: { code: 'disabled', message: 'Extension disabled' } };
  }
  // Every engine behind this point is a server: one guard here covers chat lines, retries and drafts.
  if (settings.engineMode === 'local-only') {
    return { ok: false, error: { code: 'disabled', message: 'On-device only' } };
  }

  // There used to be a same-language short-circuit here: with an English target,
  // any text more than 85% basic Latin was declared already English and never
  // sent to a provider. An ASCII ratio cannot tell English from any other language
  // written in the Latin alphabet, so it refused Spanish, Turkish, Finnish,
  // French and the rest, while Japanese and Korean went through untouched because
  // of their script. Measured on saved chat with an English target it dropped 66
  // of 76 Spanish lines, 40 of 51 Turkish, and 0 of 43 Korean.
  // Deciding what is already in the user's language belongs to the content script,
  // which runs a real detector and honours the ignoreEnglish setting before it
  // ever calls in here.

  // Semantic override, ahead of the cache because it is a synchronous map lookup
  // and the cache is IndexedDB. Nothing is written back: the answer is a pure
  // function of (text, target), so a cache entry would only buy a stale copy of a
  // table that ships with the build.
  //
  // Measured against the shipped provider on 90 pairs of a short expression and a
  // non-Latin target: it repairs 26, replaces 35 already-correct answers with the
  // table's own chat register, matches on 29, and answers all 90 without touching
  // the network. The saved calls are the larger half of what it buys, and the
  // file's header does not say so.
  // Normalised once for the cache, the coalescer's dedup and the write behind them.
  const key = cache.key(req.text, req.targetLang);
  let row: string | undefined;
  const override = answerAround(req.text, (words) => {
    row = phraseLanguage(words, req.targetLang);
    return getSemanticOverride(words, req.targetLang);
  });
  if (override) {
    // The row knows its language better than a hint, which may be only what the stream supposed:
    // the reader's lists judge it like any other answer.
    const detected = row ?? req.sourceLangHint ?? 'auto';
    // 'local' and not 'google': nothing was asked of a provider, and 'local'
    // already means answered on this device everywhere else in the stats.
    stats.recordRequest('local', detected, req.text.length, false, req.channel);
    return {
      ok: true,
      result: {
        messageId: req.messageId,
        translatedText: override,
        detectedLang: detected,
        provider: 'local',
        cached: false,
      },
    };
  }

  if (!req.noCache) {
    // IndexedDB, on the path of every single line. A hit is the fastest possible
    // answer, but a miss still pays this before anything else starts, and the
    // measured hit rate is 10%.
    const lookup = (): Promise<Awaited<ReturnType<typeof cache.get>>> => cache.get(req.text, req.targetLang, key);
    const cached = __KT_METRICS__ ? await metrics.measure('leg.cache.lookup', lookup) : await lookup();
    if (cached) {
      const provider = cached.provider as ProviderId;
      stats.recordRequest(provider, cached.detectedLang, req.text.length, true, req.channel);
      return {
        ok: true,
        result: {
          messageId: req.messageId,
          translatedText: cached.translatedText,
          detectedLang: cached.detectedLang,
          provider,
          cached: true,
        },
      };
    }
  }

  // Skip-silent: if every cloud provider is cooling down, fail fast (no queue buildup).
  // Before the budgets: a line no service is asked for costs nothing.
  if (!anyProviderReady(settings)) {
    return { ok: false, error: { code: 'saturated', message: 'No provider available' } };
  }

  // The channel's own budget counts requests, as its label says: a line that leaves with a
  // group already filling is free. Counted per line, a busy chat lost one line in five.
  // The global bucket takes every line that gets this far, a missing channel included: the
  // per-channel bucket is the fair share, this one is the ceiling a hostile page cannot rotate
  // around. Second, so the lines one loud channel is refused do not use up the other tabs' share.
  const { channel } = req;
  const joins = coalescer.joins(key, req.targetLang, req.sourceLangHint);
  const own = channel && !joins ? bucketFor(channel) : undefined;
  const allowed = !own || own.tryTake();
  if (!allowed || !globalBucket.tryTake()) {
    if (allowed) own?.giveBack();
    // Compte le refus : sans lui, le reglage qui plafonne ce seau ne peut pas
    // dire s'il a deja servi a quelque chose, et le lecteur regle un nombre a
    // l'aveugle.
    stats.recordThrottled();
    return { ok: false, error: { code: 'channel_budget', message: 'Channel budget exhausted' } };
  }

  return coalescer.submit(req, key, channel !== undefined && !joins ? bucketFor(channel).scarcity() : 0);
}

interface DeeplUsage {
  configured: boolean;
  count: number;
  limit: number;
}
/** `account`: the key and plan that were asked about, so another key never shows this one's numbers. */
let deeplUsageCache: { at: number; account: string; value: DeeplUsage } | undefined;

async function fetchDeeplUsage(): Promise<DeeplUsage> {
  if (!settings.deeplApiKey) return { configured: false, count: 0, limit: 0 };
  // Throttle: DeepL counts usage calls lightly, but no need to hammer.
  const account = `${settings.deeplPlan}:${settings.deeplApiKey}`;
  if (deeplUsageCache?.account === account && Date.now() - deeplUsageCache.at < 30_000) {
    return deeplUsageCache.value;
  }
  const url = settings.deeplPlan === 'pro' ? DEEPL_USAGE_PRO : DEEPL_USAGE_FREE;
  try {
    const res = await fetch(url, {
      headers: { Authorization: `DeepL-Auth-Key ${settings.deeplApiKey}` },
    });
    if (!res.ok) return { configured: true, count: 0, limit: 0 };
    const j = (await res.json()) as { character_count?: number; character_limit?: number };
    const value: DeeplUsage = {
      configured: true,
      count: j.character_count ?? 0,
      limit: j.character_limit ?? 0,
    };
    deeplUsageCache = { at: Date.now(), account, value };
    return value;
  } catch {
    return { configured: true, count: 0, limit: 0 };
  }
}

const CACHE_PRUNE_ALARM = 'kt-cache-prune';

let settingsLoaded: () => void = () => undefined;
/** Settled once the settings are read: enough for the messages that touch nothing else. */
const settingsReady = new Promise<void>((resolve) => (settingsLoaded = resolve));

/** Tried again: after one failed read, the factory settings stayed for the worker's life, cloud engines included. */
async function readSettings(): Promise<Settings> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await loadSettings();
    } catch (err: unknown) {
      if (attempt >= 3) throw err;
      await new Promise((r) => setTimeout(r, 200 * attempt));
    }
  }
}

async function init(): Promise<void> {
  settings = await readSettings();
  applySettings(settings, false);
  settingsLoaded();
  await stats.load();
  await cache.warm(200, warmTargets(resolveTargetLang(settings.targetLang), stats.current().byLang));
  log.info('Service worker initialized');
  void installKeepalive();
  installUpdateCheck();
  // Daily, and never on this path: a large readwrite pass would hold up the first
  // cache reads after a start. Alarms do not survive an update, hence the check.
  if (!(await chrome.alarms.get(CACHE_PRUNE_ALARM).catch(() => undefined))) {
    void chrome.alarms.create(CACHE_PRUNE_ALARM, { delayInMinutes: 1, periodInMinutes: 1440 });
  }
}

// Top level, before anything awaits: see listenKeepalive.
restrictStorageAccess();
listenKeepalive();
// Firefox suspends its page with onSuspend; Chrome stops an idle worker without a word, hence the last tab too.
const flushPending = (): void => {
  void stats.flush();
  void flushUsage();
};
chrome.runtime.onSuspend?.addListener(flushPending);
onLastTabGone(flushPending);
chrome.alarms.onAlarm.addListener((alarm) => {
  // Pruning before init would apply the default size and lifetime, not the reader's.
  if (alarm.name === CACHE_PRUNE_ALARM) void ready.then(() => cache.prune());
});
installUsage(
  () => settings,
  (on) => void saveSettings({ usageStats: on, usageStatsAsked: true }).then(applySettings),
  settingsReady,
);
// Dev builds only, see the content side in content/index.ts.
if (__KT_DEV__) {
  chrome.runtime.onMessage.addListener((m) => {
    if (m === 'kt-dev-reload') chrome.runtime.reload();
  });
}
// An event can wake the worker and arrive before init() has read storage:
// every handler waits for it, or it would act on the defaults.
const ready = init()
  .catch((e: unknown) => log.error('init failed', e))
  .finally(() => settingsLoaded());
/** These wait for the settings only, not for the stats and the cache warm-up behind them. */
const NEEDS_SETTINGS_ONLY = new Set<RuntimeMessage['type']>([
  'settings.get',
  'i18n.chat',
  'hint.get',
  'hint.set',
  'open.options',
  'lid.detect',
  'ping',
]);
watchSettings(applySettings);

/**
 * What a Kick tab may ask. A page is the least trusted context that reaches
 * this router: a renderer compromised through kick.com can send whatever the
 * content script can. So it gets exactly what the content script uses, every
 * settings answer comes without the DeepL key, and it may write only the
 * settings the chat bar and the composer write. Dev builds let a test page
 * patch any other setting, never the key. The extension's own pages keep
 * every right.
 */
const PAGE_MESSAGES = new Set<RuntimeMessage['type']>([
  'translate',
  'stats.local',
  'usage.add',
  'i18n.chat',
  'hint.get',
  'hint.set',
  'settings.get',
  'settings.set',
  'open.options',
  'compose.write',
  'lid.detect',
  'ping',
]);
const PAGE_SETTINGS = new Set<string>([
  'targetLang',
  'enabled',
  'channelLangs',
  'favoriteLangs',
  'composeTargetLang',
  'helpAsked',
]);
/** The stats question the chat asks once: a page may answer it while it is open, never change the answer. */
const ASKED_ONCE = new Set<string>(['usageStats', 'usageStatsAsked']);
/** What a YouTube tab reads: no DeepL key, no MyMemory contact email, no Lingva address (a compromised page must not harvest them). */
const forPage = (s: Settings): Settings => ({ ...withoutKey(s), lingvaInstance: '' });
const pageMayWrite = (patch: Partial<Settings>): boolean =>
  Object.keys(patch).every(
    (k) =>
      k !== 'deeplApiKey' &&
      (__KT_DEV__ || PAGE_SETTINGS.has(k) || (ASKED_ONCE.has(k) && !settings.usageStatsAsked)),
  );
const isPause = (p: Partial<ChannelPause> | null): boolean =>
  typeof p?.slug === 'string' && p.slug.length > 0 && p.slug.length <= 100 && typeof p.on === 'boolean';
const NOT_ALLOWED: RuntimeResponse = { type: 'error', payload: { message: 'not allowed' } };

onMessage(async (msg, sender): Promise<RuntimeResponse | void> => {
  await (NEEDS_SETTINGS_ONLY.has(msg.type) ? settingsReady : ready);
  // Chrome gives chrome-extension://<id>/, Firefox moz-extension://<uuid>/.
  const fromPage = !sender.url?.startsWith(chrome.runtime.getURL(''));
  if (fromPage && !PAGE_MESSAGES.has(msg.type)) return NOT_ALLOWED;
  // A message from a page means a Kick tab is open, which is what the
  // keepalive waits for after it cleared itself. The popup and the options
  // page have no tab and do not need the worker kept warm.
  if (sender.tab) armKeepalive();
  switch (msg.type) {
    case 'translate': {
      // The worker's own share of the round trip. `leg.roundtrip` on the content
      // side covers the same request plus transport and, in MV3, whatever it cost
      // to wake this worker up. The difference between the two is that cost, and
      // nothing has ever put a number on it.
      const run = (): Promise<TranslationOutcome> => handleTranslate(msg.payload);
      const started = Date.now();
      const outcome = __KT_METRICS__ ? await metrics.measure('leg.sw.total', run) : await run();
      // Opt-in usage statistics (no-ops without consent). Budget refusals and a
      // disabled extension are choices, not failures, and no service is asked while all rest: not counted.
      if (outcome.ok) {
        void recordTranslation(outcome.result.provider, outcome.result.cached, Date.now() - started);
      } else if (!['disabled', 'channel_budget', 'saturated'].includes(outcome.error.code)) {
        void recordProviderError();
      }
      return { type: 'translate.result', payload: outcome };
    }
    case 'stats.local': {
      const { lang, chars } = (msg.payload ?? {}) as Partial<{ lang: unknown; chars: unknown }>;
      // From a page: a number that adds up and a language the product knows, or nothing.
      if (typeof lang !== 'string' || !isSupportedLang(lang) || typeof chars !== 'number' || !Number.isFinite(chars) || chars < 0 || chars > MAX_TEXT_LENGTH) return NOT_ALLOWED;
      stats.recordRequest('local', lang, chars, false);
      void recordTranslation('local', false);
      return { type: 'ack' };
    }
    case 'usage.add':
      await addUsage(msg.counts, msg.env);
      return { type: 'ack' };
    case 'i18n.chat':
      return { type: 'i18n.chat', payload: Object.hasOwn(CHAT_MESSAGES, msg.locale) ? CHAT_MESSAGES[msg.locale] : undefined };
    case 'hint.get':
      return { type: 'hint', value: await getHint() };
    case 'hint.set':
      return (await setHint(msg.value)) ? { type: 'ack' } : NOT_ALLOWED;
    case 'settings.get':
      return { type: 'settings', payload: fromPage ? forPage(settings) : settings };
    case 'settings.set': {
      if (fromPage && !pageMayWrite(msg.payload)) return NOT_ALLOWED;
      if (msg.pause !== undefined && !isPause(msg.pause)) return NOT_ALLOWED;
      const next = await saveSettings(msg.payload, msg.pause);
      applySettings(next);
      return { type: 'settings', payload: fromPage ? forPage(next) : next };
    }
    case 'settings.reset': {
      const fresh = await resetSettings();
      applySettings(fresh);
      return { type: 'settings', payload: fresh };
    }
    case 'stats.get':
      return { type: 'stats', payload: stats.current() };
    case 'stats.reset': {
      const fresh = await stats.reset();
      return { type: 'stats', payload: fresh };
    }
    case 'providers.status':
      return { type: 'providers', payload: getProviderStatus(settings) };
    case 'deepl.usage':
      return { type: 'deepl.usage', payload: await fetchDeeplUsage() };
    case 'cache.clear':
      await cache.clear();
      return { type: 'ack' };
    case 'cache.stats':
      return { type: 'cache.stats', payload: await cache.stats() };
    case 'open.options':
      await chrome.runtime.openOptionsPage();
      return { type: 'ack' };
    case 'update.status':
      return { type: 'update.info', payload: await getUpdateStatus(msg.force) };
    case 'compose.write': {
      if (typeof msg.text !== 'string' || msg.text.length > MAX_TEXT_LENGTH) return NOT_ALLOWED;
      if (typeof msg.before !== 'string' || msg.before.length > MAX_TEXT_LENGTH) return NOT_ALLOWED;
      if (typeof msg.box !== 'string' || msg.box.length > 64) return NOT_ALLOWED;
      const tabId = sender.tab?.id;
      if (tabId === undefined) return { type: 'error', payload: { message: 'no tab' } };
      const [res] = await chrome.scripting.executeScript({
        target: { tabId, frameIds: [sender.frameId ?? 0] },
        world: 'MAIN',
        func: writeToYouTubeComposer,
        args: [msg.text, msg.before, msg.box],
      });
      return res?.result === true ? { type: 'ack' } : { type: 'error', payload: { message: 'no editor' } };
    }
    case 'lid.detect': {
      if (typeof msg.text !== 'string' || msg.text.length > MAX_TEXT_LENGTH) return NOT_ALLOWED;
      return { type: 'lid.result', payload: await classifyLine(msg.text) };
    }
    case 'ping':
      return { type: 'ack' };
    default:
      return undefined;
  }
});

/**
 * Les raccourcis clavier.
 *
 * Le worker et non le content script : un raccourci doit marcher quel que soit
 * l'onglet au premier plan, y compris quand aucune page Kick n'est ouverte, et
 * il ecrit un reglage plutot qu'il ne pilote une page. Le chemin est celui de
 * la page d'options, mot pour mot : saveSettings valide, applySettings rediffuse,
 * et tous les onglets ouverts suivent par watchSettings.
 *
 * Optionnel a l'appel : chrome.commands n'existe pas dans les contextes de test
 * ni dans un navigateur ou l'API est absente, et une extension qui refuse de
 * demarrer pour un raccourci serait un mauvais echange.
 */
chrome.commands?.onCommand.addListener((command) => {
  void (async () => {
    await ready;
    const patch =
      command === 'toggle-translation'
        ? { enabled: !settings.enabled }
        : command === 'toggle-compose'
          ? { composeEnabled: !settings.composeEnabled }
          : undefined;
    if (!patch) return;
    applySettings(await saveSettings(patch));
  })();
});

chrome.runtime.onInstalled.addListener(() => {
  log.info('Installed / updated');
  // No init() here: the module already ran it when this worker started.
  void reinjecterOngletsOuverts();
});

/**
 * Chrome n'injecte un script de contenu que dans les pages chargees apres
 * l'installation, et une mise a jour coupe celui des pages deja ouvertes. Sans
 * ceci, un onglet Kick ouvert pendant une installation ne faisait rien, et
 * pendant une mise a jour il cessait de traduire en continuant d'afficher
 * "Translating". Le script tolere de trouver un predecesseur dans la page.
 */
async function reinjecterOngletsOuverts(): Promise<void> {
  const [cs] = chrome.runtime.getManifest().content_scripts ?? [];
  if (!cs?.js?.length) return;
  // Every frame: the chat is an iframe of the watch page. The script stays idle outside a chat.
  const tabs = await chrome.tabs.query({ url: YOUTUBE_TABS }).catch(() => []);
  for (const tab of tabs) {
    if (tab.id === undefined || tab.discarded) continue;
    void chrome.scripting.executeScript({ target: { tabId: tab.id, allFrames: true }, files: cs.js }).catch(() => undefined);
  }
}
