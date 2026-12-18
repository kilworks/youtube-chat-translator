/**
 * Anonymous daily usage statistics: what is counted, shared by the content
 * script (which counts) and the worker (which sums a day and sends it once).
 *
 * Opt-in only (settings.usageStats, off by default; Firefox asks through its
 * own data-collection consent). What leaves the device is one GA4 event a day
 * made of the counts below plus the environment: no message text, no username,
 * no channel, nothing typed. PRIVACY.md lists the same fields; keep both in step.
 */
export const USAGE_COUNTERS = [
  // Translations shown, by engine. 'cache' answered without a network call.
  'tr_local',
  'tr_google',
  'tr_deepl',
  'tr_other',
  'tr_cache',
  // A provider failed or answered blank.
  'err_provider',
  // Lines left alone, all groups of SKIP_COUNTERS together.
  'skipped',
  // Compose: a translation offered (per pause), a draft that got a preview (per message), taken, dismissed.
  'compose_preview',
  'compose_session',
  'compose_insert',
  'compose_dismiss',
] as const;

/**
 * Why a line was left alone, one group per line, in a second daily event
 * (daily_skips): daily_usage is at 23 of the 25 params GA4 takes.
 */
export const SKIP_COUNTERS = [
  // Already readable, decided on the device (your language, English you skip).
  'skip_lang',
  // Sent to an engine, which answered with the line itself or found it was in your language.
  'skip_engine_same',
  // Duplicate, bot command, too short or too long, only emoji, symbols or slang.
  'skip_filter',
  // Your own rules: blocked users, bots or channels, language allowlist, glossary.
  'skip_rule',
  // No on-device model for its language yet.
  'skip_no_model',
] as const;

export type SkipCounter = (typeof SKIP_COUNTERS)[number];
export type UsageCounter = (typeof USAGE_COUNTERS)[number] | SkipCounter;
export type UsageCounts = Partial<Record<UsageCounter, number>>;

/** What only the page can see. */
export interface UsageEnv {
  /** 7TV re-renders the chat and takes Tab in the composer. */
  has7tv: boolean;
  /** BTTV completes emotes on Tab. */
  hasBttv: boolean;
  /** FFZ rewrites the chat rows. */
  hasFfz: boolean;
  /** Chrome's on-device Translator API exists in this browser. */
  localApi: boolean;
}

/** Fold one batch of counts into another. */
export function addCounts(into: UsageCounts, from: UsageCounts): UsageCounts {
  const out: UsageCounts = { ...into };
  for (const k of [...USAGE_COUNTERS, ...SKIP_COUNTERS]) {
    const n = from[k];
    // From a page: only a plain positive number is a count.
    if (typeof n === 'number' && Number.isFinite(n) && n > 0) out[k] = (out[k] ?? 0) + Math.min(n, 1_000_000);
  }
  return out;
}

/** Percentile of a sample, nearest rank. 0 for an empty one. */
export function percentile(xs: number[], p: number): number {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.ceil((p / 100) * s.length) - 1))] ?? 0;
}
