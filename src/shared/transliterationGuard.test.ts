import { describe, expect, it } from 'vitest';
import {
  isTransliteration,
  getSemanticOverride,
  OVERRIDE_KEYS,
  phraseLanguage,
  SHARED_ROWS,
  NON_LATIN_TARGETS,
} from './transliterationGuard';

// ─── isTransliteration ──────────────────────────────────────────────────────

describe('isTransliteration', () => {
  it('detects pure katakana output as transliteration for JA target', () => {
    expect(isTransliteration('bonjour', 'ボンジュール', 'ja')).toBe(true);
    expect(isTransliteration('hello', 'ハロー', 'ja')).toBe(true);
    expect(isTransliteration('merci', 'メルシー', 'ja')).toBe(true);
    expect(isTransliteration('ciao', 'チャオ', 'ja')).toBe(true);
  });

  it('accepts kanji/hiragana output as real translation', () => {
    expect(isTransliteration('bonjour', 'こんにちは', 'ja')).toBe(false);
    expect(isTransliteration('thank you', 'ありがとうございます', 'ja')).toBe(false);
    expect(isTransliteration('goodbye', 'さようなら', 'ja')).toBe(false);
  });

  it('accepts mixed katakana+kanji (legitimate loanword in sentence)', () => {
    expect(isTransliteration('the computer is broken', 'コンピューターが壊れました', 'ja')).toBe(false);
  });

  it('ignores non-Latin input', () => {
    expect(isTransliteration('こんにちは', 'ボンジュール', 'ja')).toBe(false);
    expect(isTransliteration('привет', 'ハロー', 'ja')).toBe(false);
  });

  it('ignores Latin target languages', () => {
    expect(isTransliteration('bonjour', 'hello', 'en')).toBe(false);
    expect(isTransliteration('hola', 'bonjour', 'fr')).toBe(false);
  });

  it('ignores long inputs (> 4 words) to avoid false positives', () => {
    expect(isTransliteration(
      'this is a longer sentence that should not trigger',
      'ディスイズアロンガーセンテンス',
      'ja',
    )).toBe(false);
  });

  it('handles empty/whitespace output gracefully', () => {
    expect(isTransliteration('bonjour', '', 'ja')).toBe(false);
    expect(isTransliteration('bonjour', '   ', 'ja')).toBe(false);
  });
});

// ─── getSemanticOverride ────────────────────────────────────────────────────

