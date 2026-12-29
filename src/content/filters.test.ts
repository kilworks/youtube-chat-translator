import { describe, expect, it } from 'vitest';
import { COMMON_BOTS } from '~/shared/bots';
import { defaultSettings } from '~/shared/settings';
import { splitWords } from '~/shared/normalize';
import {
  channelBlockedBy,
  chatLength,
  hasBlockedKeyword,
  isHiddenUser,
  isDoubtfulVerdict,
  isKeyboardSmash,
  trimForEngine,
  isNoise,
  isReadLang,
  isSameLanguageAsTarget,
  readsTheSame,
  shouldDropBySourceLang,
  shouldDropByUserOrChannel,
  skipOnHintForStream,
  sourceHintForStream,
  skipOnVerdictForStream,
  trustedVerdict,
} from './filters';

describe('shouldDropByUserOrChannel', () => {
  it('drops the chat bots of the site when ignoreBots is on, whatever the case', () => {
    const s = { ...defaultSettings(), ignoreBots: true };
    for (const bot of COMMON_BOTS) {
      expect(shouldDropByUserOrChannel({ username: bot.toUpperCase(), channel: 'foo', isBot: false }, s)).toBe('bot');
    }
  });

  it("drops the user's own bots, and nothing when the option is off", () => {
    const s = { ...defaultSettings(), ignoreBots: true, extraBots: ['mybot'] };
    expect(shouldDropByUserOrChannel({ username: 'MyBot', channel: 'foo', isBot: false }, s)).toBe('bot');
    expect(shouldDropByUserOrChannel({ username: 'MyBot', channel: 'foo', isBot: false }, { ...s, ignoreBots: false })).toBeUndefined();
  });

  it('drops blacklisted users', () => {
    const s = { ...defaultSettings(), blacklistUsers: ['spammer'] };
    expect(shouldDropByUserOrChannel({ username: 'spammer', channel: 'foo', isBot: false }, s)).toBe('user_blacklisted');
  });

  it('enforces whitelist when non-empty', () => {
    const s = { ...defaultSettings(), whitelistChannels: ['adin'] };
    expect(shouldDropByUserOrChannel({ username: 'someone', channel: 'foo', isBot: false }, s)).toBe(
      'channel_not_whitelisted',
    );
  });

  // Kick writes "_" as "-" in the address of recent channels and keeps it in older ones (2026-12-24).
  it('knows a channel by its name when the address has "-" for "_", and the other way round', () => {
    const on = { ...defaultSettings(), whitelistChannels: ['some_name'] };
    expect(channelBlockedBy(on, 'some-name')).toBeUndefined();
    expect(channelBlockedBy(on, 'some_name')).toBeUndefined();
    expect(channelBlockedBy(on, 'somename')).toBe('channel_not_whitelisted');
    expect(channelBlockedBy({ ...defaultSettings(), blacklistChannels: ['some_name'] }, 'some-name')).toBe('channel_blacklisted');
    expect(channelBlockedBy({ ...defaultSettings(), blacklistChannels: ['some-name'] }, 'some_name')).toBe('channel_blacklisted');
  });

  it('passes by default', () => {
    expect(
      shouldDropByUserOrChannel({ username: 'someone', channel: 'foo', isBot: false }, defaultSettings()),
    ).toBeUndefined();
  });
});

describe('shouldDropBySourceLang', () => {
  it('returns undefined when allowlist empty', () => {
    expect(shouldDropBySourceLang('ja', defaultSettings())).toBeUndefined();
  });
  it('drops langs not in allowlist', () => {
    const s = { ...defaultSettings(), sourceLangAllowlist: ['ja', 'ko'] };
    expect(shouldDropBySourceLang('fr', s)).toBe('lang_not_allowed');
    expect(shouldDropBySourceLang('ja', s)).toBeUndefined();
  });
});

describe('isSameLanguageAsTarget', () => {
  it('compares case-insensitively', () => {
    expect(isSameLanguageAsTarget('EN', 'en')).toBe(true);
    expect(isSameLanguageAsTarget('ja', 'en')).toBe(false);
  });
  it('treats regional variants as the same base language', () => {
    expect(isSameLanguageAsTarget('pt', 'pt-br')).toBe(true);
    expect(isSameLanguageAsTarget('zh', 'zh-tw')).toBe(true);
    expect(isSameLanguageAsTarget('pt', 'es')).toBe(false);
  });
  it('is false when detection is undefined', () => {
    expect(isSameLanguageAsTarget(undefined, 'en')).toBe(false);
  });
});

describe('isNoise', () => {
  it('flags emoji-only', () => {
    expect(isNoise('🤣🤣🤣')).toBe(true);
    expect(isNoise('😂')).toBe(true);
  });
  it('flags laughter / w-spam (multi-language)', () => {
    expect(isNoise('wwwww')).toBe(true);
    expect(isNoise('WWWWWWWW')).toBe(true);
    expect(isNoise('jajajaja')).toBe(true);
    expect(isNoise('lolol')).toBe(true);
    expect(isNoise('kkkkkk')).toBe(true); // BR
    expect(isNoise('rsrs')).toBe(true); // BR
    expect(isNoise('huehue')).toBe(true); // BR
    expect(isNoise('xddd')).toBe(true);
    expect(isNoise('hehe')).toBe(true);
    expect(isNoise('uwu')).toBe(true);
  });
  it('flags single repeated char and punctuation', () => {
    expect(isNoise('ーーーー')).toBe(true);
    expect(isNoise('!!!')).toBe(true);
    expect(isNoise('123')).toBe(true);
  });
  it('does NOT flag real messages', () => {
    expect(isNoise('その意味は')).toBe(false);
    expect(isNoise('hola amigo')).toBe(false);
    expect(isNoise('下ネタきも')).toBe(false);
  });
});

