import { describe, expect, it } from 'vitest';
import { CHAT_MESSAGES } from '~/content/i18n';
import { UI_LOCALES, type UiLocale } from './i18n';
import { UI_LOADERS } from './i18n.messages';

/**
 * One reader, one way of being spoken to.
 *
 * The strings added last came in as machine drafts and addressed the reader
 * formally in catalogues written informally, or the other way round: a French
 * page saying "tu" warned that "vos listes sont trop longues". Each pattern is
 * a form that only exists in the register its catalogue does not use, so a
 * match is the defect coming back, not a judgement call.
 */
const WRONG_REGISTER: Partial<Record<UiLocale, string>> = {
  de: 'Sie sie|Geben Sie|Kürzen Sie|Überprüfen Sie|Ihre Listen|Ihrer Sprache|Ihren eigenen',
  fr: 'vous|votre|vos|raccourcissez|vérifiez',
  es: 'usted|verifíquelo|introduzca',
  'pt-pt': 'você|encurte|introduza|insira|verifique',
  ro: 'dvs|introduceți|verificați|scurtați',
  ca: 'vostr[ea]s?|introduïu|comproveu|escurceu',
  nl: 'uw|u',
  cs: 'vaše|vašem|zadejte|zkraťte|zkontrolujte|chcete',
  sk: 'vaše|vašom|zadajte|skráťte|skontrolujte|chcete',
  hu: 'adjon|adja|rövidítse|ellenőrizze|megosztja',
  tr: 'listeleriniz|sizin|sunucunuzu|girin|kısaltın|edin',
  el: 'σας|εισαγάγετε|ελέγξτε|συντομεύστε',
  et: 'teie|sisestage|lühendage|kontrollige',
  lt: 'jūsų|įveskite|sutrumpinkite|patikrinkite',
  lv: 'jūsu|ievadiet|saīsiniet|pārbaudiet',
  id: 'kamu|\\p{L}+-mu|minimummu',
  zh: '您',
  'zh-tw': '您',
  yue: '您|的',
};

async function texts(locale: UiLocale): Promise<[string, string][]> {
  const ui = await UI_LOADERS[locale as Exclude<UiLocale, 'en'>]();
  return [...Object.entries(ui), ...Object.entries(CHAT_MESSAGES[locale]!)];
}

describe('each catalogue keeps to one register', () => {
  it.each(Object.entries(WRONG_REGISTER))('%s', async (locale, forms) => {
    // Chinese and Cantonese are written without spaces: a word has no edges there.
    const edges = /^(zh|yue)/.test(locale) ? forms : `(?<!\\p{L})(?:${forms})(?!\\p{L})`;
    const wrong = new RegExp(edges, locale === 'de' ? 'u' : 'iu');
    expect((await texts(locale as UiLocale)).filter(([, text]) => wrong.test(text))).toEqual([]);
  });
});

describe('texts that must agree with each other', () => {
  const locales = UI_LOCALES.filter((l) => l !== 'en');

  // The same question is asked in the popup and in the chat.
  it.each(locales)('%s says the same thing about statistics in the popup and in the chat', async (locale) => {
    const ui = await UI_LOADERS[locale as Exclude<UiLocale, 'en'>]();
    expect(CHAT_MESSAGES[locale]!.usageAskBody).toBe(
      // The chat catalogs, shared with the sister extensions, say "channel" where the popup says "live room" in Chinese.
      ui['Once a day, anonymous counts: engines used, errors, speed. Never your messages, names or channels.']?.replace(/直播间/, '频道').replace(/直播間/, '頻道'),
    );
  });

  it.each(locales)('%s leaves a space between https:// and the name of the server', async (locale) => {
    expect((await texts(locale)).filter(([, text]) => /https:\/\/\p{L}/u.test(text))).toEqual([]);
  });
});