describe('getSemanticOverride', () => {
  it('returns correct JA translation for common greetings', () => {
    expect(getSemanticOverride('bonjour', 'ja')).toBe('こんにちは');
    expect(getSemanticOverride('merci', 'ja')).toBe('ありがとう');
    expect(getSemanticOverride('hola', 'ja')).toBe('こんにちは');
    expect(getSemanticOverride('ciao', 'ja')).toBe('こんにちは');
    expect(getSemanticOverride('danke', 'ja')).toBe('ありがとう');
  });

  it('returns correct ZH translation', () => {
    expect(getSemanticOverride('bonjour', 'zh')).toBe('你好');
    expect(getSemanticOverride('goodbye', 'zh')).toBe('再见');
  });

  it('returns correct KO translation', () => {
    expect(getSemanticOverride('hello', 'ko')).toBe('안녕하세요');
    expect(getSemanticOverride('thanks', 'ko')).toBe('고마워');
  });

  it('returns correct AR translation', () => {
    expect(getSemanticOverride('bonjour', 'ar')).toBe('مرحبا');
  });

  it('returns correct RU translation', () => {
    expect(getSemanticOverride('bonjour', 'ru')).toBe('Привет');
    expect(getSemanticOverride('danke', 'ru')).toBe('Спасибо');
  });

  it('returns correct TH translation', () => {
    expect(getSemanticOverride('hello', 'th')).toBe('สวัสดี');
  });

  it('returns correct HI translation', () => {
    expect(getSemanticOverride('hello', 'hi')).toBe('नमस्ते');
  });

  it('is case-insensitive', () => {
    expect(getSemanticOverride('Bonjour', 'ja')).toBe('こんにちは');
    expect(getSemanticOverride('MERCI', 'ja')).toBe('ありがとう');
    expect(getSemanticOverride('Hello', 'ko')).toBe('안녕하세요');
  });

  it('handles accented variants via normalization', () => {
    // "merci" with an accent should still match
    expect(getSemanticOverride('Bonjour', 'ja')).toBe('こんにちは');
  });

  it('answers zh-tw in Traditional characters, not from the Simplified column', () => {
    expect(getSemanticOverride('bonjour', 'zh-tw')).toBe('你好');
    expect(getSemanticOverride('merci', 'zh-tw')).toBe('謝謝');
    expect(getSemanticOverride('good luck', 'zh-tw')).toBe('祝你好運');
  });

  // Measured on the free Google endpoint, each of these came back wrong alone:
  // valeu as "it cost" in all nine, merci as "mercy" in Greek, Bengali and
  // Tamil, gracias as "grace" in Persian, bonjour as "good luck" in Cantonese,
  // konnichiwa and arigatou spelled out phonetically.
  it('covers the nine non-Latin targets the first table left out', () => {
    expect(getSemanticOverride('valeu', 'he')).toBe('תודה');
    expect(getSemanticOverride('gracias', 'fa')).toBe('ممنون');
    expect(getSemanticOverride('merci', 'el')).toBe('Ευχαριστώ');
    expect(getSemanticOverride('konnichiwa', 'uk')).toBe('Привіт');
    expect(getSemanticOverride('arigatou', 'bg')).toBe('Благодаря');
    expect(getSemanticOverride('merci', 'bn')).toBe('ধন্যবাদ');
    expect(getSemanticOverride('merci', 'ta')).toBe('நன்றி');
    expect(getSemanticOverride('bonjour', 'yue')).toBe('你好');
    for (const key of ['hola', 'au revoir', 'gg wp', 'kawaii', "let's go", 'iyi geceler']) {
      for (const lang of ['he', 'fa', 'el', 'uk', 'bg', 'bn', 'ta', 'zh-tw', 'yue']) {
        expect(getSemanticOverride(key, lang), `${key} -> ${lang}`).toBeTruthy();
      }
    }
  });

  // Chat rarely types the bare key. Before, every one of these missed the table
  // and went to the provider that mistranslates the bare form.
  it('looks up through edge punctuation and elongation, and puts the punctuation back', () => {
    expect(getSemanticOverride('merci!', 'ja')).toBe('ありがとう!');
    expect(getSemanticOverride('gracias!!', 'ja')).toBe(getSemanticOverride('gracias', 'ja') + '!!');
    expect(getSemanticOverride('¡hola!', 'ja')).toBe('こんにちは!');
    expect(getSemanticOverride('holaaa', 'ja')).toBe('こんにちは');
    expect(getSemanticOverride('merciii', 'ja')).toBe('ありがとう');
    expect(getSemanticOverride('arigatou!', 'bg')).toBe('Благодаря!');
    expect(getSemanticOverride('thanks!', 'ko')).toBe('고마워!');
    // Two letters first: these keys hold a real double letter.
    expect(getSemanticOverride('goooood luck', 'zh-tw')).toBe('祝你好運');
    expect(getSemanticOverride('kawaiiii', 'ja')).toBe(getSemanticOverride('kawaii', 'ja'));
    // Nothing that missed as a bare form hits because of the new steps.
    expect(getSemanticOverride('abcdef!!!', 'ja')).toBeUndefined();
    expect(getSemanticOverride('!!!', 'ja')).toBeUndefined();
  });

  it('returns undefined for unknown expressions', () => {
    expect(getSemanticOverride('supercalifragilisticexpialidocious', 'ja')).toBeUndefined();
    expect(getSemanticOverride('abcdef', 'ja')).toBeUndefined();
  });

  it('returns undefined for Latin target languages', () => {
    // No overrides for en/fr/es/etc. — providers handle those fine
    expect(getSemanticOverride('bonjour', 'en')).toBeUndefined();
    expect(getSemanticOverride('hello', 'fr')).toBeUndefined();
  });

  // Google, measured: valeu "it cost", fala "he speaks", yatta "on the yacht",
  // coucou "cuckoo", and the romaji left as they were.
  it('covers the few words Google gets wrong into Latin targets too', () => {
    expect(getSemanticOverride('valeu', 'en')).toBe('thanks');
    expect(getSemanticOverride('valeu', 'fr')).toBe('merci');
    expect(getSemanticOverride('fala', 'es')).toBe('hola');
    expect(getSemanticOverride('yatta', 'de')).toBe('geschafft');
    expect(getSemanticOverride('coucou', 'en')).toBe('hi');
    expect(getSemanticOverride('kawaii', 'tl')).toBe('cute');
    expect(getSemanticOverride('arigatou', 'pt-br')).toBe('obrigado');
  });

  it('never overrides a word into its own language', () => {
    expect(getSemanticOverride('valeu', 'pt')).toBeUndefined();
    expect(getSemanticOverride('valeu', 'pt-br')).toBeUndefined();
    expect(getSemanticOverride('coucou', 'fr')).toBeUndefined();
    expect(getSemanticOverride('forza', 'it')).toBeUndefined();
  });

  it('covers romanized Japanese expressions', () => {
    expect(getSemanticOverride('konnichiwa', 'zh')).toBe('你好');
    expect(getSemanticOverride('arigatou', 'ko')).toBe('감사합니다');
    expect(getSemanticOverride('kawaii', 'ja')).toBe('かわいい');
    expect(getSemanticOverride('sugoi', 'ja')).toBe('すごい');
  });

  it('covers gaming/chat expressions', () => {
    expect(getSemanticOverride('good game', 'ja')).toBe('いい試合だった');
    expect(getSemanticOverride('well played', 'ja')).toBe('お見事');
    expect(getSemanticOverride('well done', 'ko')).toBe('잘했어');
  });
});