describe('isNoise, la syllabe de rire repetee', () => {
  // `x+d+` attrapait xd, xdd et xddd, et laissait passer xdxd. Toutes les autres
  // formes a syllabe repetee etaient deja couvertes, ce qui rendait la lacune
  // difficile a voir : mesure sur la fonction livree, jaja, haha, rsrs, huehue,
  // lolol, hehe et hihi etaient ecartes sous leur forme repetee, xdxd non.
  it.each(['xd', 'xdd', 'xddd', 'xdxd', 'xdxdxd', 'xdxdxdxd', 'XDXDXD'])(
    'ecarte %s',
    (forme) => {
      expect(isNoise(forme)).toBe(true);
    },
  );

  // Le temoin de la limite : un mot qui commence par les memes lettres reste du
  // texte. Sans lui, elargir le motif jusqu'a tout avaler passerait le test.
  it.each(['xdesign', 'jajapan', 'hahaha ha que risa', 'lo mas raro'])(
    'ne touche pas a %s',
    (texte) => {
      expect(isNoise(texte)).toBe(false);
    },
  );
});

describe('username matching across letter case', () => {
  const drop = (name: string, blacklisted: string) =>
    shouldDropByUserOrChannel(
      { username: name.trim().toLowerCase(), channel: 'c', isBot: false },
      // Stored exactly as the options page stores it.
      { ...defaultSettings(), blacklistUsers: [blacklisted.trim().toLowerCase()] },
    );

  it('blocks an ASCII name whatever case it was typed in', () => {
    expect(drop('Bob', 'bob')).toBe('user_blacklisted');
    expect(drop('Bob', 'BOB')).toBe('user_blacklisted');
  });

  // Lowercasing Turkish İ in JS yields "i" plus a combining dot, and the number of
  // those dots depends on how the name was capitalised, so the same name typed in
  // a different case stopped matching itself.
  it('blocks a Turkish name whatever case it was typed in', () => {
    expect(drop('İbrahim', 'İbrahim')).toBe('user_blacklisted');
    expect(drop('İbrahim', 'İBRAHİM')).toBe('user_blacklisted');
    expect(drop('İBRAHİM', 'İbrahim')).toBe('user_blacklisted');
  });

  it('does not block a different name', () => {
    expect(drop('İbrahim', 'mehmet')).toBeUndefined();
  });
});

describe('isKeyboardSmash', () => {
  // Quinze formes attestees, dont le turc askfhsjkd et l espagnol asdasdasd.
  // Mesure avant ce filtre : zero sur quinze etait ecarte, les quinze partaient
  // au moteur, et trois en ressortaient avec une langue inventee.
  it.each([
    'askfhsjkd', 'dksajdksajdosad', 'asdasdasd', 'asdfghjkl', 'sdfsdfsdf',
    'kjhgfdsa', 'qwertyuiop', 'fjdkslafj', 'aksjdhaksjd', 'zxcvbnm',
    'hjkhjkhjk', 'lkjhgfdsa', 'ashdkjashd', 'dfghjkl', 'sdjfhskjdfh',
  ])('reconnait %s', (forme) => {
    expect(isKeyboardSmash(forme)).toBe(true);
  });

  // Les temoins de frontiere. Ce sont eux qui interdisent d elargir la regle :
  // le critere evident, l absence de voyelles, avale krk, prst et smrt, qui sont
  // de vrais mots tcheques. Ils sont ici pour que ce chemin reste ferme.
  it.each([
    'krk', 'prst', 'smrt', 'vlk', 'zmrzlina', 'ctvrtek', 'strc', 'trh',
    'wszystko', 'przypadek', 'szczescie', 'brzmi', 'pstrag', 'wzglad',
    'strength', 'rhythms', 'sphinx', 'schmutz', 'angstschreeuw',
    'hola', 'increible', 'jugada', 'bonsoir', 'magnifique',
    'aksamlar', 'nasilsiniz', 'tebrikler', 'gorusuruz',
    'obrigado', 'saudade', 'geschwindigkeit', 'goedenavond', 'alsjeblieft',
  ])('laisse passer %s', (mot) => {
    expect(isKeyboardSmash(mot)).toBe(false);
  });

  // Les mots etires. Ce sont eux qui ont casse la premiere version : une lettre
  // tenue vit forcement sur une seule rangee, donc `siiiiiiii` et `NOOOOOO`
  // portaient la signature d'un martelement et etaient ecartes comme du bruit.
  // Ce qui les separe est le nombre de lettres differentes, ou bien un GROUPE
  // repete plutot qu'une lettre tenue.
  it.each([
    'siiiiiiii', 'noooooo', 'holaaaaa', 'ouiiiii', 'siiii', 'yesssss',
    'claroooo', 'vamosss', 'goooool', 'nooooo', 'eyyyyy', 'ahhhhh', 'ouahhhh',
  ])('laisse passer le mot etire %s', (mot) => {
    expect(isKeyboardSmash(mot)).toBe(false);
  });

  // Les mots sur une seule rangee. Tous pris par la regle des rangees seule,
  // releves le 2026-10-17 : 62 dans les 27 297 mots Tatoeba de langCorpus.ts,
  // 6 sur le vrai chat Kick. Un message fait d'un seul d'entre eux etait jete.
  it.each([
    'regals', 'ritual', 'xiquet', 'europa', 'skjorter', 'bageriet', 'politiet', 'antworte',
    'karotten', 'airport', 'quiero', 'muerto', 'quejarte', 'yorkshire', 'quiera', 'quieres',
    'porque', 'naljakad', 'peaksite', 'toredad', 'nuoret', 'euroopan', 'saadakseen',
    'puuhaamassa', 'supporte', 'courrier', 'peinture', 'seperti', 'spirito', 'portarti',
    'proteggerti', 'aperto', 'aktore', 'neturiu', 'kompiuterio', 'popierius', 'triskart',
    'pasakyti', 'dariet', 'itulah', 'perlahan', 'perasaan', 'paspoort', 'rotterdam',
    'foretrekker', 'flerlags', 'papierowy', 'klasie', 'quieto', 'primeiro', 'leitores',
    'direto', 'oprostite', 'sprehajal', 'skorajda', 'utopila', 'slaget', 'tillsagd', 'djupet',
    'nagdasal', 'pasaporte', 'hayrete', 'equipo', 'portugal', 'inshallah', 'DENTROOOOOOOO',
    'PIJAMADAAAAA', 'PREDICTIONNNNNNNNNNNN', 'gaaaaaaybruuuuuu',
  ])('laisse passer le mot sur une rangee %s', (mot) => {
    expect(isKeyboardSmash(mot)).toBe(false);
  });

  it('reconnait le martelement vu sur le vrai chat', () => {
    expect(isKeyboardSmash('DJASKLJDASKJD')).toBe(true);
  });

  it('ne touche pas a une phrase, meme si un mot y ressemble', () => {
    expect(isKeyboardSmash('asdfghjkl mais je rigole')).toBe(false);
    expect(isKeyboardSmash('regarde asdfghjkl')).toBe(false);
  });

  it('ne juge pas sous six lettres, ou le signal ne veut rien dire', () => {
    expect(isKeyboardSmash('asdf')).toBe(false);
    expect(isKeyboardSmash('asdfg')).toBe(false);
    expect(isKeyboardSmash('asdfgh')).toBe(true);
  });

  it('ecarte le martelement au titre du bruit, comme le rire', () => {
    expect(isNoise('asdfghjkl')).toBe(true);
    expect(isNoise('hola amigos')).toBe(false);
  });
});

