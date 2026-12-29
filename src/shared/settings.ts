import { z } from 'zod';
import { FAVORITE_LANGS_MAX, GA_MEASUREMENT_ID, MIN_TEXT_LENGTH, STORAGE_KEY_DEEPL_KEY, STORAGE_KEY_MYMEMORY_EMAIL, STORAGE_KEY_SETTINGS } from './constants';
import { withPause, type ChannelPause } from './channelLang';
import { AUTO, isSupportedLang, normalizeLang } from './languages';

// Zod's faster path writes code from text, which an extension may not run: it tried once per page, and
// Firefox put an error in the console each time.
z.config({ jitless: true });

// A language setting is either 'auto' or a supported ISO code; anything else
// (stale value from an older build, hand-edited storage) is coerced back to 'auto'.
// Written another way ("pt-BR", "zh-CN", "es-419"), it is still that language.
const langSetting = z
  .string()
  .default(AUTO)
  .transform((v) => {
    const code = normalizeLang(v);
    return isSupportedLang(code) ? code : AUTO;
  });

export const ProviderOrderSchema = z.array(
  z.enum(['google', 'deepl', 'mymemory', 'lingva']),
);

/** Cloud-chain providers (on-device 'local' runs in the content script, not here). */
export type CloudProviderId = z.infer<typeof ProviderOrderSchema>[number];

