import { describe, expect, it } from 'vitest';
import { readsAsRomaji, romajiToKana } from './romaji';

describe('romajiToKana', () => {
  it.each([
    ['kore wa kateru', 'これはかてる'],
    ['nihongo o hanasu', 'にほんごをはなす'],
    ['chotto matte', 'ちょっとまって'],
    ['kyou no haishin tanoshii', 'きょうのはいしんたのしい'],
    ['zettai muri da yo', 'ぜったいむりだよ'],
    ['kanpai shimbun matcha', 'かんぱいしんぶんまっちゃ'],
    ['tsuyoi fujisan jouzu', 'つよいふじさんじょうず'],
    ['Tōkyō ni iku', 'とうきょうにいく'],
    ['sugoiiii ne!!', 'すごいね!!'],
    ['si tu hu zi sya', 'しつふじしゃ'],
    ['konya kinyoubi', 'こんやきんようび'],
    ['konnyaku nyanko gyuunyuu', 'こんにゃくにゃんこぎゅうにゅう'],
    ['meccha kocchi socchi hacchi', 'めっちゃこっちそっちはっち'],
    // A particle is one as typed: drawn out, the letter is a cry.
    ['eee nani kore', 'えええなにこれ'],
    ['ooo yabai', 'おおおやばい'],
  ])('writes %s as %s', (romaji, kana) => {
    expect(romajiToKana(romaji)).toBe(kana);
  });

  it('leaves marks, numbers and laughter where they are', () => {
    expect(romajiToKana('⟦1⟧ yabai 100 lol')).toBe('⟦1⟧ やばい 100 lol');
  });

  // A name in a longer line went out as やばい123. Figures before a word count something, and 888 is applause.
  it.each([
    ['kore wa yabai123 desu', 'これは yabai123 です'],
    ['arigato kowai_2', 'ありがと kowai_2'],
    ['hontou ni yabai１２３', 'ほんとうに yabai１２３'],
    ['kyou wa 8ji30pun kara haishin desu', 'きょうは 8じ30ぷんからはいしんです'],
    ['kyou wa gogo3ji kara desu', 'きょうはごご3じからです'],
    ['yabai_neko wa kowai desu', 'yabai_neko はこわいです'],
    ['sugoi888 desu', 'すごい888 です'],
    ['totemo yabai<3', 'とてもやばい<3'],
  ])('writes %s as %s', (romaji, kana) => expect(romajiToKana(romaji)).toBe(kana));

  it.each(['kore wa clip desu', 'hola amigos', 'すごい', '', '123', 'lol', 'nani constructor'])('refuses %s', (text) => {
    expect(romajiToKana(text)).toBeUndefined();
  });
});

describe('readsAsRomaji', () => {
  it.each(['nani kore yabai', 'mada owaranai no', 'hai wakarimashita', 'sono neko wa kawaii', 'tanoshikatta yo', 'arigato', 'arigato lol', 'gomen nasai',
    'kore yabaiiii', 'arigatō', 'arigato\u0304', 'hontō desu ka', 'kyō wa samui', 'ohayooo', 'meccha kowai', 'kinyoubi desu', 'kawaiiii desu', 'oishiii desu',
    // Two sure or shared words carry one that no list has.
    'fujisan wa totemo yabai', 'kono okashi wa nani'])('takes %s', (text) => {
    expect(readsAsRomaji(text)).toBe(true);
  });

  // Alone on its line. Google read "yabai" as Hausa ("thank you"), "kowai" as Maori ("cold"), and handed the others back.
  it.each(['yabai', 'Yabai!!', 'yabaiiii', 'onegai', 'kowai', 'nemui 😴', 'daijoubu?', 'omedetou', 'gomennasai', 'yamete', 'ikuzo', 'konbanwa'])(
    'takes %s alone',
    (text) => expect(readsAsRomaji(text)).toBe(true),
  );

  // Words of other languages, names, and French slang ("naze" is lousy).
  it.each(['naze', 'maji', 'matte', 'itai', 'gomen', 'baka', 'kawaii', 'nani', 'eigo', 'yabai haha', 'yabai bro', 'onegai please'])('leaves %s', (text) =>
    expect(readsAsRomaji(text)).toBe(false),
  );

  // Japanese syllables from end to end, and not Japanese.
  it.each([
    'sono io', 'ma dai', 'koko ajan', 'hakka minna', 'sore ini', 'kare kare', 'ano ginagawa niya', 'so kawaii', 'ima go',
    'bu ne suru', 'naruto uzumaki', 'nani', 'no motto',
    'na boku', 'wa doe je', 'meri nani', 'gomen amigo', 'minta no wa', 'nani lol', 'NANI hahaha', 'yabai lol',
    'arigato amigo', 'arigato mano', 'tadaima amigo',
    // One sure word, and beside it words that are not known Japanese.
    'one more desu', 'mi mano desu', 'mi amo omae', 'one more desu desu', 'nooo yabai',
    'one more yabai desu', 'mi amo omae desu', 'nanti sore wa aku ya', 'tadi sore wa aku', 'nani wa timu hii',
    // "no" is the Spanish or English word.
    'no yabai', 'no onegai',
  ])('leaves %s', (text) => {
    expect(readsAsRomaji(text)).toBe(false);
  });

  // Written that way it is a name: "yabai123" went out as やばい123.
  it.each(['yabai123', 'yabai_123', '123yabai', '@yabai', '#yabai', 'yabai_', 'arigatou123', 'Kowai2', 'yabai88', 'yabai391', 'yabai2039', '@arigatou39', 'arigatou_39', 'yabai１２３'])(
    'reads %s as a name, not as a word',
    (name) => expect(readsAsRomaji(name)).toBe(false),
  );

  it.each(['yabai!!!', 'yabai?', 'yabai~', 'yabai:', 'yabai 1', 'YABAI', 'yabai😂', 'yabai-yabai', 'yabai888', 'yabai8888!', 'arigatou 888',
    'arigatou39', 'ohayou4649', '8888arigatou', '888omedetou', 'yabai８８８', 'arigatou3939', '39arigatou', 'arigatou３９！', 'yoroshiku4649!!', 'otsukare888www', 'arigatou39www', '(arigatou39)', 'yabai<3', '<3arigatou', ':3 arigatou'])(
    'still reads %s as a word',
    (line) => expect(readsAsRomaji(line)).toBe(true),
  );
});
