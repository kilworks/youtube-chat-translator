import { describe, expect, it } from 'vitest';
import { isNoise, trimForEngine } from '~/content/filters';
import { confidentLanguage, detectLanguage } from '~/content/langDetect';
import { isLaughter, withoutFaces } from './laughter';

const FACES = [
  '(´・ω・`)', '（´・ω・｀）', '(^_^)', '(^^)', '(；ω；)', '(´；ω；`)', '(≧∇≦)', '(*´Д｀*)', 'ヽ(´ー｀)ノ', 'ヽ(´▽`)/', '＼(^o^)／', '(´Д⊂ヽ', 'm(_ _)m',
  '( ﾟДﾟ)', '(｡･ω･｡)ﾉ♡', '٩(ˊᗜˋ*)و', 'ʕ•ᴥ•ʔ', '¯\\_(ツ)_/¯', '(づ｡◕‿‿◕｡)づ', '(*ﾉωﾉ)', '(っ˘ω˘ς )', 'Σ(ﾟДﾟ)', '(ง •̀_•́)ง', 'ヾ(≧▽≦*)o', '(ToT)', '(ノಠ益ಠ)ノ',
];

describe('faces drawn with letters', () => {
  it.each(FACES)('%s alone is nothing to translate', (face) => {
    expect(isNoise(face)).toBe(true);
    expect(isNoise(`${face} 😂`)).toBe(true);
  });

  it.each(FACES)('%s names no language beside words and does not go to the engine', (face) => {
    expect(detectLanguage(`nice one my friend ${face}`)).not.toBe('ja');
    expect(confidentLanguage(`${face} bonne nuit tout le monde`)).not.toBe('ja');
    expect(trimForEngine(`nice one my friend ${face}`)).toBe('nice one my friend');
    expect(trimForEngine(`かわいい${face}`)).toBe('かわいい');
  });

  it.each([
    '(笑)', '今日(月)は休み', '(ネタバレ)', '(ノー)', 'ノー(笑)', 'もの (o, m)', 'f(x)', '(…)', '(m)', '(100%)', '(o/m)', '(つづく)', 'コーヒー（ホット）', '진짜 (농담)', '(vs)', '(TT)',
    'おはよう(今日も)', '(ok)', 'the (moot) point',
  ])('leaves the words of %s', (line) => expect(withoutFaces(line)).toBe(line));

  it('takes an arm only where it touches no word', () => {
    expect(withoutFaces('くだもの(´・ω・`)のみもの')).toBe('くだもの のみもの');
    expect(withoutFaces('(´・ω・`)ノート買った')).toBe('ノート買った');
    expect(withoutFaces('ノー(´・ω・`)')).toBe('ノー');
    expect(isNoise('ノー！！')).toBe(false);
  });

  it('stays quick on a wall of brackets', () => {
    const t0 = performance.now();
    withoutFaces('(´'.repeat(400));
    withoutFaces('('.repeat(800));
    withoutFaces('ʕ・'.repeat(400));
    expect(performance.now() - t0).toBeLessThan(100);
  });
});