export const SettingsSchema = z.object({
  enabled: z.boolean().default(true),
  // Les chaines mises en pause depuis le bandeau, par slug. `enabled` reste
  // l'interrupteur general, celui du popup et des options ; celui du bandeau est
  // local, parce que c'est ce qu'un bouton pause sur un chat veut dire.
  // No limit here: PAUSED_CHANNELS_MAX is for adding. Cutting a longer list would turn channels back on.
  pausedChannels: z.array(z.string()).default([]),
  // 'manual': a channel opened in a tab stays untranslated until the reader switches it on from the bar.
  // The switched-on channels are kept per tab session (see startedChannels.ts), never in these settings.
  startMode: z.enum(['auto', 'manual']).default('auto'),
  // 'auto' = read in the browser's own language (resolveBrowserLang). Works for any
  // user, anywhere, with no configuration. An explicit ISO code overrides it.
  targetLang: langSetting,
  // 'hover' = lazy mode: translation only fetched+shown on mouse hover (saves ~10x quota).
  displayStyle: z.enum(['below', 'inline', 'replace', 'hover']).default('below'),
  showOriginal: z.boolean().default(true),
  showSourceBadge: z.boolean().default(true),
  showProviderBadge: z.boolean().default(false),
  showFloatingBar: z.boolean().default(true),
  // A line a moderator deleted stays readable, marked as deleted, with its translation
  // (src/content/kept.ts). Off by default: the site removed it, and keeping it is the reader's call.
  keepDeleted: z.boolean().default(false),

  // Readability of the translated line itself. The three defaults are the
  // values the stylesheet already carried, so a reader who never opens this
  // section sees exactly what they saw before.
  //
  // The scale multiplies whatever size Kick gives the chat line, it does not
  // replace it: a reader who has already enlarged Kick's own chat keeps that
  // choice and this one compounds with it.
  translatedFontScale: z.number().min(0.8).max(1.4).default(1),
  translatedLineHeight: z.number().min(1.2).max(2).default(1.35),
  // 'inherit' is Kick's own face, and the default, because the translation
  // belongs to the line it sits under.
  //
  // 'readable' and not 'dyslexic': a genuine dyslexia face (OpenDyslexic,
  // Atkinson Hyperlegible) is a file, and this extension ships no font file
  // and fetches none, because a webfont on a page we do not own is a network
  // request per chat line. The stack asks for Atkinson first in case the
  // reader already has it, then falls back on Verdana, which really does
  // separate I from l from 1 better than the average UI face. Naming it after
  // a condition it cannot guarantee to serve would be a promise we do not keep.
  translatedFont: z.enum(['inherit', 'system', 'serif', 'mono', 'readable']).default('inherit'),
  // L'air autour du bloc traduit. 'normal' reproduit exactement les marges que
  // la feuille portait avant que ce reglage existe.
  translatedDensity: z.enum(['compact', 'normal', 'roomy']).default('normal'),

  // L'accent, ferme a quatre valeurs mesurees plutot qu'ouvert a une couleur
  // libre : voir l'en-tete des blocs d'accent dans theme.css. Un lecteur qui
  // choisit son bleu prefere ne sait pas que la verte de Kick tient 1.37:1 sur
  // du blanc.
  accent: z.enum(['kick', 'violet', 'green', 'amber']).default('kick'),
  // Le theme suit celui de Kick, mesure sur le fond reel du chat. 'dark' et
  // 'light' le figent pour qui prefere l'inverse de ce que la chaine affiche.
  chatScheme: z.enum(['auto', 'dark', 'light']).default('auto'),

  // Se souvenir de la langue de lecture par chaine.
  //
  // Optionnel et par defaut eteint : allumer ce reglage fait changer la langue
  // toute seule en changeant de chaine, ce qui est exactement ce qu'on veut
  // quand on l'a demande et une surprise desagreable sinon.
  //
  // La regle est volontairement courte : sur une chaine connue on restaure sa
  // langue, sur une chaine inconnue on ne touche a rien. Restaurer un defaut
  // global sur l'inconnue ferait perdre le choix qu'on vient de faire a chaque
  // clic sur une nouvelle chaine.
  rememberChannelLang: z.boolean().default(false),
  // La memoire elle-meme. Bornee a CHANNEL_LANG_MAX, en jetant la plus
  // ancienne : un objet qui ne se vide jamais finit par ne plus tenir dans le
  // quota de chrome.storage.sync, et c'est tout le reste des reglages qui
  // cesse alors de s'enregistrer.
  channelLangs: z.record(z.string(), z.string()).default({}),

  // Engine strategy.
  // local-first : on-device Chromium Translator when the model is downloaded, else cloud.
  // cloud-first : always cloud chain; on-device only if cloud fails. The default since
  // 2026-11-05 in Kick Chat Translator, which shares this engine: blind judges scored the
  // on-device engine worse than Google on all six languages it served.
  // local-only  : on-device only, never hit the network.
  engineMode: z.enum(['local-first', 'cloud-first', 'local-only']).default('cloud-first'),
  // Written once the old local-first default has been moved off, see loadSettings.
  engineModeMoved: z.boolean().default(true),
  localEnabled: z.boolean().default(true),

  providerOrder: ProviderOrderSchema.default(['google', 'mymemory']),
  deeplApiKey: z.string().default(''),
  deeplPlan: z.enum(['free', 'pro']).default('free'),
  // Budget-aware routing: spend the limited DeepL quota only on the European pairs
  // where it measurably beats the free engines; for other targets (Asian/Indic/RTL,
  // where Google is as good) DeepL drops to a last resort. Stretches the Free tier.
  deeplSmartRouting: z.boolean().default(true),
  lingvaInstance: z.string().url().or(z.literal('')).default(''),
  // MyMemory: providing an email lifts the anonymous cap from 5k to 50k words/day.
  myMemoryEmail: z.string().trim().email().or(z.literal('')).default(''),

  // Filters
  // Shorter messages are left untranslated. Defaults to the floor that used to be
  // hardcoded, so an existing install keeps its current behaviour.
  minTextLength: z.number().int().min(1).max(50).default(MIN_TEXT_LENGTH),
  ignoreEnglish: z.boolean().default(true),
  // Slang and chat abbreviations are said in plain words before the line goes to the engine, in every language that has a table.
  translateSlang: z.boolean().default(true),
  ignoreBots: z.boolean().default(true),
  // Bots a room uses, by name: YouTube has no built-in list (shared/bots).
  extraBots: z.array(z.string()).default([]),
  blacklistUsers: z.array(z.string()).default([]),
  // Their messages leave the chat, instead of only staying untranslated.
  hideBlockedUsers: z.boolean().default(false),
  // A line containing one of these is hidden from chat, not just left untranslated.
  blockedKeywords: z.array(z.string()).default([]),
  blacklistChannels: z.array(z.string()).default([]),
  whitelistChannels: z.array(z.string()).default([]),
  sourceLangAllowlist: z.array(z.string()).default([]),
  // Languages the reader already reads: left as they are, everything else is translated.
  readLangs: z.array(z.string()).default([]),

  // User glossary: custom find→replace applied after translation.
  // Each entry: "source→replacement" (e.g. "草→lol", "kusa→lol").
  glossary: z.array(z.string()).default([]),

  // Performance
  cacheMaxEntries: z.number().int().positive().max(50_000).default(15_000),
  cacheTtlHours: z.number().int().positive().max(720).default(72),
  concurrency: z.number().int().min(1).max(16).default(4),
  perChannelBudgetPerMin: z.number().int().min(10).max(2000).default(200),

  // Pause translating in tabs that aren't visible, stops background tabs from
  // burning provider quota (DeepL) while you're not watching.
  pauseWhenHidden: z.boolean().default(true),
  debug: z.boolean().default(false),

  // UI
  popupShowsStats: z.boolean().default(true),
  // Opt-in anonymous daily usage statistics (shared/usage.ts). Off until the
  // user says yes; the popup asks once (usageStatsAsked), the About tab can
  // change it any time. On Firefox the browser's own data consent decides.
  // Without a measurement id nothing can be sent, so there is nothing to ask.
  usageStats: z.boolean().default(false),
  usageStatsAsked: z.boolean().default(!GA_MEASUREMENT_ID),
  // The chat invites the reader once to report wrong translations on Discord.
  helpAsked: z.boolean().default(false),
  // Language of the extension's own UI (options + popup). 'auto' follows the browser.
  // Must list every entry of UI_LOCALES in src/shared/i18n.ts. This is the gate
  // that decides whether a pick can be SAVED, so a locale offered by the picker
  // but missing here is silently refused: the menu shows the new language while
  // the page keeps rendering the last one that was accepted. The list is repeated
  // rather than imported because importing i18n.ts here would pull the whole
  // translation catalogue into the content script bundle, which is deliberately
  // free of it. A test in i18n.test.ts fails if the two lists drift apart.
  uiLang: z
    .enum([
      'auto', 'en', 'fr', 'es', 'pt', 'pt-pt', 'de', 'it', 'nl', 'pl', 'sv', 'no', 'da', 'fi', 'cs', 'sk', 'sl', 'hu',
      'ro', 'ca', 'et', 'lt', 'lv', 'tr', 'vi', 'id', 'ms', 'tl', 'ru', 'uk', 'bg', 'el', 'ar', 'he', 'fa', 'hi', 'bn',
      'ta', 'th', 'ja', 'ko', 'zh', 'zh-tw', 'yue',
    ])
    .default('auto'),

  // Compose preview: translate what *you* type before you send it.
  // Source language is auto-detected; output goes to composeTargetLang.
  // Runs through the same DeepL-first cloud chain as incoming translation.
  composeEnabled: z.boolean().default(true),
  // 'auto' = write in the *channel's* language, detected from Kick's API
  // (livestream.lang_iso). No manual language picking. An explicit code overrides it.
  composeTargetLang: langSetting,
  // 'insert' drops the translation into the chat box (you press Enter); 'copy'
  // puts it on the clipboard instead (safe fallback if Kick's editor rejects writes).
  composeInsertMode: z.enum(['insert', 'copy']).default('insert'),
  // Which key swaps what you typed for its translation.
  //
  // Tab is the gesture people already have for "accept the suggestion", and it
  // is the one asked for. It is also the key that moves focus, so it is taken
  // ONLY while the preview is on screen, never on an empty box, and Shift+Tab
  // is always left alone so walking backwards out of the composer still works.
  // Escape hides the preview and hands Tab straight back.
  //
  // 'ctrl-enter' is for a reader who navigates by keyboard and wants Tab to
  // stay navigation whatever is on screen. Ctrl/Cmd+Enter keeps working in
  // both modes; this setting only decides whether Tab joins it.
  composeInsertKey: z.enum(['tab-and-enter', 'ctrl-enter']).default('tab-and-enter'),

  // Languages pinned on the chip that sits in Kick's message box, most recent
  // first. Empty by default: the chip then opens straight onto the full list,
  // and the first language picked becomes the first favourite. No configuration
  // step, and no list that reorders itself under the pointer between two clicks.
  favoriteLangs: z
    .array(z.string())
    .default([])
    .transform((v) => [...new Set(v.map(normalizeLang))].filter((c) => isSupportedLang(c)).slice(0, FAVORITE_LANGS_MAX)),
  // The chip is anchored in the message box on purpose: changing the language
  // you write in must never mean travelling to the top of the chat.
  showComposerChip: z.boolean().default(true),
});


