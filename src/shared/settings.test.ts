import { describe, expect, it } from 'vitest';
import { MIN_TEXT_LENGTH } from './constants';
import { defaultSettings, parseSettingsJson, SettingsSchema } from './settings';

describe('SettingsSchema', () => {
  it('fills defaults for missing fields', () => {
    const s = SettingsSchema.parse({});
    expect(s.enabled).toBe(true);
    expect(s.targetLang).toBe('auto');
    expect(s.composeTargetLang).toBe('auto');
    expect(s.providerOrder).toEqual(['google', 'mymemory']);
  });

  it('defaults minTextLength to the previously hardcoded floor', () => {
    expect(SettingsSchema.parse({}).minTextLength).toBe(MIN_TEXT_LENGTH);
    // A record stored before the field existed must keep the old behaviour.
    expect(SettingsSchema.parse({ ignoreEnglish: false }).minTextLength).toBe(MIN_TEXT_LENGTH);
  });

  it('rejects an out-of-range minTextLength', () => {
    expect(SettingsSchema.safeParse({ minTextLength: 0 }).success).toBe(false);
    expect(SettingsSchema.safeParse({ minTextLength: 51 }).success).toBe(false);
    expect(SettingsSchema.safeParse({ minTextLength: 2.5 }).success).toBe(false);
  });

  it('keeps deleted messages only when the reader turns it on', () => {
    // Off for every install, old or new: the site took the line away.
    expect(SettingsSchema.parse({}).keepDeleted).toBe(false);
    expect(SettingsSchema.parse({ showOriginal: false }).keepDeleted).toBe(false);
  });

  it('rejects invalid lingva URL', () => {
    const result = SettingsSchema.safeParse({ lingvaInstance: 'not a url' });
    expect(result.success).toBe(false);
  });

  it('accepts empty lingvaInstance as default', () => {
    const result = SettingsSchema.safeParse({ lingvaInstance: '' });
    expect(result.success).toBe(true);
  });
});

describe('parseSettingsJson', () => {
  const { targetLang, displayStyle, providerOrder, composeInsertMode } = { ...defaultSettings(), targetLang: 'ja' };
  const older = { targetLang, displayStyle, providerOrder, composeInsertMode };

  it('round-trips an exported payload', () => {
    const source = { ...defaultSettings(), targetLang: 'fr', concurrency: 8 };
    const back = parseSettingsJson(JSON.stringify(source));
    expect(back.targetLang).toBe('fr');
    expect(back.concurrency).toBe(8);
  });

  it('fills defaults for a backup from an older build', () => {
    const parsed = parseSettingsJson(JSON.stringify(older));
    expect(parsed.targetLang).toBe('ja');
    expect(parsed.concurrency).toBe(defaultSettings().concurrency);
  });

  it('drops unknown fields from a newer build', () => {
    const parsed = parseSettingsJson(JSON.stringify({ ...older, futureOption: 42 }));
    expect(parsed.targetLang).toBe('ja');
    expect(parsed).not.toHaveProperty('futureOption');
  });

  it('throws on malformed JSON', () => {
    expect(() => parseSettingsJson('{ not json')).toThrow();
  });

  it('throws on a structurally invalid payload', () => {
    expect(() => parseSettingsJson(JSON.stringify({ lingvaInstance: 'not a url' }))).toThrow();
  });
});

describe('defaultSettings', () => {
  it('returns a fresh copy each time', () => {
    const a = defaultSettings();
    const b = defaultSettings();
    a.providerOrder.push('deepl');
    expect(b.providerOrder).not.toContain('deepl');
  });
});

describe('a language setting written another way', () => {
  it.each([['pt-BR', 'pt-br'], ['pt_BR', 'pt-br'], ['pt-PT', 'pt'], ['pt', 'pt'], ['es-419', 'es'], ['es-MX', 'es'], ['zh-CN', 'zh'], ['zh-TW', 'zh-tw'], ['zh-Hant', 'zh-tw'], ['FR', 'fr'], ['en-GB', 'en'], ['auto', 'auto'], ['klingon', 'auto']])(
    'keeps %s as %s',
    (typed, code) => {
      const s = SettingsSchema.parse({ targetLang: typed, composeTargetLang: typed });
      expect([s.targetLang, s.composeTargetLang]).toEqual([code, code]);
    },
  );
});

it('keeps the pinned languages of a file that writes them another way, each once', () => {
  expect(SettingsSchema.parse({ favoriteLangs: ['zh-CN', 'es-419', 'es', 'pt_BR', 'xx'] }).favoriteLangs).toEqual(['zh', 'es', 'pt-br']);
});
