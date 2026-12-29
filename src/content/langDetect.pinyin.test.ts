import { describe, expect, it } from 'vitest';
import { confidentLanguage, detectLanguage } from './langDetect';

// Initials of a Chinese phrase, typed in Latin letters. Their double y is not Finnish.
describe('Chinese pinyin initials', () => {
  it.each(['yyds', 'YYDS!', 'yyds 主播', '主播yyds', 'yydsssss', 'yyds yyds', 'yysy 确实', 'xswl yyds'])('do not name the line Finnish: "%s"', (text) => {
    expect(detectLanguage(text)).not.toBe('fi');
    expect(confidentLanguage(text)).not.toBe('fi');
  });

  it('leaves Finnish its double y', () => {
    for (const text of ['miten löytyy', 'mikä syy', 'se näkyy']) expect(confidentLanguage(text), text).toBe('fi');
  });
});