export type Settings = z.infer<typeof SettingsSchema>;

const DEFAULTS: Settings = SettingsSchema.parse({});

export function defaultSettings(): Settings {
  return { ...DEFAULTS, providerOrder: [...DEFAULTS.providerOrder] };
}

/** What never leaves this device, and where storage.local keeps it. */
const LOCAL_ONLY = [
  ['deeplApiKey', STORAGE_KEY_DEEPL_KEY],
  ['myMemoryEmail', STORAGE_KEY_MYMEMORY_EMAIL],
] as const;

/**
 * The synced blob never carries the DeepL key nor the MyMemory contact email.
 *
 * Every reader takes them off the Settings object, so they are put back on load
 * and taken off again on every write. Keeping the fields in the schema means no
 * consumer, and no part of the options UI, has to know where they actually live.
 */
export function withoutKey(s: Settings): Settings {
  return { ...s, deeplApiKey: '', myMemoryEmail: '' };
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** What this build can read of one stored setting, or nothing. */
function readField(key: string, value: unknown): unknown {
  if (!Object.hasOwn(SettingsSchema.shape, key)) return undefined;
  const reads = (v: unknown): boolean => SettingsSchema.shape[key as keyof Settings].safeParse(v).success;
  let kept = value;
  if (!reads(value)) {
    if (Array.isArray(value)) kept = value.filter((entry) => reads([entry]));
    else if (isRecord(value)) kept = Object.fromEntries(Object.entries(value).filter(([k, v]) => reads({ [k]: v })));
    // Only unknown engines: an empty chain would stop every translation, so the default stays.
    if (key === 'providerOrder' && Array.isArray(kept) && kept.length === 0) return undefined;
  }
  return reads(kept) ? kept : undefined;
}

/**
 * A stored record, without what this build cannot read: a newer version on another
 * synced device writes values unknown here. Refusing the whole record showed the defaults,
 * and the next save wrote them over everything, on every device. A list or a map loses
 * the entries that cannot be read, never the others.
 */
function readStored(candidate: unknown): Settings | undefined {
  const parsed = SettingsSchema.safeParse(candidate);
  if (parsed.success) return parsed.data;
  if (!isRecord(candidate)) return undefined;
  const readable = Object.entries(candidate).flatMap(([key, value]: [string, unknown]) => {
    const kept = readField(key, value);
    return kept === undefined ? [] : [[key, kept] as const];
  });
  return SettingsSchema.parse(Object.fromEntries(readable));
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/**
 * What a write puts in sync over `stored`: these settings, and as it was, whatever this build
 * could not read there. Written as the default it was read as, a choice made on a newer version
 * was lost on every device. Only a setting in `changed` is replaced.
 */
function forSync(s: Settings, stored: unknown, changed: readonly string[]): Record<string, unknown> {
  const next = withoutKey(s);
  const read: Record<string, unknown> | undefined = readStored(stored);
  if (!read || !isRecord(stored)) return next;
  const local: string[] = LOCAL_ONLY.map(([field]) => field);
  const unread = Object.entries(stored).filter(
    ([key, value]) => !changed.includes(key) && !local.includes(key) && !same(value, read[key]),
  );
  return { ...next, ...Object.fromEntries(unread) };
}

/** The mark is the one field a load sets itself: a damaged one is replaced, or the move would run on every load. */
const LOAD_SETS = ['engineModeMoved'] as const;

const ENGINE_MOVED_KEY = 'kt.engineMoved.v1';
const LINGVA_CLEANED_KEY = 'kt.lingvaCleaned.v1';

export async function loadSettings(): Promise<Settings> {
  const [synced, ...local] = await Promise.all([
    chrome.storage.sync.get(STORAGE_KEY_SETTINGS),
    ...LOCAL_ONLY.map(([, key]) => chrome.storage.local.get(key)),
  ]);
  const candidate = synced[STORAGE_KEY_SETTINGS];
  const stored = candidate ? readStored(candidate) : undefined;
  let base = stored ?? defaultSettings();

  // Migration from a build that synced the key or the email. Land them locally BEFORE
  // any write below clears them from sync (each one writes withoutKey): if the local
  // write fails, sync still holds the only copy and the next load retries; if the
  // clear fails, they are briefly in both places and the next load finishes the job.
  // Neither order of failure loses them.
  // Anything else there than what the field accepts would make every later save fail.
  const held = LOCAL_ONLY.map(([field, key], i) => {
    const read = SettingsSchema.shape[field].safeParse(local[i]?.[key]);
    return read.success ? read.data : '';
  });
  let moved = false;
  for (const [i, [field, key]] of LOCAL_ONLY.entries()) {
    if (!base[field]) continue;
    // With spaces around it, it never stopped a load: it does not start now.
    moved ||= isRecord(candidate) && candidate[field] === base[field];
    if (base[field] !== held[i]) await chrome.storage.local.set({ [key]: base[field] });
    held[i] = base[field];
  }

  // local-first was the default until this change and saving any setting wrote it
  // down, so a stored value says nothing about whether the reader picked it. Moved
  // once, so picking it afterwards holds. A failed write retries on the next load.
  //
  // A device still on the previous version saves the blob through its older schema, which drops
  // the flag: this device would then move a deliberate local-first again. So it keeps its own
  // marker in storage.local, and runs once per install whatever sync says.
  if (stored && (candidate as { engineModeMoved?: unknown }).engineModeMoved !== true) {
    const moved = (await chrome.storage.local.get(ENGINE_MOVED_KEY))[ENGINE_MOVED_KEY] === true;
    if (!moved && base.engineMode === 'local-first') base = { ...base, engineMode: 'cloud-first' };
    const saved = await chrome.storage.sync
      .set({ [STORAGE_KEY_SETTINGS]: forSync(base, candidate, LOAD_SETS) })
      .then(() => true, () => false);
    if (saved && !moved) await chrome.storage.local.set({ [ENGINE_MOVED_KEY]: true }).catch(() => undefined);
  }

  // Drop the retired default Lingva entry once from installs still holding the old
  // exact default chain without a custom Lingva server; anyone who adds Lingva back keeps it.
  if (
    stored &&
    !base.lingvaInstance &&
    base.providerOrder.length === 3 &&
    // As stored: a longer chain with an engine unknown here is not the old default.
    (candidate as { providerOrder?: unknown[] }).providerOrder?.length === 3 &&
    base.providerOrder[0] === 'google' &&
    base.providerOrder[1] === 'mymemory' &&
    base.providerOrder[2] === 'lingva'
  ) {
    const cleaned = (await chrome.storage.local.get(LINGVA_CLEANED_KEY))[LINGVA_CLEANED_KEY] === true;
    if (!cleaned) {
      base = { ...base, providerOrder: ['google', 'mymemory'] };
      const saved = await chrome.storage.sync
        .set({ [STORAGE_KEY_SETTINGS]: forSync(base, candidate, LOAD_SETS) })
        .then(() => true, () => false);
      if (saved) await chrome.storage.local.set({ [LINGVA_CLEANED_KEY]: true }).catch(() => undefined);
    }
  }

  // "On-device only" with on-device switched off skipped every line. The mode is
  // the stronger promise (no network), so the switch follows it; the options
  // page no longer lets the pair be made. No flag: the pair is never valid.
  if (base.engineMode === 'local-only' && !base.localEnabled) {
    base = { ...base, localEnabled: true };
    await chrome.storage.sync.set({ [STORAGE_KEY_SETTINGS]: forSync(base, candidate, LOAD_SETS) }).catch(() => undefined);
  }

  const full = { ...base };
  for (const [i, [field]] of LOCAL_ONLY.entries()) full[field] = held[i] ?? '';
  // As stored, not as read: one this build cannot read is still a key or an address that would stay in sync.
  if (isRecord(candidate) && LOCAL_ONLY.some(([field]) => (candidate[field] ?? '') !== '')) {
    // Read again: only these fields are taken off, so a change saved since this load began stays.
    const now: unknown = (await chrome.storage.sync.get(STORAGE_KEY_SETTINGS))[STORAGE_KEY_SETTINGS];
    const off = LOCAL_ONLY.filter(([field]) => isRecord(now) && same(now[field], candidate[field])).map(([field]) => [field, '']);
    if (off.length > 0) {
      const cleared = chrome.storage.sync.set({ [STORAGE_KEY_SETTINGS]: { ...(now as object), ...Object.fromEntries(off) } });
      await (moved ? cleared : cleared.catch(() => undefined));
    }
  }
  return full;
}

/**
 * One write at a time. A save reads the settings, changes them and writes them all back: two at
 * once (the options page and a chat tab, both through the worker) and the second undid the first.
 */
let writing: Promise<unknown> = Promise.resolve();
function inTurn<T>(job: () => Promise<T>): Promise<T> {
  const mine = writing.then(job);
  writing = mine.catch(() => undefined);
  return mine;
}

/** `pause` is applied to the list as it is at its turn: two tabs sending whole lists undid each other. */
export function saveSettings(patch: Partial<Settings>, pause?: ChannelPause): Promise<Settings> {
  return inTurn(() => writePatch(patch, pause));
}

async function writePatch(asked: Partial<Settings>, pause?: ChannelPause): Promise<Settings> {
  const current = await loadSettings();
  const patch = pause ? { ...asked, pausedChannels: withPause(current.pausedChannels, pause) } : asked;
  const stored = (await chrome.storage.sync.get(STORAGE_KEY_SETTINGS))[STORAGE_KEY_SETTINGS];
  const next = SettingsSchema.parse({ ...current, ...patch });
  for (const [field, key] of LOCAL_ONLY) {
    if (patch[field] !== undefined) await chrome.storage.local.set({ [key]: next[field] });
  }
  await chrome.storage.sync.set({ [STORAGE_KEY_SETTINGS]: forSync(next, stored, Object.keys(patch)) });
  return next;
}

/** Overwrite all settings with defaults (used by the "Reset" button). */
export function resetSettings(): Promise<Settings> {
  return inTurn(writeDefaults);
}

async function writeDefaults(): Promise<Settings> {
  const fresh = defaultSettings();
  // A reset that left the key or the email behind would be a reset the user cannot see.
  for (const [, key] of LOCAL_ONLY) await chrome.storage.local.remove(key);
  await chrome.storage.sync.set({ [STORAGE_KEY_SETTINGS]: fresh });
  return fresh;
}

/**
 * What stays this device's own across an export and an import: the key, the
 * server and the e-mail address that decide where text and identity go, the
 * consent to usage statistics, and the record of which channels were watched.
 */
const DEVICE_KEYS = [
  'deeplApiKey',
  'lingvaInstance',
  'myMemoryEmail',
  'usageStats',
  'usageStatsAsked',
  'pausedChannels',
  'channelLangs',
] as const satisfies readonly (keyof Settings)[];

/**
 * Export the settings as a JSON string (for backup / transfer). These files get
 * shared, to ask for help or to pass settings on, so the device's own values
 * (see DEVICE_KEYS) are blanked. The lists the reader wrote on purpose (blocked
 * words and users, allowed and blocked channels, glossary) stay: they are the
 * settings someone transfers.
 */
export async function exportSettings(): Promise<string> {
  const s = await loadSettings();
  const blank = defaultSettings();
  return JSON.stringify({ ...s, ...Object.fromEntries(DEVICE_KEYS.map((k) => [k, blank[k]])) }, null, 2);
}

/**
 * The settings a file holds in a form this build cannot read. Not an accent: the Kick and Twitch extensions do
 * not offer the same ones, and a colour missing here gives the site's own.
 */
function unreadable(raw: unknown): (keyof Settings)[] {
  if (!isRecord(raw)) return [];
  return (Object.keys(SettingsSchema.shape) as (keyof Settings)[]).filter(
    (k) => Object.hasOwn(raw, k) && readField(k, raw[k]) === undefined && !(k === 'accent' && typeof raw[k] === 'string'),
  );
}

/** In every file a published version ever exported. Other programs write a "targetLang" or an "enabled" too: one name proves nothing. */
const BACKUP_KEYS = ['targetLang', 'displayStyle', 'providerOrder', 'composeInsertMode'];

/**
 * Parse + validate a settings backup. Throws when the payload is unusable.
 * Missing fields fall back to defaults and unknown ones are dropped, so a file
 * exported by an older or newer build still imports cleanly.
 */
export function parseSettingsJson(json: string): Settings {
  const raw: unknown = JSON.parse(json);
  const known = isRecord(raw) ? Object.keys(raw).filter((k) => Object.hasOwn(SettingsSchema.shape, k)) : [];
  // Read as the storage is: one value unknown here must not cost the others. Nothing readable is no settings file.
  const ours = BACKUP_KEYS.every((k) => known.includes(k));
  const file = ours && unreadable(raw).length < known.length ? readStored(raw) : undefined;
  if (!file) throw new Error('Invalid settings JSON');
  // The old default engine, written down by every save, picked or not: moved here as loadSettings moves it.
  return file.engineMode === 'local-first' && !known.includes('engineModeMoved') ? { ...file, engineMode: 'cloud-first' } : file;
}

/**
 * Import settings from a JSON string. Returns the settings now in force.
 *
 * DEVICE_KEYS stay this device's own, whatever the file says. A file someone else
 * wrote would otherwise send every chat line to their Lingva server, put their
 * DeepL account behind every request, switch on the usage statistics without the
 * question being asked, or set the e-mail MyMemory receives, and nothing on screen
 * would say so. A key in an old backup is ignored for the same reason.
 */
export async function importSettings(json: string): Promise<Settings> {
  const file = parseSettingsJson(json);
  const current = await loadSettings();
  // Unknown here, a value is no reason to change this device's own: "on-device only" must not turn into the default engine.
  const next = {
    ...file,
    ...Object.fromEntries([...unreadable(JSON.parse(json)), ...DEVICE_KEYS].map((k) => [k, current[k]])),
  } as Settings;
  const stored = (await chrome.storage.sync.get(STORAGE_KEY_SETTINGS))[STORAGE_KEY_SETTINGS];
  const changed = (Object.keys(next) as (keyof Settings)[]).filter((k) => !same(next[k], current[k]));
  await chrome.storage.sync.set({ [STORAGE_KEY_SETTINGS]: forSync(next, stored, changed) });
  return next;
}

/**
 * Keep storage out of the content scripts' reach.
 *
 * They run in the least trusted context the extension has, and by default they read
 * and write storage.local and storage.sync directly: the DeepL key, and the settings
 * blob whose lingvaInstance decides where chat text is sent, bypassing every check the
 * worker makes on a page's messages. Trusted contexts only, set at each worker start.
 * Firefox has no such control: there the content script keeps what it always had.
 */
export function restrictStorageAccess(): void {
  // Metrics builds only (a constant false in a release): the content-side metrics sink and its
  // bridge write storage.local from the page's world, and the lock would drop that data.
  if (__KT_METRICS__) return;
  const refused = (err: unknown): void =>
    // Without this line nobody would know the protection is absent.
    console.warn('[YouTubeChatTranslator] storage access level refused, content scripts keep storage access', err);
  for (const area of [chrome.storage.local, chrome.storage.sync]) {
    try {
      void Promise.resolve(area.setAccessLevel?.({ accessLevel: 'TRUSTED_CONTEXTS' })).catch(refused);
    } catch (err: unknown) {
      refused(err);
    }
  }
}

export function watchSettings(cb: (next: Settings) => void): () => void {
  /**
   * Settings now live in two areas, so the callback re-reads instead of parsing
   * the change payload. Handing over `change.newValue` would deliver a Settings
   * whose deeplApiKey is always empty, and DeepL would drop out of the chain on
   * the next unrelated setting change until the page was reloaded.
   */
  const handler = (
    changes: { [key: string]: chrome.storage.StorageChange },
    area: chrome.storage.AreaName,
  ): void => {
    const touched =
      (area === 'sync' && changes[STORAGE_KEY_SETTINGS] !== undefined) ||
      (area === 'local' && LOCAL_ONLY.some(([, key]) => changes[key] !== undefined));
    if (!touched) return;
    void loadSettings().then(cb).catch(() => undefined);
  };
  chrome.storage.onChanged.addListener(handler);
  return () => chrome.storage.onChanged.removeListener(handler);
}