describe('hasBlockedKeyword', () => {
  const s = (blockedKeywords: string[]) => ({ ...defaultSettings(), blockedKeywords });
  it('matches case-insensitively as a substring', () => {
    expect(hasBlockedKeyword('!FISH', s(['!fish']))).toBe(true);
    expect(hasBlockedKeyword('!fish 3', s(['!fish']))).toBe(true);
    expect(hasBlockedKeyword('hi covfefe', s(['!fish']))).toBe(false);
    expect(hasBlockedKeyword('anything', s(['']))).toBe(false);
  });

  // The help says each line is a word or a phrase. As a substring, "rat"
  // hid "congrats" and "pirate".
  it('matches a whole word, not a piece of one', () => {
    expect(hasBlockedKeyword('congrats on the win', s(['rat']))).toBe(false);
    expect(hasBlockedKeyword('pirate ship lol', s(['rat']))).toBe(false);
    expect(hasBlockedKeyword('rat!', s(['rat']))).toBe(true);
    expect(hasBlockedKeyword('RAT run', s(['rat']))).toBe(true);
    expect(hasBlockedKeyword('you are a dirty rat', s(['dirty rat']))).toBe(true);
    expect(hasBlockedKeyword('baat se', s(['bat']))).toBe(false);
  });

  it('keeps a word whole in scripts that mark word ends with signs', () => {
    expect(hasBlockedKeyword('वो बातें करता है', s(['बात']))).toBe(false);
    expect(hasBlockedKeyword('यह बात सही है', s(['बात']))).toBe(true);
  });

  // No spaces between words in these scripts, so a whole-word rule would never
  // match inside a sentence: they keep the substring match.
  it('keeps the substring match for scripts written without spaces', () => {
    expect(hasBlockedKeyword('お前死ねよ', s(['死ね']))).toBe(true);
    expect(hasBlockedKeyword('ไอ้ควายเอ๊ย', s(['ควาย']))).toBe(true);
  });

  it('folds case the way the rest of the filters do', () => {
    expect(hasBlockedKeyword('İstanbul bugün', s(['istanbul']))).toBe(true);
  });
});

// A one-word East Asian answer is a word, and the repeated-character rule took
// every one of these as noise; the default length of 2 dropped the single ones
// before that. Laughter and crying marks in the same scripts must still go.
describe('isNoise and chatLength, one-word CJK answers', () => {
  const words = ['好', '对', '是', '네', '헐', '对对对', '好好', '네네', '嗯嗯'];
  for (const w of words) {
    it(`lets ${w} through`, () => {
      expect(isNoise(w)).toBe(false);
      expect(chatLength(w)).toBeGreaterThanOrEqual(2);
    });
  }
  for (const n of ['草草', '草草草', 'ㅠㅠ', 'ㅜㅜ', 'ーーー', '哈', '呜呜呜', 'ㅋㅋㅋ', 'ㅇㅇ', 'wwww', '!!!']) {
    it(`still skips ${n}`, () => expect(isNoise(n)).toBe(true));
  }
  it('counts like before outside those scripts', () => {
    expect(chatLength('ok')).toBe(2);
    expect(chatLength('😭')).toBe(2);
    expect(chatLength('你好')).toBe(4);
  });
});

// Each of these reached the provider as a lone message.
describe('isNoise, mixed-key laughter, scores and gamer tokens', () => {
  const noise = [
    'JAJSJAJSJAJ', 'jajsjajs', 'HAHAHSHAHSHA', 'ksksk', 'kkkj', 'hauhau', 'азаза', 'хд', 'kwkw',
    'awokawok', 'ワロタ', '笑死', 'xswl', 'อิอิ', '3:1', '8/10', '10/10', 'o7', 'o7 o7', '1v5', 'KEKWWWW',
    'wwwwwwww草',
  ];
  for (const n of noise) it(`skips ${n}`, () => expect(isNoise(n)).toBe(true));
  for (const s of ['jajaja que golazo', 'hasta luego', 'saja', 'o7 gg wp bro', '3:1 for them', 'ksksk que isso']) {
    it(`keeps ${s}`, () => expect(isNoise(s)).toBe(false));
  }
});

