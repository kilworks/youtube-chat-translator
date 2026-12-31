import { afterAll, describe, expect, it } from 'vitest';
import { confidentLanguage, detectLanguage, guessedLoneWord, setSyncLidPredictor } from './langDetect';

describe('what stands around the words names no language', () => {
  it.each([
    ['@czar123 \u043f\u0440\u0438\u0432\u0435\u0442 \u043a\u0430\u043a \u0434\u0435\u043b\u0430', 'ru'],
    ['\u043f\u0440\u0438\u0432\u0435\u0442 https://youtu.be/dQw4w9WgXcZ', 'ru'],
  ])('reads %s without its name or its link', (line, lang) => {
    expect(confidentLanguage(line)).toBe(lang);
    expect(detectLanguage(line)).toBe(lang);
  });
  it('does not read a name as French', () => {
    expect(confidentLanguage('@est_tv hello bro')).not.toBe('fr');
  });
});

describe('a cheer held on its last letter', () => {
  it.each(['yayy', 'yayy bro', 'okaYyy', 'heYyy'])('%s is not Finnish', (line) => {
    expect(confidentLanguage(line)).not.toBe('fi');
    expect(detectLanguage(line)).not.toBe('fi');
  });
  it('leaves Finnish its own', () => {
    expect(confidentLanguage('l\u00f6ytyy')).toBe('fi');
  });
});

// Last in the file: it replaces the model the setup installed.
describe('a lone word beside a face made of letters', () => {
  afterAll(() => setSyncLidPredictor(undefined));
  it('is guessed as it is alone', () => {
    setSyncLidPredictor((key) => (key === 'vamos' ? { lang: 'es', p: 0.97 } : undefined));
    expect(guessedLoneWord('vamos')).toBe('es');
    expect(guessedLoneWord('vamos \u30fd(\u00b4\u25bd`)\u30ce')).toBe('es');
  });
});
