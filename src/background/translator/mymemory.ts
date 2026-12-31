import { PROVIDER_ENDPOINTS } from '~/shared/constants';
import { normalizeLang } from '~/shared/languages';
import type { TranslationRequest } from '~/shared/types';
import { ProviderError, type ProviderContext, type ProviderResult, type TranslationProvider } from './types';

interface MyMemoryResponse {
  responseData: { translatedText: string; detectedLanguage?: string };
  responseStatus: number | string;
  responseDetails?: string;
  matches?: { language?: string }[];
}

// MyMemory expects RFC-3066 codes. A bare 2-letter code resolves to the dominant
// region, which mistranslates the variants we keep distinct (pt-br vs pt, the two
// Chinese scripts). Map those explicitly; everything else passes as its base code.
const MYMEMORY_CODES: Record<string, string> = {
  'pt-br': 'pt-BR',
  pt: 'pt-PT',
  zh: 'zh-CN',
  'zh-cn': 'zh-CN',
  'zh-hans': 'zh-CN',
  'zh-tw': 'zh-TW',
  'zh-hant': 'zh-TW',
  // Bare 'yue' resolves to yue-CN, measured: MyMemory echoed `target: "yue-CN"`.
  // The reader we are serving is in Hong Kong, so the region is named.
  //
  // MyMemory answers 200 for this pair, and a 200 here is not evidence of much:
  // on "hello" it returns 你好, which is also the Mandarin answer. It stays in
  // the chain as the last free fallback, not as a provider we trust for this
  // language.
  yue: 'yue-HK',
  nb: 'no',
  nn: 'no',
};

/** The words of the answer once the day's free characters are spent. */
const DAILY_CAP = /USED ALL AVAILABLE FREE TRANSLATIONS|MYMEMORY WARNING/i;

/** Map an internal ISO code to the closest code MyMemory expects (or autodetect). */
export function toMyMemoryCode(code: string | undefined): string {
  if (!code || code === 'auto') return 'autodetect';
  const c = code.toLowerCase();
  return MYMEMORY_CODES[c] ?? c.split('-')[0] ?? c;
}

async function call(req: TranslationRequest, ctx: ProviderContext): Promise<ProviderResult> {
  const url = new URL(PROVIDER_ENDPOINTS.myMemory);
  url.searchParams.set('q', req.text);
  url.searchParams.set('langpair', `${toMyMemoryCode(req.sourceLangHint)}|${toMyMemoryCode(req.targetLang)}`);
  // An email lifts MyMemory's anon cap from 5k to 50k words/day.
  const email = ctx.myMemoryEmail.trim();
  if (email) url.searchParams.set('de', email);

  const res = await fetch(url.toString(), { signal: ctx.signal, credentials: 'omit' });
  // The daily cap comes as a 429 too, `retry-after: 86400` with it: its words tell it from a passing
  // throttle, which rests MyMemory seconds only, so the whole day it was asked again and again.
  if (res.status === 429) {
    if (DAILY_CAP.test(await res.text().catch(() => ''))) throw new ProviderError('mymemory', 'daily_cap', 'MyMemory: daily cap reached');
    throw new ProviderError('mymemory', 'rate_limit', 'MyMemory: rate-limited');
  }
  if (!res.ok) {
    throw new ProviderError('mymemory', `http_${res.status}`, `MyMemory HTTP ${res.status}`);
  }
  const data = (await res.json()) as MyMemoryResponse;

  const status = Number(data.responseStatus);
  const details = data.responseDetails ?? '';
  // The daily cap can come in a 200 body too.
  if (DAILY_CAP.test(details)) {
    throw new ProviderError('mymemory', 'daily_cap', 'MyMemory: daily cap reached');
  }
  if (status === 429) {
    throw new ProviderError('mymemory', 'rate_limit', 'MyMemory: rate-limited');
  }
  // It takes 500 bytes a request: a longer line says nothing about the service (mostly non-Latin scripts).
  if (/QUERY LENGTH LIMIT EXCEEDED/i.test(details)) {
    throw new ProviderError('mymemory', 'unsupported', 'MyMemory: line too long');
  }
  // Its answer when the line is already in the reader's language (403 in a 200 body):
  // a verdict, not a failure. Thrown, it cooled MyMemory down after every such line,
  // and the lines behind it fell through to an error (137 of 399 on a French chat, 2026-12-03).
  if (/SELECT TWO DISTINCT LANGUAGES/i.test(details)) {
    // Whole: cut at the hyphen, `zh-tw` reads as Simplified.
    return { translatedText: req.text, detectedLang: normalizeLang(req.targetLang) };
  }
  if (status !== 200) {
    throw new ProviderError('mymemory', 'api', details || `Status ${status}`);
  }

  const translated = data.responseData.translatedText;
  if (!translated) throw new ProviderError('mymemory', 'empty', 'MyMemory: empty');

  const detected = data.matches?.[0]?.language ?? data.responseData.detectedLanguage ?? 'auto';
  const base = detected.toLowerCase().split('-')[0] ?? detected.toLowerCase();
  return {
    translatedText: translated,
    // Chinese is not cut at the hyphen: `zh-TW` is Traditional, and `zh` alone reads as Simplified.
    detectedLang: base === 'zh' ? normalizeLang(detected) : base,
  };
}

export const myMemoryProvider: TranslationProvider = {
  id: 'mymemory',
  requiresKey: false,
  supportsBatch: false,
  isConfigured: () => true,
  translate: call,
};