describe('trustedVerdict', () => {
  // The engine answers `en` for a good share of short traditional Chinese lines.
  it('drops an English verdict that the line itself contradicts', () => {
    expect(trustedVerdict('en', '這個問題很難')).toBeUndefined();
    expect(trustedVerdict('en-US', 'これはテスト')).toBeUndefined();
    expect(trustedVerdict('en', 'café time')).toBeUndefined();
  });
  it('keeps an English verdict on a line written in plain English letters', () => {
    expect(trustedVerdict('en', 'this is a test')).toBe('en');
    expect(trustedVerdict('en', 'gg wp 123')).toBe('en');
  });
  // Asked for traditional Chinese, the engine names the browser's first language instead (live, 2026-12-28).
  it('drops a verdict in a language that does not write Han for a line written in it', () => {
    expect(trustedVerdict('fr', '這個問題很難')).toBeUndefined();
    expect(trustedVerdict('de-DE', '殺人未遂')).toBeUndefined();
    expect(trustedVerdict('es', 'ㄅㄧㄚˋ')).toBeUndefined();
    expect(trustedVerdict('ko', '這個問題很難')).toBeUndefined();
  });
  it('keeps the verdict of a line that only quotes a character or two', () => {
    expect(trustedVerdict('fr', "c'est trop bien 哈哈")).toBe('fr');
    expect(trustedVerdict('es', 'jaja que bueno 草')).toBe('es');
  });
  it('still doubts a Chinese line with a Latin word in it', () => {
    expect(trustedVerdict('fr', '再開echo')).toBeUndefined();
    expect(trustedVerdict('fr', '鍋子拿了MVP')).toBeUndefined();
  });
  it('keeps a Korean verdict on Hanja written inside Korean', () => {
    expect(trustedVerdict('ko', '오늘 大박')).toBe('ko');
  });
  it('keeps every other verdict as it is', () => {
    expect(trustedVerdict('ja', '感謝')).toBe('ja');
    expect(trustedVerdict('yue', '感謝')).toBe('yue');
    expect(trustedVerdict('fr', 'bonjour')).toBe('fr');
    expect(trustedVerdict('zh-TW', 'hello')).toBe('zh-TW');
    expect(trustedVerdict(undefined, '感謝')).toBeUndefined();
  });
});

describe('skipOnVerdictForStream', () => {
  // Invented lines. A Han-only line that no character rule named: only the engine verdict and the stream can speak.
  const hanOnly = '今日'; // two Han characters shared by Chinese and Japanese
  it('does not skip a Han-only line on a Japanese verdict in a Chinese stream', () => {
    expect(skipOnVerdictForStream('ja', 'ja', true, hanOnly, undefined, 'zh')).toBe(false);
  });
  it('does not skip a Han-only line on a Chinese verdict in a Japanese stream', () => {
    expect(skipOnVerdictForStream('zh', 'zh', true, hanOnly, undefined, 'ja')).toBe(false);
    expect(skipOnVerdictForStream('zh-tw', 'zh-tw', true, hanOnly, undefined, 'ja')).toBe(false);
  });
  it('skips a Han-only line when the verdict agrees with the stream', () => {
    expect(skipOnVerdictForStream('ja', 'ja', true, hanOnly, undefined, 'ja')).toBe(true);
    expect(skipOnVerdictForStream('zh', 'zh-tw', true, hanOnly, undefined, 'zh')).toBe(true);
  });
  it('does not skip a Han-only line when the stream is unknown', () => {
    expect(skipOnVerdictForStream('ja', 'ja', true, hanOnly, undefined, undefined)).toBe(false);
  });
  it('decides every other line as before', () => {
    expect(skipOnVerdictForStream('ja', 'ja', true, 'こんにちは', undefined, 'zh')).toBe(true); // kana
    expect(skipOnVerdictForStream('ja', 'ja', true, hanOnly, 'ja', 'zh')).toBe(true); // a sure hint
    expect(skipOnVerdictForStream('fr', 'ja', true, hanOnly, undefined, 'ja')).toBe(false); // other language
    expect(skipOnVerdictForStream('ja', 'ja', false, hanOnly, undefined, 'ja')).toBe(false); // the setting is off
  });
});

describe('skipOnHintForStream', () => {
  const hanOnly = '這個問題'; // Han only, named Traditional by the lists
  it('does not skip a Han-only line named Chinese in a Japanese stream', () => {
    expect(skipOnHintForStream('zh-tw', 'zh-tw', hanOnly, 'ja')).toBe(false);
    expect(skipOnHintForStream('zh', 'zh', hanOnly, 'ja')).toBe(false);
  });
  it('skips it in a Chinese or unknown stream, as before', () => {
    expect(skipOnHintForStream('zh-tw', 'zh-tw', hanOnly, 'zh')).toBe(true);
    expect(skipOnHintForStream('zh-tw', 'zh-tw', hanOnly, undefined)).toBe(true);
  });
  it('leaves a line with kana, another language and a different reader alone', () => {
    expect(skipOnHintForStream('ja', 'ja', 'こんにちは', 'zh')).toBe(true); // Japanese hint in a Chinese stream is not vetoed
    expect(skipOnHintForStream('zh-tw', 'ja', hanOnly, 'ja')).toBe(false); // not the reader's language anyway
    expect(skipOnHintForStream('zh-tw', 'zh-tw', hanOnly + 'あ', 'ja')).toBe(true); // kana in the line
  });
});

describe('Cantonese stream', () => {
  const han = '你而家去邊度';
  it('keeps a Traditional Han-only line for a Traditional reader, and reads it as Cantonese', () => {
    expect(skipOnHintForStream('zh-tw', 'zh-tw', han, 'zh', false)).toBe(true);
    expect(skipOnHintForStream('zh-tw', 'zh-tw', han, 'zh', true)).toBe(false);
    expect(sourceHintForStream('zh-tw', han, 'zh', true)).toBe('yue');
    expect(sourceHintForStream('zh-tw', han, 'zh', false)).toBe('zh-tw');
  });

  it('leaves other languages and scripts alone', () => {
    expect(skipOnHintForStream('zh-tw', 'zh-tw', 'hello 你好', 'zh', true)).toBe(true);
    expect(sourceHintForStream('zh', han, 'zh', true)).toBe('zh');
    expect(skipOnHintForStream('ja', 'ja', han, 'zh', true)).toBe(true);
  });

  it('does not skip a Han-only line the engine calls Chinese', () => {
    expect(skipOnVerdictForStream('zh', 'zh-tw', true, han, undefined, 'zh', false)).toBe(true);
    expect(skipOnVerdictForStream('zh', 'zh-tw', true, han, undefined, 'zh', true)).toBe(false);
  });
});

