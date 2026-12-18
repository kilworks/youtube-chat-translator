import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import { UI_LOCALES } from './i18n';

/** The two lines that name the sister extension, the only place another platform belongs. */
const SISTER = ['Also for Twitch', 'The same translator, for Twitch chat, by the same author:'];
const CHINESE = ['zh', 'zh-tw', 'yue'];
const OTHERS = /twitch|\bkick\b|7tv|bttv|\bffz\b|\bslate\b/i;

const keys = JSON.parse(readFileSync('src/shared/i18n/keys.json', 'utf8')) as string[];
const catalogues = import.meta.glob<Record<string, Record<string, string>>>('./i18n/*.ts', { eager: true });

// The tree came from the Twitch build: a leftover tells the reader to open the wrong site.
it('names no other platform in the interface, sister link apart', () => {
  expect(keys.filter((k) => OTHERS.test(k))).toEqual(SISTER);
  expect(Object.keys(catalogues)).toHaveLength(UI_LOCALES.length - 1);
  for (const [file, mod] of Object.entries(catalogues))
    for (const [key, value] of Object.entries(Object.values(mod)[0]!))
      if (!SISTER.includes(key)) expect(`${file} ${value}`).not.toMatch(OTHERS);
});

it('names no other platform in the browser listing, and promises no reply without an account', () => {
  for (const locale of readdirSync('public/_locales')) {
    const m = JSON.parse(readFileSync(`public/_locales/${locale}/messages.json`, 'utf8')) as Record<string, { message: string }>;
    expect(`${locale} ${m.extDescription!.message}`).not.toMatch(OTHERS);
    expect(m.extDescription!.message).toMatch(locale.startsWith('zh') ? /\u6296\u97f3/ : /YouTube/);
  }
  const en = JSON.parse(readFileSync('public/_locales/en/messages.json', 'utf8')) as Record<string, { message: string }>;
  expect(en.extDescription!.message).not.toMatch(/reply/);
});

it('calls the site by its Chinese name in Chinese', () => {
  for (const [file, mod] of Object.entries(catalogues)) {
    if (!CHINESE.some((c) => file === `./i18n/${c}.ts`)) continue;
    for (const value of Object.values(Object.values(mod)[0]!)) expect(value.replace(/Chat Translator for YouTube/g, '')).not.toMatch(/YouTube/);
  }
});
