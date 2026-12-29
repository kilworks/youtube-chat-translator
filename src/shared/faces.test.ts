import { describe, expect, it } from 'vitest';
import { isNoise, trimForEngine } from '~/content/filters';
import { confidentLanguage, detectLanguage } from '~/content/langDetect';
import { isLaughter, withoutFaces } from './laughter';

const FACES = [
  '(´・ω・`)', '（´・ω・｀）', '(^_^)', '(^^)', '(；ω；)', '(´；ω；`)', '(≧∇≦)', '(*´Д｀*)', 'ヽ(´ー｀)ノ', 'ヽ(´▽`)/', '＼(^o^)／', '(´Д⊂ヽ', 'm(_ _)m',
  '( ﾟДﾟ)', '(｡･ω･｡)ﾉ♡', '٩(ˊᗜˋ*)و', 'ʕ•ᴥ•ʔ', '¯\\_(ツ)_/¯', '(づ｡◕‿‿◕｡)づ', '(*ﾉωﾉ)', '(っ˘ω˘ς )', 'Σ(ﾟДﾟ)', '(ง •̀_•́)ง', 'ヾ(≧▽≦*)o', '(ToT)', '(ノಠ益ಠ)ノ',
  '(づ￣ ³￣)づ', '(づ￣³￣)づ', 'ヾ(´〇`)ノ', '(´〇｀)', '(￣ ³ ￣)',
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
    '(〇〇)', '(〇/×)', '(△〇×)', '(〇%)', '(€/m³)', '(~ m³)',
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

// Between brackets, one sign repeated is a price, a censored word or a rating: it is sent.
it.each([
  'that steak place ($$$) is worth it', 'the good stuff ($$$)', 'rent is high (€€)', 'only (₽₽₽) here', 'that place ($$-$$$) is good', 'that place ($$/$$$) is good',
  'that place ($$$+) is good', 'around (~$$$) for two', 'grand hotel($$$) tonight', '高級バッグ($$$)ほしい', 'カジノ(***)行く', 'dinner ($$$)/night',
  'he called me a (***) again', 'he called me a (***!) again', 'the (＊＊＊) word', 'so (* * *) dumb', 'he is a (***)m', 'com o (***) hoje', "I'm(***) done",
  'rated (★★★) by me', 'rated (★★★☆☆) by me', 'rated (★★☆) by me', 'solid phone (+++) overall', 'i write C(++) all day',
  'give or take (+/-) ten', 'the price ($/€) today', 'rated (★★★★☆) by me',
  "I'm(***)m done", '10m(++)m wide', 'C:\\($$$) path', 'path\\(**) here', 'カジノ(***)っていい', '高い($$$)って',
  '高級($$$)ノート', 'pay o($$$)/ month', 'only o(***)m today', 'ΟΔΟΣ($$$) σήμερα', '高い($$$)ノシャツ', '高い($$$)ノ高級', '(***)ノhi', '高い($$$)ノに', '高い($$)ノに', 'カジノ(***)ノほう',
])('sends "%s" whole', (line) => {
  expect(withoutFaces(line)).toBe(line);
  expect(trimForEngine(line)).toBe(line);
});

it.each(['($$$)', '(***)'])('leaves "%s" alone when nothing else is said', (line) => {
  expect(isNoise(line)).toBe(true);
});

it('takes no legal mark for a face', () => expect(withoutFaces('their name (™ ®) here')).toBe('their name (™ ®) here'));

// Two different signs, or an arm: on a side, or a letter on both.
it.each([
  '(*_*)', '(*^^*)', '(+_+)', '($_$)', '(*+*)', '($-$)', '(*-*)', '(* *)', '(++)ノ', '(**)ﾉ', '(★_★)', '(★ω★)', '(®_®)', '(®ω®)', '(*/ω＼*)', '(//∇//)', '(+-+)',
  'm(**)m', 'm(++)m', '＼(**)／', '＼(★★)／', '\\(**)/', '\\(^o^)', 'ヽ(**)ノ', 'ヽ(**)', '٩(**)و', '(**)ヽ', 'o(**)o',
])('still takes "%s" for a face', (face) => {
  expect(withoutFaces(`nice one ${face}`).trim()).toBe('nice one');
  expect(withoutFaces(`${face} thanks`).trim()).toBe('thanks');
});

// The bow has an arm on each side: the second one stayed as a word when words followed.
it.each([['m(_ _)m よろしく', 'よろしく'], ['m(_ _)m thanks', 'thanks'], ['m(__)mよろしく', 'よろしく'], ['ごめんm(_ _)m', 'ごめん'], ['8888m(_ _)m よろしく', '8888 よろしく'], ['8888m(_ _)m', '8888'], ['ごめんm(_ _)m よろしく', 'ごめん よろしく'], ['すみませんm(__)mよろしく', 'すみません よろしく'],
  ['감사합니다m(_ _)m 네', '감사합니다 네'], ['спасибоm(_ _)m друг', 'спасибо друг'], ['(^_^) my friend', 'my friend'], ['(^_^)my friend', 'my friend']])('takes both arms of the bow in "%s"', (line, words) => {
  expect(withoutFaces(line).trim()).toBe(words);
});

it.each([['バイバイ(**)ノシ', 'バイバイ ノシ'], ["I'm(^_^) here", "I'm here"], ['\\(^o^)o que foi isso', 'o que foi isso'], ['m(^o^)o que foi isso', 'o que foi isso'], ['(**)ノありがとう', 'ノありがとう'], ['I am 10m(^_^) tall', 'I am 10m tall'], ['100m(^o^)', '100m'], ['10m(^_^)maybe', '10m maybe'], ['(**)ノシまた', 'ノシまた'], ['o(^o^)m thanks', 'thanks']])('takes the face of "%s" and not the word beside it', (line, words) => {
  expect(withoutFaces(line)).toBe(words);
});

it.each([['ありがとうo(^_^)o', 'ありがとう'], ['草o(^_^)o', '草'], ['すごいーO(^o^)O', 'すごいー'], ['ありがとうo(^_^)oまたね', 'ありがとう またね'], ['ﾊﾛｰo(^_^)o', 'ﾊﾛｰ'], ['hello(^_^)o', 'hello']])('takes both round arms of "%s" beside Japanese', (line, words) => {
  expect(withoutFaces(line)).toBe(words);
});

it.each(['($$ - $$$)', '($ - $$$)', '($/€/£)', '(★/★★★)', '(★★ / ★★★)', '($$\u2013$$$)', '($$ - $)', '(★★★-★)', '($$～$$$)', '($／€)'])('keeps the price or rating %s', (line) => {
  expect(withoutFaces(`menu ${line} ok`)).toBe(`menu ${line} ok`);
});

it.each(['(*-*)', '(* - *)', '($-$)', '(★~★)', '($_$)', '($$ - $$$)ノ', '(* / *)', '(*-**)', '(*~**)'])('still takes the face %s', (face) => {
  expect(withoutFaces(`ok ${face}`)).toBe('ok');
});