// Google translates "1.5x" as "1,5x" and names it Maori: a line and a badge that say nothing.
describe('isNoise, an amount', () => {
  it.each(['x2', '2x', '1.5x', '200k', '100k!!', '4K', '1080p', '1080p60', '100%', '+100', '$20', '10€', '~50', '1 000 €'])('leaves %s as typed', (line) => {
    expect(isNoise(line)).toBe(true);
  });

  it.each(['3rd', '2 min', '10 euros', '4 life', 'gr8', '200k views', '5 de', '100円', '10만', 'l8r'])('still translates %s', (line) => {
    expect(isNoise(line)).toBe(false);
  });
});

// Spammers write round a blocked word: a letter held, a digit or a sign for a letter, a tail of digits.
describe('hasBlockedKeyword, a word in disguise', () => {
  const hides = (word: string, text: string) => hasBlockedKeyword(text, { ...defaultSettings(), blockedKeywords: [word] });
  const taken: [string, string[]][] = [
    ['fish', ['fiiish', 'FIIISH', 'f1sh', 'f!sh', 'fish22', 'go f1shhh now']],
    ['casino', ['c@sino', 'casinò', 'CASINÒ', 'casino777', 'c4s1n0', '$ casin0!', 'casinooooo']],
    ['viewbot*', ['viewbots', 'viewbotting', 'viewbot', 'v1ewbotting']],
    ['good game', ['g00d game', 'good gaaame', 'good game2']],
    ['!fish', ['!f1sh', '!fiiish']],
    ['bat', ['baaat', 'battt']],
    ['loss', ['l0ss', '1oss', 'losssss']],
    ['spam*', ['spammer', '$pamming']],
    ['バカ', ['このバカ野郎']],
    ['777', ['win 777 now']],
  ];
  for (const [word, lines] of taken) for (const l of lines) it(`${word} takes "${l}"`, () => expect(hides(word, l)).toBe(true));

  const left: [string, string[]][] = [
    // Twice is another word, three times is the same one held.
    ['bat', ['baat', 'b4t', 'bát', 'bat2', 'batman']],
    ['rat', ['congrats', 'pirate', 'r4t']],
    // Not one real letter left: a score, a year, a price.
    ['loss', ['1055', '1 055', 'lose']],
    ['bill', ['8111']],
    ['taxi', ['tax!', 'no tax! today']],
    ['fish', ['fisherman', 'selfish', 'fiish']],
    // An accent the reader typed is a letter they asked for.
    ['schön', ['schon']],
    ['viewbot*', ['review', 'myviewbots']],
    // Too short a start would take half the chat: the star is then a plain character.
    ['a*', ['anything', 'a']],
    ['*', ['anything']],
    ['777', ['7777', 'lll']],
  ];
  for (const [word, lines] of left) for (const l of lines) it(`${word} leaves "${l}"`, () => expect(hides(word, l)).toBe(false));

  it('keeps a short start with its star as it was typed', () => {
    expect(hides('a*', 'you a* there')).toBe(true);
  });

  it('reads the longest line in no time, whatever the word', () => {
    const t0 = performance.now();
    for (const line of ['1'.repeat(500), 'il'.repeat(250), 'i'.repeat(500), 'o0'.repeat(250)]) {
      for (const word of ['illillillil', 'oooooooo', 'illicit illicit', 'lililili*']) hides(word, line);
    }
    expect(performance.now() - t0).toBeLessThan(500);
  });
});

describe('hasBlockedKeyword, what a disguise is not', () => {
  const hides = (word: string, text: string) => hasBlockedKeyword(text, { ...defaultSettings(), blockedKeywords: [word] });
  it('counts the letters before a star on the starred word, not on the whole entry', () => {
    expect(hides('what the f***', 'what the first one')).toBe(false);
    expect(hides('what the f***', 'what the f*** man')).toBe(true);
    expect(hides('free view*', 'free viewers here')).toBe(true);
  });
  it('takes an at sign at the start of a word for a name', () => {
    expect(hides('alex', '@lex hello')).toBe(false);
    expect(hides('free alex', 'free @lex')).toBe(false);
    expect(hides('alex', '@alex hello')).toBe(true);
    expect(hides('casino', 'c@sino')).toBe(true);
  });
  // A name is somebody else's word: only the very word blocked, and the whole name.
  it('takes in a name after an at sign only the exact word', () => {
    for (const text of ['@king99 gg', '@k1ng gg', '@kiiing gg', '@king_gg hi', '@the_king hi', 'gg @KING99']) expect(hides('king', text), text).toBe(false);
    for (const text of ['@king gg', 'gg @King!', '@king99 the king', 'k1ng', 'king99']) expect(hides('king', text), text).toBe(true);
    expect(hides('@king', '@king99')).toBe(false);
    expect(hides('@king', '@king')).toBe(true);
    expect(hides('shi*', '@shirley hi')).toBe(false);
    expect(hides('casino', 'c@sino99')).toBe(true);
    // An at sign after another sign is one more letter of the disguise.
    expect(hides('assault', 'a$$@ult')).toBe(true);
    expect(hides('salope', '$@lope')).toBe(true);
    // The rest of a phrase may still be disguised, and a star typed after a name is for names.
    expect(hides('free @king', 'fr33 @king')).toBe(true);
    expect(hides('free @king', 'fr33 @king99')).toBe(false);
    expect(hides('@viewbot*', 'follow @viewbot_12')).toBe(true);
    expect(hides('@viewbot*', 'follow @v1ewbot_12')).toBe(false);
    expect(hides('viewbot*', 'follow @viewbot_12')).toBe(false);
  });
  it('takes one star at the end for a joker, and several for the word as it was typed', () => {
    expect(hides('bit**', '100 bits thanks')).toBe(false);
    expect(hides('shi**', 'nice shirt')).toBe(false);
    expect(hides('bit**', 'you bit** go')).toBe(true);
    expect(hides('shi*', 'nice shirt')).toBe(true);
  });
  it('takes a bang or a bar at the start of a word for a command or a sign, not an i', () => {
    expect(hides('ideal', '!deal')).toBe(false);
    expect(hides('ideal', 'type !deal now')).toBe(false);
    expect(hides('ideal', '|deal')).toBe(false);
    expect(hides('ideal', '1deal')).toBe(true);
    expect(hides('ideal', 'ideal')).toBe(true);
    expect(hides('fish', 'f!sh')).toBe(true);
  });
  it('asks for as many held letters as were typed', () => {
    expect(hides('kkkkk', 'kkk')).toBe(false);
    expect(hides('kkkkk', 'kkkkkkk')).toBe(true);
    expect(hides('kkk', 'kkkkk')).toBe(true);
  });
  it('sticks digits to a letter, not to a digit', () => {
    expect(hides('level1', 'level10')).toBe(false);
    expect(hides('level1', 'level1 lol')).toBe(true);
    expect(hides('level1*', 'level10')).toBe(true);
    expect(hides('casino', 'casino777')).toBe(true);
    expect(hides('मुस्कुराती', 'मुस्कुराती99')).toBe(true);
  });
  it('wants a real letter in each disguised word', () => {
    expect(hides('loss gg', '1055 gg')).toBe(false);
    expect(hides('good loss', 'good 1055')).toBe(false);
    expect(hides('bill loss', '8111 l0ss')).toBe(false);
    expect(hides('bill loss', 'b1ll l0ss')).toBe(true);
  });
  it('stars shorter words where one sign says more', () => {
    expect(hides('광고*', '광고')).toBe(true);
    expect(hides('광고*', '광고입니다 여러분')).toBe(true);
    expect(hides('광*', '광고')).toBe(false);
    expect(hides('草*', '草生える')).toBe(true);
    expect(hides('广告*', '看广告吧')).toBe(true);
    expect(hides('ad*', 'adam')).toBe(false);
  });
  it('reads an accent written as a character of its own', () => {
    for (const word of ['casino', 'casinò', 'casinò'.normalize('NFD')]) {
      for (const text of ['casinò', 'casinò'.normalize('NFD')]) expect(hides(word, `il ${text} online`)).toBe(true);
    }
  });
});

