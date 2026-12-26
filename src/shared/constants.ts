export const EXT_NAME = 'Chat Translator for YouTube';
export const EXT_PREFIX = '[YouTubeChatTranslator]';

/**
 * The tabs a chat can be in. The content script matches the chat documents only, but in the
 * watch page the chat is an iframe: the tab's own address is the watch page's.
 */
export const YOUTUBE_TABS = ['https://www.youtube.com/*'];

export const PROVIDER_ENDPOINTS = {
  google: 'https://translate.googleapis.com/translate_a/single',
  deeplFree: 'https://api-free.deepl.com/v2/translate',
  deeplPro: 'https://api.deepl.com/v2/translate',
  myMemory: 'https://api.mymemory.translated.net/get',
} as const;

// Public Lingva instances are no longer shipped by default (lingva.lunar.icu TLS expired).
// Lingva runs only when the reader configures their own https:// server URL.
export const LINGVA_POOL: readonly string[] = [];

// The same host's multi-line endpoint: repeated `q` fields, one answer per line.
export const GOOGLE_MULTI_ENDPOINT = 'https://translate.googleapis.com/translate_a/t';

// Google web-endpoint client params; rotating helps avoid per-(IP,client) throttling.
export const GOOGLE_CLIENTS = ['gtx', 'dict-chrome-ex'];

/**
 * A quelle cadence l'URL est relue pour voir un changement de chaine.
 *
 * Un script de contenu ne peut pas intercepter le `pushState` du site : il vit
 * dans un monde isole et son `history` est un autre objet. Mesure depuis le
 * monde principal, `history.pushState` y est natif malgre le patch. Relire
 * `location.pathname` ne depend d'aucun monde et marche pareil sur Firefox, qui
 * n'a pas d'API de navigation. Le comparateur sort sur un slug inchange, donc le
 * prix est une comparaison de chaines deux fois par seconde.
 */
export const ROUTE_POLL_MS = 500;

// Coalescing window: short enough to keep latency low on quiet chats; busy chats
// hit BATCH_MAX_ITEMS well before this elapses, so batching is preserved.
export const BATCH_WINDOW_MS = 180;
/**
 * The floor the coalescer drops to when holding a line collects nothing.
 *
 * A window earns its latency only if another line arrives during it, and
 * expected arrivals are rate x window: 180ms needs about 5.5 lines a second.
 * Measured on an ordinary channel, 40 translations in 90 seconds, the window
 * was 186ms of a 217ms median while 24 of 27 dispatches carried one message.
 * Small enough to still absorb a genuine burst arriving together, short enough
 * that nobody waits on an empty room.
 */
export const MIN_BATCH_WINDOW_MS = 40;
/** Fast chat: batching pays for itself, so hold longer and send fewer calls. */
export const MAX_BATCH_WINDOW_MS = 300;
export const BATCH_MAX_ITEMS = 40; // flush size, aligned with DeepL's batch cap (fewer requests)

/**
 * How long one provider attempt may take: a call that never settles otherwise
 * holds its flush, and every row waiting on it, until the network gives up.
 * The per-line clock starts when that line's call starts, not when it is
 * queued: a 40-line fallback at concurrency 4 outlasts any deadline shared by
 * the group.
 * shortcut: starting values, revisit with provider latencies read on a real fast chat.
 */
export const PROVIDER_ITEM_DEADLINE_MS = 8_000;
export const PROVIDER_BATCH_DEADLINE_MS = 12_000;
/**
 * How long a chat line waits on the worker before it shows the failure and its
 * retry button. Deliberately shorter than a chain that meets two hung engines
 * (12 s a batch each): past 20 s a chat line is gone from a fast chat anyway.
 * The worker keeps going and caches what it gets; the page drops that late
 * answer and never writes it over the error.
 * shortcut: starting value, revisit with the chain latencies read on a real fast chat.
 */
export const CLOUD_ANSWER_DEADLINE_MS = 20_000;

// DeepL usage endpoints (quota display in the popup).
export const DEEPL_USAGE_FREE = 'https://api-free.deepl.com/v2/usage';
export const DEEPL_USAGE_PRO = 'https://api.deepl.com/v2/usage';

/** The key is saved at every character: DeepL is tried again with a new one this long after the last. */
export const DEEPL_KEY_SETTLE_MS = 1_000;

export const CACHE_DB = 'kt-cache';
export const CACHE_STORE = 'translations';

export const MIN_TEXT_LENGTH = 2;
export const MAX_TEXT_LENGTH = 800;

export const KEEPALIVE_INTERVAL_SEC = 25;

