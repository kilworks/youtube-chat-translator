/**
 * UI internationalization for the popup + options page.
 *
 * Strategy: the English string IS the lookup key (gettext-style). Components keep
 * readable English in the JSX via `t('Cloud engines')`; `i18n.messages.ts` loads,
 * per non-English locale, the catalog that maps that English string. English
 * needs no catalog (the key is the message), and any missing translation falls back
 * to the English key — so the UI is never blank.
 */
import { UI_LOADERS, type UiCatalog } from './i18n.messages';
import { matchUiLocale } from './uiLocaleMatch';

/**
 * Every language the extension translates into is also an interface language.
 * `pt` is Brazilian Portuguese (it was the only Portuguese for years, and a
 * saved `uiLang: 'pt'` keeps meaning it); `pt-pt` is European.
 */
export const UI_LOCALES = [
  'en', 'fr', 'es', 'pt', 'pt-pt', 'de', 'it', 'nl', 'pl', 'sv', 'no', 'da', 'fi', 'cs', 'sk', 'sl', 'hu', 'ro',
  'ca', 'et', 'lt', 'lv', 'tr', 'vi', 'id', 'ms', 'tl', 'ru', 'uk', 'bg', 'el', 'ar', 'he', 'fa', 'hi', 'bn',
  'ta', 'th', 'ja', 'ko', 'zh', 'zh-tw', 'yue',
] as const;
export type UiLocale = (typeof UI_LOCALES)[number];

/** Native names for the language picker. */
export const UI_LOCALE_NAMES: Record<UiLocale, string> = {
  en: 'English',
  fr: 'Français',
  es: 'Español',
  pt: 'Português (Brasil)',
  'pt-pt': 'Português (Portugal)',
  de: 'Deutsch',
  it: 'Italiano',
  nl: 'Nederlands',
  pl: 'Polski',
  sv: 'Svenska',
  no: 'Norsk',
  da: 'Dansk',
  fi: 'Suomi',
  cs: 'Čeština',
  sk: 'Slovenčina',
  sl: 'Slovenščina',
  hu: 'Magyar',
  ro: 'Română',
  ca: 'Català',
  et: 'Eesti',
  lt: 'Lietuvių',
  lv: 'Latviešu',
  tr: 'Türkçe',
  vi: 'Tiếng Việt',
  id: 'Bahasa Indonesia',
  ms: 'Bahasa Melayu',
  tl: 'Filipino',
  ru: 'Русский',
  uk: 'Українська',
  bg: 'Български',
  el: 'Ελληνικά',
  ar: 'العربية',
  he: 'עברית',
  fa: 'فارسی',
  hi: 'हिन्दी',
  bn: 'বাংলা',
  ta: 'தமிழ்',
  th: 'ไทย',
  ja: '日本語',
  ko: '한국어',
  zh: '简体中文',
  'zh-tw': '繁體中文',
  yue: '粵語',
};

const RTL_LOCALES = new Set<UiLocale>(['ar', 'he', 'fa']);
export function isRtlLocale(locale: UiLocale): boolean {
  return RTL_LOCALES.has(locale);
}

function isUiLocale(v: string): v is UiLocale {
  return (UI_LOCALES as readonly string[]).includes(v);
}

/**
 * Pick the closest supported UI locale from the browser's language list.
 * Reliable + standard (navigator.language); falls back to English.
 */
export function detectUiLocale(): UiLocale {
  const list =
    typeof navigator !== 'undefined'
      ? (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language])
      : [];
  return (matchUiLocale(list, isUiLocale) as UiLocale | undefined) ?? 'en';
}

/** Resolve the `uiLang` setting ('auto' or an explicit locale) to a concrete locale. */
export function resolveUiLocale(setting: string | undefined): UiLocale {
  if (!setting || setting === 'auto') return detectUiLocale();
  return isUiLocale(setting) ? setting : 'en';
}

/**
 * A count and a day written the way the interface's language writes them. `toLocaleString()` alone follows the
 * browser: "48,213" in a French page is 48 and a bit. Digits and calendar stay the page's own, as in its percentages.
 */
export function localNumber(n: number, uiLang: string | undefined): string {
  return n.toLocaleString(resolveUiLocale(uiLang), { numberingSystem: 'latn' });
}
export function localDay(day: string, uiLang: string | undefined): string {
  const how = { day: '2-digit', month: '2-digit', timeZone: 'UTC', calendar: 'gregory', numberingSystem: 'latn' } as const;
  return new Date(`${day}T00:00:00Z`).toLocaleDateString(resolveUiLocale(uiLang), how);
}

export type TFunc = (key: string) => string;

const loaded: Partial<Record<UiLocale, UiCatalog>> = {};

/** Fetch one locale's catalogue. Pages await it before they render in that locale. */
export async function loadUiMessages(locale: UiLocale): Promise<void> {
  if (locale === 'en' || loaded[locale]) return;
  loaded[locale] = await UI_LOADERS[locale]();
}

/**
 * Build a translate function bound to one locale. English returns the key
 * verbatim, and so does any locale whose catalogue has not loaded yet: the
 * table is read at each call, so a t() made early translates once it lands.
 */
export function makeT(locale: UiLocale): TFunc {
  if (locale === 'en') return (key) => key;
  return (key) => loaded[locale]?.[key] ?? key;
}