describe('names pasted as addresses', () => {
  const s = { ...defaultSettings(), ignoreBots: true };
  const by = (username: string, over: Partial<typeof s>) => shouldDropByUserOrChannel({ username, channel: 'foo_bar', isBot: false }, { ...s, ...over });
  // Lists saved before addresses were understood hold them as they were typed.
  it('match in every list already saved', () => {
    expect(channelBlockedBy({ ...s, blacklistChannels: ['kick.com/foo_bar'] }, 'foo_bar')).toBe('channel_blacklisted');
    expect(channelBlockedBy({ ...s, whitelistChannels: ['https://www.twitch.tv/foo_bar'] }, 'foo_bar')).toBeUndefined();
    expect(by('Eve_1', { blacklistUsers: ['https://kick.com/eve-1'] })).toBe('user_blacklisted');
    expect(by('Eve_1', { extraBots: ['twitch.tv/eve_1'] })).toBe('bot');
  });
  it('do not match someone else, nor a line whose author is unknown', () => {
    expect(by('eve', { blacklistUsers: ['kick.com/adam'] })).toBeUndefined();
    expect(by('', { blacklistUsers: ['kick.com/category/x', ''] })).toBeUndefined();
  });
});

describe('isHiddenUser', () => {
  it('needs both the option and the name', () => {
    const s = { ...defaultSettings(), blacklistUsers: ['eve'] };
    expect(isHiddenUser('eve', s)).toBe(false);
    expect(isHiddenUser('Eve', { ...s, hideBlockedUsers: true })).toBe(true);
    expect(isHiddenUser('adam', { ...s, hideBlockedUsers: true })).toBe(false);
  });
});

describe('language lists and variants', () => {
  const allow = (code: string) => ({ ...defaultSettings(), sourceLangAllowlist: [code] });
  // The detector says "pt" for both Portuguese: "pt-br" alone let no Portuguese line through.
  it('the allowlist takes every variant of a language it names', () => {
    for (const [picked, said] of [['pt-br', 'pt'], ['pt', 'pt-br'], ['zh', 'zh-tw'], ['zh-tw', 'zh']] as const) {
      expect(shouldDropBySourceLang(said, allow(picked))).toBeUndefined();
    }
    expect(shouldDropBySourceLang('es', allow('pt-br'))).toBe('lang_not_allowed');
  });
  it('a language nobody could name is not outside the allowlist', () => {
    expect(shouldDropBySourceLang(undefined, allow('ja'))).toBeUndefined();
    expect(shouldDropBySourceLang('auto', allow('ja'))).toBeUndefined();
  });
  it('the languages already read: one Portuguese, two written Chinese', () => {
    const read = (code: string) => ({ ...defaultSettings(), readLangs: [code] });
    expect(isReadLang('pt', read('pt-br'))).toBe(true);
    expect(isReadLang('zh-tw', read('zh'))).toBe(false);
    expect(isReadLang('es', read('es'))).toBe(true);
    expect(isReadLang(undefined, read('es'))).toBe(false);
    expect(isReadLang('es', defaultSettings())).toBe(false);
  });
});