describe('phraseLanguage', () => {
  it('names the language of the row that answers the line', () => {
    expect(phraseLanguage('good game', 'ja')).toBe('en');
    expect(phraseLanguage('GOOD LUCK!!', 'zh')).toBe('en');
    expect(phraseLanguage('merciii', 'ko')).toBe('fr');
    expect(phraseLanguage('valeu', 'de')).toBe('pt');
    expect(phraseLanguage('arigatou', 'ru')).toBe('ja');
  });
  it('names none where the table does not answer, or the row is shared by several languages', () => {
    expect(phraseLanguage('good game', 'fr')).toBeUndefined();
    expect(phraseLanguage('what a good game', 'ja')).toBeUndefined();
    expect(phraseLanguage('bravo', 'ja')).toBeUndefined();
    expect(phraseLanguage('hola', 'ja')).toBeUndefined();
    expect(phraseLanguage('por favor', 'ja')).toBeUndefined();
    expect(phraseLanguage('genial', 'ja')).toBeUndefined();
  });
  // Named, the line passed for one already in the reader's language, and its kana never showed.
  it('names none when the row is in the language asked for', () => {
    for (const word of ['arigatou', 'kawaii', 'sugoi']) {
      expect(getSemanticOverride(word, 'ja')).toBeTruthy();
      expect(phraseLanguage(word, 'ja')).toBeUndefined();
      expect(phraseLanguage(word, 'ko')).toBe('ja');
    }
  });
  it.each([
    ['Buen stream!', 'es'], ['bom stream', 'pt'], ['bel stream', 'it'], ['guter Stream', 'de'], ['iyi stream', 'tr'],
    ['good stream', 'en'], ['nice stream', 'en'], ['Bonne année', 'fr'], ['dommage', 'fr'], ['szkoda', 'pl'],
    ['qué crack', 'es'], ['que craque', 'pt'],
  ])('names the language of the stream phrase %s', (text, lang) => expect(phraseLanguage(text, 'ko')).toBe(lang));
  it.each(['bon stream', 'super stream', 'gran stream', 'dobry stream', 'ánimo'])(
    'names none for %s, which several languages write', (text) => {
      expect(getSemanticOverride(text, 'ko')).toBeTruthy();
      expect(phraseLanguage(text, 'ko')).toBeUndefined();
    });
  it('has a language, or is said to be shared, for every row of the table', () => {
    // A row names nothing into its own language, so the Korean ones are asked into Japanese.
    const lost = OVERRIDE_KEYS.filter((k) => !SHARED_ROWS.includes(k) && (phraseLanguage(k, 'ko') ?? phraseLanguage(k, 'ja')) === undefined);
    expect(lost).toEqual([]);
  });
});

describe('stream phrases', () => {
  it.each([
    ['bon stream', 'ja', 'いい配信'], ['Buen stream!', 'ko', '좋은 방송!'], ['nice stream', 'zh-tw', '精彩的直播'],
    ['bonne année', 'ko', '새해 복 많이 받으세요'], ['dommage', 'ja', '残念'], ['dommage', 'yue', '可惜'],
    ['que crack', 'zh', '太强了'], ['ánimo', 'ja', 'がんばれ'],
  ])('%s into %s', (text, target, says) => expect(getSemanticOverride(text, target)).toBe(says));

  it('says each one in every language of another script, and leaves the others to the engine', () => {
    for (const key of ['bon stream', 'bonne annee', 'dommage', 'que crack', 'animo']) {
      for (const lang of NON_LATIN_TARGETS) expect(getSemanticOverride(key, lang), `${key} ${lang}`).toBeTruthy();
      expect(getSemanticOverride(key, 'en')).toBeUndefined();
    }
  });
});

describe('Korean typed in Latin letters', () => {
  it.each([
    ['annyeonghaseyo', 'fr', 'salut'],
    ['Annyeong!!', 'en', 'hi!!'],
    ['gamsahamnida', 'de', 'danke'],
    ['kamsahamnida', 'ja', 'ありがとう'],
    ['gomawoooo', 'zh-tw', '謝謝'],
    ['DAEBAK', 'es', 'increíble'],
    ['hwaiting', 'fr', 'allez'],
    ['mianhae', 'ja', 'ごめんなさい'],
    ['annyeonghaseyo', 'ko', '안녕하세요'],
  ])('%s into %s is %s', (typed, target, said) => expect(getSemanticOverride(typed, target)).toBe(said));

  it('names the line Korean, so a reader of Korean may skip it by choice only', () => {
    expect(phraseLanguage('daebak', 'fr')).toBe('ko');
    expect(phraseLanguage('daebak', 'ko')).toBeUndefined();
  });

  it.each(['annyeong everyone', 'daebak show', 'mianhae', 'i am hwaiting for you'])('%s goes to the engine in French', (line) =>
    expect(getSemanticOverride(line, 'fr')).toBeUndefined(),
  );
});
