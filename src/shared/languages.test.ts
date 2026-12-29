import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  langOfTag,
  getLang,
  isSupportedLang,
  normalizeLang,
  resolveBrowserLang,
  resolveTargetLang,
} from './languages';

describe('isSupportedLang', () => {
  it('knows supported languages, case-insensitively', () => {
    expect(isSupportedLang('en')).toBe(true);
    expect(isSupportedLang('SK')).toBe(true); // Slovak added
    expect(isSupportedLang('zz')).toBe(false);
  });
});

describe('Slovak support', () => {
  it('is in the language list', () => {
    expect(getLang('sk')?.label).toBe('Slovak');
  });
});

describe('resolveTargetLang', () => {
  it('passes through an explicit code', () => {
    expect(resolveTargetLang('fr')).toBe('fr');
    expect(resolveTargetLang('ja')).toBe('ja');
  });

  it("resolves 'auto' to a supplied channel language when supported", () => {
    expect(resolveTargetLang('auto', 'es')).toBe('es');
    expect(resolveTargetLang('auto', 'PT')).toBe('pt');
  });

  it("resolves 'auto' to the browser language when the channel value is unsupported/missing", () => {
    expect(isSupportedLang(resolveTargetLang('auto', 'zz'))).toBe(true);
    expect(isSupportedLang(resolveTargetLang('auto'))).toBe(true);
  });
});

describe('resolveBrowserLang', () => {
  it('always returns a supported code', () => {
    expect(isSupportedLang(resolveBrowserLang())).toBe(true);
  });
});

describe('normalizeLang — codes the providers answer with', () => {
  it('maps Google and DeepL detection codes onto the product table', () => {
    expect(normalizeLang('iw')).toBe('he');
    expect(normalizeLang('zh-CN')).toBe('zh');
    expect(normalizeLang('NB')).toBe('no');
    expect(normalizeLang('auto')).toBe('auto');
  });

  it('gives a code back for a name every object carries', () => {
    for (const name of ['constructor', 'constructor-x']) expect(normalizeLang(name), name).toBe(name);
  });
});

describe('normalizeLang — regional variants', () => {
  it('keeps supported regional variants distinct', () => {
    expect(normalizeLang('pt-BR')).toBe('pt-br');
    expect(normalizeLang('zh-TW')).toBe('zh-tw');
    expect(normalizeLang('zh-Hant')).toBe('zh-tw');
  });
  it('folds region tags into the base language otherwise', () => {
    expect(normalizeLang('en-US')).toBe('en');
    expect(normalizeLang('pt-PT')).toBe('pt');
    expect(normalizeLang('zh-CN')).toBe('zh');
    expect(normalizeLang('fr_FR')).toBe('fr');
    expect(normalizeLang('nb')).toBe('no');
  });
});

describe('new languages', () => {
  it('includes the additions', () => {
    for (const c of ['sk', 'sl', 'et', 'lt', 'lv', 'ca', 'fa', 'bn', 'ta', 'ms', 'tl', 'pt-br']) {
      expect(getLang(c), c).toBeDefined();
    }
  });
});

describe('Cantonese', () => {
  it('is its own language in the list, not a variant of Chinese', () => {
    expect(getLang('yue')?.label).toBe('Cantonese');
    expect(getLang('yue')?.native).toBe('廣東話');
    expect(isSupportedLang('yue')).toBe(true);
  });

  it('answers to the tags that really mean the language', () => {
    expect(normalizeLang('yue')).toBe('yue');
    expect(normalizeLang('yue-HK')).toBe('yue');
    expect(normalizeLang('yue-Hant')).toBe('yue');
    expect(normalizeLang('zh-yue')).toBe('yue');
  });

  // The conservative half, and the one worth a test of its own: a browser set to
  // zh-HK is asking for Chinese as Hong Kong reads it, which is the traditional
  // standard. Repointing that tag at Cantonese would switch every Hong Kong
  // reader to a register they never picked.
  it('does not capture the zh-HK browser locale', () => {
    expect(normalizeLang('zh-HK')).toBe('zh-tw');
    expect(normalizeLang('zh-MO')).toBe('zh-tw');
  });
});

describe('a tag that only says Portuguese', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is Brazilian, and Portugal keeps its own', () => {
    expect(['pt', 'PT', 'pt-BR', 'pt-PT', 'es'].map(langOfTag)).toEqual(['pt-br', 'pt-br', 'pt-br', 'pt', 'es']);
  });

  it('reads the browser the same way, unless it names Portugal further on', () => {
    const browser = (...languages: string[]): string => {
      vi.stubGlobal('navigator', { language: languages[0], languages });
      return resolveBrowserLang();
    };
    expect(browser('pt', 'en')).toBe('pt-br');
    expect(browser('pt', 'pt-BR')).toBe('pt-br');
    expect(browser('pt', 'pt-PT', 'en')).toBe('pt');
    expect(browser('pt', 'pt-BR', 'pt-PT')).toBe('pt-br');
    expect(browser('pt', 'pt-PT', 'pt-BR')).toBe('pt');
    expect(browser('en', 'pt-PT')).toBe('en');
    expect(browser('pt-PT', 'pt')).toBe('pt');
  });
});

describe('normalizeLang, a tag with its script and its region', () => {
  it.each([['zh-Hant-TW', 'zh-tw'], ['zh_Hant_HK', 'zh-tw'], ['zh-Hant-MO', 'zh-tw'], ['zh-Hans-CN', 'zh'], ['zh_Hans_SG', 'zh'], ['yue-Hant-HK', 'yue'], ['pt_BR', 'pt-br'], ['es-419', 'es'], ['es_419', 'es'], ['tr-Latn-TR', 'tr'], ['xx-Hant-TW', 'xx-hant-tw']])(
    'reads %s as %s',
    (tag, code) => expect(normalizeLang(tag)).toBe(code),
  );
});