export const STORAGE_KEY_SETTINGS = 'kt.settings.v2';
/**
 * The DeepL key, kept OUT of the synced settings blob and on this device only.
 *
 * chrome.storage.sync replicates to Google and to every Chrome signed into the
 * same account. That is right for preferences and wrong for a credential: a key
 * typed on one machine would land on every other one, including shared or work
 * profiles the user never meant to give it to. storage.local stays put.
 */
export const STORAGE_KEY_DEEPL_KEY = 'kt.deeplKey.v1';
export const STORAGE_KEY_MYMEMORY_EMAIL = 'kt.myMemoryEmail.v1';
export const STORAGE_KEY_STATS = 'kt.stats.v1';
export const STORAGE_KEY_UPDATE = 'kt.update.v1';
/** The day being counted for the opt-in usage statistics (shared/usage.ts). */
export const STORAGE_KEY_USAGE = 'kt.usage.v1';

// GA4 Measurement Protocol, for the opt-in daily usage event. Both ship inside
// the bundle whatever is done, which is how the Measurement Protocol works: the
// secret only lets someone ADD events to this stream, it reads nothing. Empty
// means nothing is ever sent.
// No property yet for this product : empty until one exists.
export const GA_MEASUREMENT_ID = '';
export const GA_API_SECRET = '';
export const GA_ENDPOINT = 'https://www.google-analytics.com/mp/collect';

// Self-update check: compare the installed version to the latest GitHub release of THIS
// product. It was the
// Kick repository, copied with the tree: Kick's releases would have been announced here.
export const GITHUB_REPO = 'kilworks/youtube-chat-translator';
/**
 * The listing's id on the Chrome Web Store.
 *
 * The store assigns it and it never changes for a listing, so comparing it to
 * `chrome.runtime.id` tells a store install from a zip without asking for the
 * `management` permission, which would send the listing back through a longer
 * review for a single boolean.
 *
 * It held the Kick listing's id once, which would have sent the update notice to Kick's page.
 * This item was created on 2026-12-18; a sister's id would send people to the sister's page.
 */
export const CHROME_STORE_ID = 'fmalmjidgfikhcmgkcoicfgeopcnabhp' as string | null;

/** The Firefox build's id, fixed in manifest.config.ts: every AMO install carries it. */
export const FIREFOX_ADDON_ID = 'youtube-translator@pkkls.dev';
/**
 * Where the update notice sends a zip install: the store copy updates itself from then on.
 * Before the listing exists, this product's own releases.
 */
export const CHROME_STORE_URL = CHROME_STORE_ID
  ? `https://chromewebstore.google.com/detail/${CHROME_STORE_ID}`
  : `https://github.com/${GITHUB_REPO}/releases/latest`;

/** Permanent invite to the Discord server shared with Kick Chat Translator, lands in #welcome. */
export const DISCORD_URL = 'https://discord.gg/z4sBDKKFuc';
/** Same server, landing in #translation-reports and in #help: the two invites of the Twitch extension. */
export const DISCORD_REPORT_URL = 'https://discord.gg/DYcmn6REv3';
export const DISCORD_BUG_URL = 'https://discord.gg/GPMqmmVnWb';

/** The sister extension, the same translator for Twitch chat: named in the About tab. */
export const TWITCH_EXTENSION_URLS = {
  chrome: 'https://chromewebstore.google.com/detail/twitch-chat-translator/cbfmiinjkceibkpdodaegnmpbeiempib',
  firefox: 'https://addons.mozilla.org/firefox/addon/twitch-chat-translator-pkkls/',
} as const;

export const GITHUB_LATEST_RELEASE_API = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
export const UPDATE_CHECK_TTL_MS = 6 * 60 * 60_000; // 6h

/** How many languages the composer chip keeps pinned. Four fits 340px; five does not. */
export const FAVORITE_LANGS_MAX = 4;

/**
 * Combien de chaines gardent leur langue.
 *
 * chrome.storage.sync plafonne a 8 Ko par cle. Une entree pese un slug plus un
 * code, une quarantaine d'octets ; cinquante en font deux mille, ce qui laisse
 * la place au reste des reglages dans la meme cle. Au-dela, la plus ancienne
 * part : quelqu'un qui suit cinquante chaines ne se souvient de toute facon
 * plus de ce qu'il avait choisi sur la premiere.
 */
export const CHANNEL_LANG_MAX = 50;

/**
 * Combien de chaines peuvent rester en pause en meme temps.
 *
 * La pause du bandeau eteignait `enabled`, qui est global : mettre en pause sur
 * une chaine eteignait le produit sur toutes les autres, dans tous les onglets,
 * et durablement, alors que le bouton se lit comme "silence CETTE chaine". La
 * liste est bornee pour la meme raison que les favoris : elle vit dans
 * `storage.sync`, dont le quota par cle est petit.
 */
export const PAUSED_CHANNELS_MAX = 50;
