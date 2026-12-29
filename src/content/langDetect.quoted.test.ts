import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { asRead } from '~/shared/normalize';
import { confidentLanguage, detectLanguage, setSyncLidPredictor } from './langDetect';

// No rule names these: the classifier reads the whole line, the foreign word included.
it.each(['grand theft auto 和 minecraft', 'grand theft auto احسن minecraft'])('%s is read whole', (line) => {
  const asked: string[] = [];
  setSyncLidPredictor((text) => (asked.push(text), undefined));
  confidentLanguage(line);
  setSyncLidPredictor(undefined);
  expect(asked).toEqual([line]);
});

describe('a foreign word quoted in a sentence', () => {
  // The classifier is asked about the words around the quoted one.
  const asked: string[] = [];
  beforeEach(() => {
    asked.length = 0;
    setSyncLidPredictor((text) => (asked.push(text), { lang: 'en', p: 0.99 }));
  });
  afterEach(() => setSyncLidPredictor(undefined));

  it.each([
    ['how do you say 사랑해 in korean please', 'how do you say in korean please'],
    ['i love アニメ so much', 'i love so much'],
    ['he said "すごい" when he won the game', 'he said " " when he won the game'],
    ['what does 대박 mean', 'what does mean'],
    ['why is everyone typing привет in chat', 'why is everyone typing in chat'],
    ['ca veut dire quoi 대박 en coreen', 'ca veut dire quoi en coreen'],
    ['cómo se dice ありがとう en japonés', 'cómo se dice en japonés'],
    ['o streamer sempre fala 진짜 mas o que significa', 'o streamer sempre fala mas o que significa'],
  ])('%s is named by its own words', (line, words) => {
    expect(detectLanguage(line)).toBe('en');
    expect(confidentLanguage(line)).toBe('en');
    expect(asked).toContain(words);
  });

  it.each([
    ['오늘 league of legends 하자', 'ko'],
    ['league of legends 하자', 'ko'],
    ['valorant에서 league of legends로 넘어감', 'ko'],
    ['league of legends랑 valorant 중에 뭐', 'ko'],
    ['new album release date 언제', 'ko'],
    ['league of legends より valorant', 'ja'],
    ['league of legends やろう', 'ja'],
    ['今日の stream was so good', 'ja'],
    ['BTS Dynamite 무대 Official Video', 'ko'],
    ['gg 진짜 wp', 'ko'],
    // Named English, these were no longer translated for a reader of English.
    ['gg well played 진짜 wp', 'ko'],
    ['red dead redemption 보다 minecraft', 'ko'],
    ['league of legends 말고 valorant', 'ko'],
    ['grand theft auto じゃない minecraft', 'ja'],
    ['good game ありがとう my friend', 'ja'],
    ['league of legends それとも valorant', 'ja'],
    ['grand theft auto лучше minecraft', 'ru'],
    ['good game well played спасибо my friend', 'ru'],
    ['last of us رهيبة game', 'ar'],
    ['thank you يا my friend bro', 'ar'],
    ['good game भाई well played', 'hi'],
    ['last of us मस्त game', 'hi'],
    ['last of us สนุก game bro', 'th'],
    ['good game well played תודה my friend', 'he'],
    ['grand theft auto καλύτερο minecraft', 'el'],
    ['good game well played ধন্যবাদ my friend', 'bn'],
    ['good game well played நன்றி my friend', 'ta'],
    ['league of legends 还是 valorant', 'zh'],
  ])('%s keeps the language of its script', (line, lang) => {
    expect(confidentLanguage(line)).toBe(lang);
    expect(asked).toEqual([]);
  });
});

it('reads a Hangul filler as the space it draws', () => {
  expect(asRead('bonjour\u3164\u3164tout le monde \uFFA0\u3164')).toBe('bonjour tout le monde');
});