describe('laughter and tears typed together', () => {
  it.each(['ㅋㅋㅠㅠ', 'ㅠㅠㅋㅋ', 'ㅋㅋㅋㅜㅜ', 'ㅎㅎㅠ', 'ㅠㅜ', 'ㅜㅠㅜㅠ', 'ㅍㅎㅎㅎ', 'ㅋㅋㅋㅌㅋㅋ', 'ㅋㅌㅋㅌㅋ', '헤헤', '호호', '푸하하하', '크하하', '하하호호', '하하하ㅋㅋ', '낄낄', 'ㅇㅅㅇ', 'ㅇㅁㅇ', 'ㅎㅅㅎ', 'ㅍㅅㅍ', 'ㅠㅅㅠ', '(ㅇㅅㅇ)', 'wwwｗ', 'wｗwｗ', 'ワロタｗｗｗ', 'ワロタwww', '大草原www'])(
    '%s is nothing to translate',
    (line) => expect(isNoise(line)).toBe(true),
  );

  // Initials that stand for words, words made of the same syllables, and a laugh behind a word.
  it.each(['ㅇㅈ', 'ㄹㅇ', 'ㅊㅋ', 'ㄱㅅ', 'ㅅㄱ', 'ㅎㅇ', 'ㅇㅋ', 'ㅇㅋㅋㅋ', 'ㅊㅋㅋㅋ', 'ㄱㅅㅋㅋ', 'ㄹㅇㅋㅋ', 'ㅂㅅㅂ', '하키', '후크', '호크', '크기', '안녕ㅋㅋㅋ', '草生える', 'ワロタ民', 'ニワロタ'])(
    '%s is not laughter',
    (line) => expect(isNoise(line)).toBe(false),
  );

  it('keeps tears beside words, as before', () => {
    expect(isLaughter('ㅠㅠ')).toBe(false);
    expect(trimForEngine('진짜 ㅠㅠ')).toBe('진짜 ㅠㅠ');
    expect(trimForEngine('ㅋㅋㅠㅠ 뭐야')).toBe('뭐야');
  });

  it.each(['가자 (๑•̀ㅂ•́)و✧', '와ヽ(^o^)ノ', 'すみませんm(_ _)m', 'nice ( ͡° ͜ʖ ͡°)'])('%s leaves only its word', (line) =>
    expect(withoutFaces(line)).toMatch(/^(?:가자|와|すみません|nice)$/),
  );

  it.each(['f(x) = (a*b)', 'price (€20) ok', 'これ(笑)すごい', '数学(∀x)', '받침(ㅂ/ㅅ)', 'team (OT) wins',
    'bring your dad (+ mom) tonight', 'on arrive à trois (+ Tom)', 'ask him yourself (@Tom) please', 'my favourite cartoon is (Tom & Tom)',
    'with me (& Moo)', 'read this (@m) first', 'team (T & T) wins', 'he said (*too*) much', 'see (#1) and (~Oo)', '正直(ノー♪)です', '참가 (+ 엄마) 오늘', '答えは(＋ママ)です',
    'love (🔥🔥) this', '받침은 (ㅂ→ㅅ)', '받침(ㅅ·ㅁ)', 'спасибо (+ Том)'])('%s holds no face', (line) =>
    expect(withoutFaces(line)).toBe(line),
  );

  it('reads a very long line of laughter at once', () => {
    const start = performance.now();
    expect(isLaughter(`${'하'.repeat(800)}x`)).toBe(false);
    expect(performance.now() - start).toBeLessThan(500);
  });

  it('keeps the word after a face, one letter long', () => {
    expect(withoutFaces('(^^)o que foi isso')).toBe('o que foi isso');
    expect(withoutFaces('nice (^o^)o')).toBe('nice');
  });

  it.each(['ㅎㄴㅎ', 'ㅋㄱㅋ', 'ㅋㅁㅋ'])('%s is not laughter: a lone key between two may be an initial', (line) => expect(isLaughter(line)).toBe(false));
});

// One sign repeated is a price, a censored word or a rating, not a face.
it.each(['that steak place ($$$) is worth it', 'he called me a (***) again', 'rent is high (€€)', 'solid phone (+++) overall', 'the good stuff ($$$)', 'he called me a (***!) again', 'that place ($$-$$$) is good', 'so (* * *) dumb', 'only (₽₽₽) here', 'rated (★★★) by me', 'the (＊＊＊) word', 'i write C(++) all day'])('sends "%s" whole', (line) => {
  expect(withoutFaces(line)).toBe(line);
  expect(trimForEngine(line)).toBe(line);
});

it.each(['($$$)', '(***)'])('leaves "%s" alone when nothing else is said', (line) => {
  expect(isNoise(line)).toBe(true);
});

it.each(['(*_*)', '(*^^*)', '(+_+)', '($_$)', '(*+*)', '($-$)', '(*-*)', '(* *)', '(++)ノ', '(**)ﾉ'])('still takes "%s" for a face', (face) => {
  expect(withoutFaces(`nice one ${face}`).trim()).toBe('nice one');
});

// The bow has an arm on each side: the second one stayed as a word when words followed.
it.each([['m(_ _)m よろしく', 'よろしく'], ['m(_ _)m thanks', 'thanks'], ['m(__)mよろしく', 'よろしく'], ['(^_^) my friend', 'my friend'], ['(^_^)my friend', 'my friend']])('takes both arms of the bow in "%s"', (line, words) => {
  expect(withoutFaces(line).trim()).toBe(words);
});
