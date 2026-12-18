import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import { UI_LOCALES } from './i18n';

/** The two lines that name the sister extension, the only place another platform belongs. */
const SISTER = ['Also for Twitch', 'The same translator, for Twitch chat, by the same author:'];
const OTHERS = /twitch|\bkick\b|7tv|bttv|\bffz\b|\bslate\b|douyin|bilibili|\u6296\u97f3|\u54d4\u54e9/i;

const keys = JSON.parse(readFileSync('src/shared/i18n/keys.json', 'utf8')) as string[];
const catalogues = import.meta.glob<Record<string, Record<string, string>>>('./i18n/*.ts', { eager: true });

// The tree came from the sister builds: a leftover tells the reader to open the wrong site.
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
    expect(m.extDescription!.message).toMatch(/YouTube/);
  }
  const en = JSON.parse(readFileSync('public/_locales/en/messages.json', 'utf8')) as Record<string, { message: string }>;
  expect(en.extDescription!.message).not.toMatch(/reply/);
});