describe('hasBlockedKeyword, several words on one line', () => {
  const hides = (entry: string, text: string) => hasBlockedKeyword(text, { ...defaultSettings(), blockedKeywords: [entry] });

  it('takes each side of a comma as a word of its own', () => {
    for (const entry of ['fish, spam', 'fish,spam', ' fish , , spam,', 'fish، spam', 'fish，spam', 'fish、spam']) {
      expect(hides(entry, 'go fish now'), entry).toBe(true);
      expect(hides(entry, 'this is spam'), entry).toBe(true);
      expect(hides(entry, 'hello, you'), entry).toBe(false);
    }
    expect(hides('good game, viewbot*', 'viewbots here')).toBe(true);
    expect(hides('good game, viewbot*', 'good luck')).toBe(false);
  });

  it('keeps the comma of a number', () => {
    expect(hides('10,000 viewers', 'get 10,000 viewers')).toBe(true);
    expect(hides('10,000 viewers', 'top 10')).toBe(false);
  });

  it('cuts a line that holds an emoji, and keeps the emoji as an entry', () => {
    const entry = 'fish, \u{1F41F}, spam';
    expect(hides(entry, 'go fish now')).toBe(true);
    expect(hides(entry, 'this is spam')).toBe(true);
    expect(hides(entry, 'look \u{1F41F}')).toBe(true);
    expect(hides(entry, 'hello, you')).toBe(false);
    expect(splitWords(entry)).toEqual(['fish', '\u{1F41F}', 'spam']);
    expect(splitWords('fish, :,)')).toEqual(['fish']);
  });

  it('cuts at a comma between words with digits, and keeps it only in a number in groups of three', () => {
    expect(splitWords('bet365,1xbet')).toEqual(['bet365', '1xbet']);
    expect(hides('bet365,1xbet', 'try 1xbet now')).toBe(true);
    expect(splitWords('10,000 viewers')).toEqual(['10,000 viewers']);
    expect(splitWords('1,000,000')).toEqual(['1,000,000']);
    expect(splitWords('bet365,1xbet,casino777')).toEqual(['bet365', '1xbet', 'casino777']);
  });

  it('keeps a decimal comma, which cut would block every bare number', () => {
    expect(splitWords('odds 2,5')).toEqual(['odds 2,5']);
    expect(hides('odds 2,5', 'top 5 plays')).toBe(false);
    expect(splitWords('3,5, spam')).toEqual(['3,5', 'spam']);
  });

  it('keeps a number with a full-width or Arabic comma, and still cuts at the enumeration comma', () => {
    expect(splitWords('10\uFF0C000 viewers')).toEqual(['10\uFF0C000 viewers']);
    expect(hides('10\uFF0C000 viewers', 'top 10')).toBe(false);
    expect(splitWords('\u0661\u0660\u060C\u0660\u0660\u0660')).toEqual(['\u0661\u0660\u060C\u0660\u0660\u0660']);
    expect(splitWords('fish\uFF0Cspam')).toEqual(['fish', 'spam']);
    expect(splitWords('10\u3001000')).toEqual(['10', '000']);
  });

  it('keeps a word made of symbols, and drops only punctuation alone', () => {
    expect(splitWords('fish, $$$')).toEqual(['fish', '$$$']);
    expect(splitWords('spam, \u2605')).toEqual(['spam', '\u2605']);
    expect(splitWords('fish, :, )')).toEqual(['fish']);
    expect(splitWords(':,)')).toEqual([':,)']);
  });

  it('keeps a flag as an entry', () => {
    expect(splitWords('spam, \u{1F1F7}\u{1F1FA}')).toEqual(['spam', '\u{1F1F7}\u{1F1FA}']);
    expect(splitWords('\u{1F1F7}\u{1F1FA}, \u{1F1FA}\u{1F1E6}')).toEqual(['\u{1F1F7}\u{1F1FA}', '\u{1F1FA}\u{1F1E6}']);
    expect(hides('spam, \u{1F1F7}\u{1F1FA}', 'go \u{1F1F7}\u{1F1FA}')).toBe(true);
  });

  it('hides nothing for a line of commas alone', () => {
    expect(hides(' , ,', 'hello, you')).toBe(false);
  });
});

describe('hasBlockedKeyword, the same letters written otherwise', () => {
  const hides = (word: string, text: string) => hasBlockedKeyword(text, { ...defaultSettings(), blockedKeywords: [word] });

  it('finds in capitals a word whose capitals are other letters', () => {
    expect(hides('scheiße', 'SO EINE SCHEISSE')).toBe(true);
    expect(hides('sıkıcı', 'BU ÇOK SIKICI')).toBe(true);
    expect(hides('spaß', 'SPASS*')).toBe(true);
  });

  it('finds a word that has both a ß and a real ss', () => {
    expect(hides('große klasse', 'GROSSE KLASSE')).toBe(true);
    expect(hides('große klasse', 'das ist GROSSE klasse')).toBe(true);
    expect(hides('schlossstraße', 'SCHLOSSSTRASSE 5')).toBe(true);
    expect(hides('schussgröße', 'SCHUSSGRÖSSE')).toBe(true);
    expect(hides('fußstapfen', 'FUSSSTAPFEN')).toBe(true);
    expect(hides('große klasse', 'GROSE KLASSE')).toBe(false);
    expect(hides('spaß', 'SPASSS')).toBe(false);
  });

  it('still takes small letters for what they are', () => {
    expect(hides('scheiße', 'so eine scheisse')).toBe(false);
    expect(hides('sık', 'sik')).toBe(false);
    expect(hides('sikici', 'BU ÇOK SIKICI')).toBe(true);
  });

  it('does not cut an emoticon at its comma, whose signs are in half the chat', () => {
    expect(hides(':,)', 'see you there :)')).toBe(false);
    expect(hides(':,)', 'what a game :,)')).toBe(true);
    expect(hides(':,(', 'really?: (yes)')).toBe(false);
    expect(hides('fish, spam,', 'no spam here')).toBe(true);
  });

  it('keeps Korean letters typed one by one apart', () => {
    expect(hides('ㅋㅋ*', 'ㅋㅋㅠㅠ')).toBe(true);
    expect(hides('아ㅋㅋ*', '아ㅋㅋㅏ')).toBe(true);
  });

  it('finds a word in the bold or wide letters spammers paste', () => {
    expect(hides('casino', 'best 𝗖𝗮𝘀𝗶𝗻𝗼 here')).toBe(true);
    expect(hides('casino', 'best ｃａｓｉｎｏ here')).toBe(true);
    expect(hides('バカ', 'ﾊﾞｶ')).toBe(true);
    expect(hides('casino', 'best 𝗽𝗶𝘇𝘇𝗮 here')).toBe(false);
  });

  it('takes a sign beside a word for a sign, not for letters', () => {
    for (const line of ['casino™', '´casino´', '¨casino¨']) expect(hides('casino', line)).toBe(true);
  });

  it('leaves the names after an at sign as they are', () => {
    for (const line of ['@KING_SIKICI hi', '@SIKICI_99 hi']) expect(hides('sıkıcı', line)).toBe(false);
    for (const line of ['@SPASS_99 hi', '@MISS_SPASS hi']) expect(hides('spaß', line)).toBe(false);
  });

  it('forgets the characters nobody sees in a word copied from the chat', () => {
    expect(hides('ca\u00ADsino\u200B', 'best casino')).toBe(true);
  });
});

