import { afterEach, describe, expect, it, vi } from 'vitest';
import { myMemoryProvider, toMyMemoryCode } from './mymemory';

describe('toMyMemoryCode', () => {
  it('autodetects when the source is unknown', () => {
    expect(toMyMemoryCode(undefined)).toBe('autodetect');
    expect(toMyMemoryCode('auto')).toBe('autodetect');
  });

  it('maps regional variants to the codes MyMemory expects', () => {
    expect(toMyMemoryCode('pt-br')).toBe('pt-BR');
    expect(toMyMemoryCode('pt')).toBe('pt-PT');
    expect(toMyMemoryCode('zh')).toBe('zh-CN');
    expect(toMyMemoryCode('zh-tw')).toBe('zh-TW');
    expect(toMyMemoryCode('zh-hant')).toBe('zh-TW');
    expect(toMyMemoryCode('nb')).toBe('no');
  });

  // Measured, not assumed: MyMemory echoes `target: "yue-CN"` for a bare 'yue',
  // and the reader this serves is in Hong Kong.
  it('names the region for Cantonese, which otherwise resolves to yue-CN', () => {
    expect(toMyMemoryCode('yue')).toBe('yue-HK');
    expect(toMyMemoryCode('YUE')).toBe('yue-HK');
  });

  it('passes plain 2-letter codes through (case-insensitive)', () => {
    expect(toMyMemoryCode('en')).toBe('en');
    expect(toMyMemoryCode('ja')).toBe('ja');
    expect(toMyMemoryCode('ES')).toBe('es');
  });

  it('strips an unmapped region down to its base code', () => {
    expect(toMyMemoryCode('en-GB')).toBe('en');
    expect(toMyMemoryCode('fr-CA')).toBe('fr');
  });
});

describe('myMemoryProvider', () => {
  afterEach(() => vi.unstubAllGlobals());

  // Its answer to a French line for a French reader, measured 2026-12-03.
  it('reads "two distinct languages" as a line already in the reader\'s language', async () => {
    vi.stubGlobal('fetch', async () =>
      new Response(JSON.stringify({ responseData: { translatedText: 'PLEASE SELECT TWO DISTINCT LANGUAGES' }, responseStatus: 403, responseDetails: 'PLEASE SELECT TWO DISTINCT LANGUAGES' })),
    );
    const ctx = { deeplApiKey: '', deeplPlan: 'free' as const, lingvaInstance: '', myMemoryEmail: '', concurrency: 1 };
    await expect(myMemoryProvider.translate({ text: 'les gars on le rappelle', targetLang: 'fr' } as never, ctx)).resolves.toEqual({
      translatedText: 'les gars on le rappelle',
      detectedLang: 'fr',
    });
  });

  // Its answer to two Traditional Chinese chat lines, measured 2026-12-27: detected 'zh-TW'.
  it('keeps the script of a Chinese verdict, so the badge does not name the other one', async () => {
    vi.stubGlobal('fetch', async () =>
      new Response(JSON.stringify({ responseData: { translatedText: 'jouer en équipe', detectedLanguage: 'zh-TW' }, responseStatus: 200 })),
    );
    const ctx = { deeplApiKey: '', deeplPlan: 'free' as const, lingvaInstance: '', myMemoryEmail: '', concurrency: 1 };
    await expect(myMemoryProvider.translate({ text: '打團', targetLang: 'fr' } as never, ctx)).resolves.toMatchObject({ detectedLang: 'zh-tw' });
  });

  // Only Chinese needs the rest of the tag: `nb-NO` kept whole is no language the lists know.
  it('still cuts the region off any other verdict', async () => {
    vi.stubGlobal('fetch', async () =>
      new Response(JSON.stringify({ responseData: { translatedText: 'bonjour', detectedLanguage: 'nb-NO' }, responseStatus: 200 })),
    );
    const ctx = { deeplApiKey: '', deeplPlan: 'free' as const, lingvaInstance: '', myMemoryEmail: '', concurrency: 1 };
    await expect(myMemoryProvider.translate({ text: 'hei', targetLang: 'fr' } as never, ctx)).resolves.toMatchObject({ detectedLang: 'nb' });
  });
});
