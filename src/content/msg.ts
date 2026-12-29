import { CHAT_LOCALES } from './i18n/codes';
import { setUiLocale, uiLocale } from '~/shared/languages';
import { matchUiLocale } from '~/shared/uiLocaleMatch';

/**
 * A string from the chat's own catalogue.
 *
 * This used to be chrome.i18n over `public/_locales`. That reads the BROWSER's
 * language and MV3 offers no way to ask it for another, so `uiLang` -- a
 * setting with eleven values, sitting in the options page -- moved the popup
 * and the options page and left the chat in whatever language the browser
 * happened to be in. Someone on an English browser who set the interface to
 * Japanese read Japanese settings about an English chat.
 *
 * The catalogue is compiled in instead, and keyed on the setting.
 *
 * English is not in it. It is the `fallback` argument at every call site, which
 * keeps the English text where the code that uses it is, and
 * msg.coverage.test.ts holds every call and its catalogue entry to each other.
 */

const SUPPORTED = new Set<string>(['en', ...CHAT_LOCALES]);

/** The catalogue in force. Undefined means English, which needs no table. */
let table: Record<string, string> | undefined;
/** The language the catalogue is in: the one chosen since may not have come yet. */
let tableLang = 'en';

/**
 * The locale the chat should speak.
 *
 * Deliberately NOT `resolveUiLocale` from `~/shared/i18n`, which does the same
 * job for the popup: that module imports UI_MESSAGES, and pulling it in here
 * would drag the interface catalogue -- 128KB of it -- into a content script
 * that is injected into every Kick page. `nozod.test.ts` guards the same bundle
 * against zod for the same reason.
 */
function resolve(uiLang: string | undefined): string {
  if (uiLang && uiLang !== 'auto' && SUPPORTED.has(uiLang)) return uiLang;
  const list =
    typeof navigator !== 'undefined'
      ? navigator.languages?.length
        ? navigator.languages
        : [navigator.language]
      : [];
  return matchUiLocale(list, (v) => SUPPORTED.has(v)) ?? 'en';
}

/**
 * Point the chat at a language. Returns the one it settled on.
 *
 * Also sets the locale the language NAMES resolve against: the chip's menu runs
 * `Intl.DisplayNames` and `Intl.Collator`, and both were asking chrome.i18n
 * too, so the menu could be sorted and named in one language while the labels
 * around it spoke another.
 */
export function setContentLocale(uiLang: string | undefined): string {
  const locale = resolve(uiLang);
  // The table itself comes from the worker (loadChatTable), not the bundle.
  // Until it lands the chat speaks English, which is the fallback anyway.
  if (locale === 'en') table = undefined;
  setUiLocale(locale);
  return locale;
}

/** Install the catalogue for the locale setContentLocale chose. */
export function setChatTable(t: Record<string, string> | undefined): void {
  table = t;
  tableLang = uiLocale().replace('_', '-');
}

/**
 * The direction of the sentences above, for the boxes we add to a page that runs left to right.
 * Not `dir="auto"`: a notice that starts with the extension's Latin name would read as left to right.
 */
export function chatDir(): 'rtl' | 'ltr' {
  return /^(ar|he|fa)\b/.test(uiLocale()) ? 'rtl' : 'ltr';
}

/**
 * The language of the sentences above, for the same boxes: the page says it is in its own. A Japanese notice
 * read as English takes the Chinese shape of its characters and the English voice of a screen reader.
 */
export function chatLang(): string {
  return table ? tableLang : 'en';
}

export function msg(key: string, fallback: string, subs?: string[]): string {
  const text = table?.[key] ?? fallback;
  if (!subs?.length) return text;
  // Filled in the order the placeholders appear, catalogue entry and fallback
  // alike. One code path for both, so a message that reads correctly in English
  // cannot come out with its substitutions in another order somewhere else.
  let i = 0;
  return text.replace(/\$[A-Za-z][A-Za-z0-9_]*\$/g, () => subs[i++] ?? '');
}