describe('letters whose mark is not an accent for Unicode', () => {
  it.each([['latwo', 'łatwo'], ['zolw', 'żółw'], ['KIZ', 'kız'], ['isik', 'ışık'], ['nasilsin', 'nasılsın'], ['smor', 'smør']])(
    'reads "%s" and "%s" as the same line',
    (typed, back) => expect(readsTheSame(back, typed)).toBe(true),
  );
  // "ﾅｲｽ" came back as "ナイス" and was shown as a translation.
  it.each([['ﾅｲｽ', 'ナイス'], ['ｶﾞﾝﾊﾞﾚ!', 'ガンバレ！'], ['ＮＩＣＥ', 'nice'], ['Nike™', 'Nike']])('reads "%s" and "%s", narrow or wide, as the same line', (typed, back) =>
    expect(readsTheSame(back, typed)).toBe(true),
  );
  it.each([['ﾊｽ', 'バス'], ['kız', 'kaz'], ['łatwo', 'ładno'], ['соль', 'соло']])('tells "%s" from "%s"', (a, b) => expect(readsTheSame(a, b)).toBe(false));

  it.each([['lodz', 'jadę do łodz'], ['wloski', 'Włoski stream']])('finds the blocked word "%s" in "%s"', (word, line) =>
    expect(hasBlockedKeyword(line, { ...defaultSettings(), blockedKeywords: [word] })).toBe(true),
  );
  it('leaves a short word to its exact letters', () =>
    expect(hasBlockedKeyword('kız geldi', { ...defaultSettings(), blockedKeywords: ['kiz'] })).toBe(false));
});

// Two letters in Turkish, and two words: "sıktı" is "annoyed", with an i it is an insult.
describe('a blocked word and the Turkish ı', () => {
  const blocks = (word: string, line: string): boolean => hasBlockedKeyword(line, { ...defaultSettings(), blockedKeywords: [word] });
  it.each([['sikti', 'canımı sıktı'], ['siktir', 'sıktır onu'], ['sikici', 'çok sıkıcı'], ['sıktı', 'sikti'], ['sıktı', 'SİKTİ']])('"%s" leaves "%s"', (word, line) => expect(blocks(word, line)).toBe(false));
  it.each([['sikti', 'SİKTİ'], ['Sİktİ', 'sikti'], ['sıktı', 'CANIMI SIKTI'], ['sıktı', 'Canımı Sıktı'], ['sikti', 'SIKTI']])('"%s" still hides "%s"', (word, line) => expect(blocks(word, line)).toBe(true));
});

it.each([['es-419', 'es'], ['zh-CN', 'zh'], ['zh-Hant', 'zh-tw'], ['en-GB', 'en'], ['pt_BR', 'pt']])('counts a line in %s as already read when the list says it another way', (listed, said) =>
  expect(isReadLang(said, { ...defaultSettings(), readLangs: [listed] })).toBe(true),
);

it.each([['iw', 'he'], ['nb', 'no'], ['pt_BR', 'pt'], ['zh-CN', 'zh']])('lets a line through when the only languages to translate name it "%s" (%s)', (listed, said) =>
  expect(shouldDropBySourceLang(said, { ...defaultSettings(), sourceLangAllowlist: [listed] })).toBeUndefined(),
);

describe('the edges a mutation pass found unheld', () => {
  it('doubts a third language only on a few words of the channel alphabet', () => {
    // A verdict of its own, English or unnamed is never doubted; neither is a longer line.
    for (const said of ['auto', 'en', 'de-DE']) expect(isDoubtfulVerdict(said, 'ja genau', 'de'), said).toBe(false);
    expect(isDoubtfulVerdict('et', 'eins zwei drei', 'de')).toBe(true);
    expect(isDoubtfulVerdict('et', 'eins zwei drei vier', 'de')).toBe(false);
    // Japanese typed in Latin letters is read by its own words.
    expect(isDoubtfulVerdict('ja', 'konnichiwa', 'de')).toBe(false);
    expect(isDoubtfulVerdict('ja', 'genau', 'de')).toBe(true);
    // On an English channel a language of the list is taken at its word.
    expect(isDoubtfulVerdict('et', 'ja genau', 'en')).toBe(false);
    expect(isDoubtfulVerdict('ha', 'ja genau', 'en')).toBe(true);
    // Another alphabet than the channel's is no misread of its chat.
    expect(isDoubtfulVerdict('et', 'привет', 'de')).toBe(false);
    expect(isDoubtfulVerdict('et', 'ja', 'ja')).toBe(false);
    expect(isDoubtfulVerdict('et', 'ja', 'ko')).toBe(false);
  });

  it('takes three stretched copies of one word as the word, and two different lines as two', () => {
    expect(trimForEngine('FUGA FUGAAAA FUGAA FUGA')).toBe('FUGA');
    expect(trimForEngine('GO GOO GOOO')).toBe('GO GOO GOOO');
    expect(trimForEngine('abc abcc abd')).toBe('abc abcc abd');
    // A repeated unit of two characters stays as typed: "ja ja ja" must not become "ja".
    expect(trimForEngine('no no no ok')).toBe('no no no ok');
    expect(trimForEngine('vem vem vem ve')).toBe('vem');
  });

  it('keeps the distinct words of a line that is mostly repeats, from eight words on', () => {
    // Four words kept out of eight is over the share; two out of eight is under it.
    expect(trimForEngine('yo quiero yo quiero yo quiero yo quiero remix')).toBe('yo quiero remix');
    expect(trimForEngine('yo quiero el remix yo quiero el remix')).toBe('yo quiero el remix yo quiero el remix');
  });

  it('drops a word of junk after an emoji only when it has one letter or three and more', () => {
    expect(trimForEngine('te amo 👺 qqq')).toBe('te amo');
    expect(trimForEngine('te amo 👺 si')).toBe('te amo 👺 si');
  });
});
