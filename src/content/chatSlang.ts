import { MAX_TEXT_LENGTH } from '~/shared/constants';
import { MARK_SOURCE } from '~/shared/links';
import { foldCase } from '~/shared/normalize';
import { SPELLED_OUT, spellOutAbbreviations } from './abbreviations';
import { ASIAN_LINES, ASIAN_LINES_AT_HOME, sayAsianSlang } from './asianSlang';

/**
 * Chat slang of languages other than English, said plainly in the same language before the line goes to
 * the engine: Google reads "oh la vache" as "oh the cow", "sem som" as Slovak for "I'm here", "que onda" as "what a
 * wave". English has its own table (abbreviations.ts). The message on screen is never touched.
 *
 * Every entry was compared before and after on the free Google endpoint (2026-12-24), into English and
 * French, or Spanish for the French ones. Kept only where the first answer was wrong, untranslated or
 * literal, and the second one right. One reader judged them, on the expression alone or in 45 sentences
 * written for it: no blind judges and no real chat lines, unlike `slk` and `pqp` in abbreviations.ts.
 * An ordinary message spoiled costs more than slang missed, so each entry had to hold against ordinary
 * messages too. Left out for failing that: "la vache" (a cow on screen), "c'est mort", "foda" and 绝了 (great, or
 * rough), "nossa senhora", "jogou muito", "que pedo", "magari", "efsane" (a rarity), "elo" (a rating), "tg", 牛, 菜, and what
 * Google already gets ("tjrs").
 */

/**
 * Words replaced inside a sentence, only when the sentence is sure to be in that language. Not `dsl` (a line
 * to the internet), `jsp` (a web page), `ntp`, `blz` (a game studio), `flw` (a follow), `mds` (a ministry) or `kp` (hit points): alone on a line
 * they are slang, there they may not be. `mds` and `kp` are read in `ABBREVIATED`, where the words beside them settle it.
 */
const WORDS: Record<string, Record<string, string>> = {
  fr: {
    tkt: "ne t'inquiète pas", tqt: "ne t'inquiète pas", jpp: "je n'en peux plus", osef: "on s'en fiche",
    askip: "à ce qu'il paraît", ptn: 'putain', frr: 'frère', reuf: 'frère',
  },
  es: { tqm: 'te quiero mucho', nmms: 'no lo puedo creer' },
  pt: { vlw: 'valeu' },
  de: { vllt: 'vielleicht', iwie: 'irgendwie' },
  it: { nn: 'non', tvb: 'ti voglio bene' },
  tr: { nbr: 'ne haber', mrb: 'merhaba' },
  pl: { wgl: 'w ogóle' },
};

/**
 * Chat spelling said in full, under the same condition. Portuguese (its first four lines), French, Dutch, Turkish (its first) and
 * Romanian were measured by the maintainer on 547 test lines, two blind judges: better on 269, worse on 50, all five languages gain. That judged the languages, not each word (some of those are left out here), so a word
 * is here only with two pages that give it and one reading in a chat. The pages, and the words left out and why:
 * docs/chat-abbreviations.md. The rest (2026-12-28) starts from what the chat writes, was read before and after by two blind
 * judges on lines drawn at random, and has a page, or a corpus annotated by hand, for each word. `tt` and `td` are "tout, toute, toutes" and "tudo, todo": only where the next words tell.
 */
const ABBREVIATED: Record<string, Record<string, string>> = {
  pt: {
    tbm: 'também', oq: 'o que', agr: 'agora', hj: 'hoje', mto: 'muito', vcs: 'vocês', vdd: 'verdade', dnv: 'de novo',
    tamo: 'estamos', qm: 'quem', ngm: 'ninguém', qnd: 'quando', krl: 'caralho', carai: 'caralho', mn: 'mano',
    'td bem': 'tudo bem', 'td bom': 'tudo bom', 'td certo': 'tudo certo', 'td isso': 'tudo isso',
    crl: 'caralho', mlk: 'moleque', mlks: 'moleques', nd: 'nada', msm: 'mesmo', gnt: 'gente', cmg: 'comigo', dms: 'demais',
    mds: 'meu Deus', vsf: 'vai se foder', tnc: 'vai tomar no cu', pprt: 'sério', sla: 'sei lá',
    sepa: 'talvez', sdds: 'saudades', ctz: 'com certeza', tlg: 'sabe', vei: 'mano', véi: 'mano', kd: 'cadê',
    jgr: 'jogar', brabo: 'incrível', resenha: 'diversão', paia: 'ruim', tropa: 'galera',
  },
  es: {
    we: 'bro', wey: 'bro', kbron: 'cabrón', mrd: 'mierda', mrda: 'mierda', vrg: 'verga', vrga: 'verga', alv: 'a la verga',
    hdp: 'hijo de puta', ptm: 'joder', ctm: 'joder', csm: 'joder', pta: 'puta', pto: 'puto', nms: 'no lo puedo creer', 'no mames': 'no lo puedo creer',
    'la neta': 'la verdad', vdd: 'verdad', nd: 'nada', ns: 'no sé', esq: 'es que', esque: 'es que', qn: 'quien', dsp: 'después', ps: 'pues',
    ke: 'que', bn: 'bien', tkm: 'te quiero mucho', manco: 'noob',
  },
  de: {
    eig: 'eigentlich', eigtl: 'eigentlich', jz: 'jetzt', jtz: 'jetzt', nd: 'nicht', ned: 'nicht', ka: 'keine Ahnung', kp: 'keine Ahnung',
    vll: 'vielleicht', wsl: 'wahrscheinlich', zsm: 'zusammen', iwo: 'irgendwo', iwas: 'irgendwas', iwer: 'irgendwer', iwann: 'irgendwann',
    mmn: 'meiner Meinung nach', kb: 'kein Bock', wasn: 'was denn', gn8: 'gute Nacht', gz: 'Glückwunsch', digga: 'Bruder', diggah: 'Bruder',
    digger: 'Bruder', bre: 'Bruder', alda: 'Alter', safe: 'sicher', unnormal: 'extrem',
  },
  ru: {
    мб: 'может быть', хз: 'не знаю', скок: 'сколько', скока: 'сколько', ток: 'только', тока: 'только', прост: 'просто', тож: 'тоже', эт: 'это',
    ваще: 'вообще', сча: 'сейчас', крч: 'короче', поч: 'почему', лан: 'ладно', пон: 'понятно',
    всм: 'в смысле', пж: 'пожалуйста', плз: 'пожалуйста', плиз: 'пожалуйста', спс: 'спасибо', ку: 'привет', дароу: 'привет',
    'с др': 'с днём рождения', офк: 'конечно', бтв: 'кстати', рил: 'реально', рофл: 'шутка', рофлит: 'шутит', збс: 'отлично', ппц: 'пиздец',
    впадлу: 'лень', анлак: 'невезение', го: 'давай', акк: 'аккаунт', тг: 'телеграм', ии: 'ИИ', лудик: 'лудоман', лудка: 'азартная игра', деп: 'депозит',
    катка: 'игра', катку: 'игру', катке: 'игре', катки: 'игры', каток: 'игр',
  },
  pl: {
    beka: 'śmieszne', 'beka z': 'śmiech z', 'beka ze': 'śmiech ze', rel: 'zgadzam się', wsm: 'w sumie', zw: 'zaraz wracam', nwm: 'nie wiem', okurwa: 'o kurwa', mordo: 'stary',
  },
  fr: {
    bcp: 'beaucoup', mtn: 'maintenant', dcp: 'du coup', ducoup: 'du coup', qd: 'quand', vrm: 'vraiment', msg: 'message',
    trkl: 'tranquille', stv: 'si tu veux', jsuis: 'je suis', jvais: 'je vais', jcrois: 'je crois', jpense: 'je pense',
    jveux: 'je veux', jme: 'je me',
    'en sah': 'franchement', 'sah quel plaisir': 'franchement quel plaisir', "t'es sah": "t'es sérieux",
    'tt le monde': 'tout le monde', 'tt le temps': 'tout le temps', 'tt ça': 'tout ça', 'tt ca': 'tout ça', 'tt seul': 'tout seul',
    'tt de suite': 'tout de suite', "tt à l'heure": "tout à l'heure", "tt a l'heure": "tout à l'heure", 'tt va bien': 'tout va bien', 'pas du tt': 'pas du tout',
  },
  nl: {
    gwn: 'gewoon', sws: 'sowieso', idd: 'inderdaad', wrm: 'waarom', vgm: 'volgens mij', eig: 'eigenlijk', ipv: 'in plaats van',
    kheb: 'ik heb', waggie: 'auto', goe: 'goed',
  },
  tr: {
    knk: 'kanka', amk: 'amına koyayım', olm: 'oğlum', geliyo: 'geliyor', diyo: 'diyor', oluyo: 'oluyor', bişi: 'bir şey',
    tmm: 'tamam', cnm: 'canım', moruk: 'kanka',
  },
  ro: { plm: 'pula mea', nush: 'nu știu', bn: 'bine', mn: 'mine' },
  // Kept by what each word alone changes on Google, against the lines written in full by hand (docs/chat-abbreviations.md).
  vi: {
    khum: 'không', hok: 'không', hong: 'không', r: 'rồi', rùi: 'rồi', ròi: 'rồi', gòi: 'rồi', z: 'vậy', v: 'vậy', zậy: 'vậy', zị: 'vậy',
    j: 'gì', t: 'tôi', b: 'bạn', mk: 'mình', ng: 'người', ngta: 'người ta', nta: 'người ta', mn: 'mọi người', mng: 'mọi người', ae: 'anh em', cta: 'chúng ta',
    vk: 'vợ', ck: 'chồng', ny: 'người yêu', cx: 'cũng', nma: 'nhưng mà', nhma: 'nhưng mà', trc: 'trước', hqua: 'hôm qua', lm: 'làm', ms: 'mới', vs: 'với', nx: 'nữa',
    nch: 'nói chuyện', ns: 'nói', bt: 'biết', bít: 'biết', bth: 'bình thường', iu: 'yêu', thui: 'thôi', zui: 'vui', xl: 'xin lỗi', sn: 'sinh nhật', qtam: 'quan tâm',
    cty: 'công ty', đt: 'điện thoại', đ: 'đéo', vl: 'vãi lồn', vcl: 'vãi lồn',
  },
  id: {
    mabar: 'main bareng', gabut: 'bosan', baper: 'terbawa perasaan', bocil: 'anak kecil', bucin: 'budak cinta', anjir: 'astaga', njir: 'astaga', bjir: 'astaga', sotoy: 'sok tahu',
    komuk: 'muka', nolep: 'tidak punya kehidupan sosial', kuy: 'ayo', skuy: 'ayo', gws: 'cepat sembuh', bsk: 'besok', cupu: 'payah',
  },
};
/** Written so in Indonesian and Malay only. A short Indonesian line is seldom named: 3,840 of 4,909 real ones were not. */
const INDONESIAN_ALONE = /(?<![\p{L}\p{N}@#_])(?:mabar|gabut|baper|bocil|bucin|njir|bjir|sotoy|komuk|nolep)(?![\p{L}\p{N}_])/iu;

/** A whole line that is nothing else in any other language: read when nothing says its language, or the same. */
const LINES: Record<string, Record<string, string>> = {
  fr: {
    jpp: "je n'en peux plus", osef: "on s'en fiche", askip: "à ce qu'il paraît",
    bjr: 'bonjour', relou: 'pénible', cheh: "tu l'as bien mérité", 'mon reuf': 'mon frère', 'chui mort': 'je suis mort',
    'oh la vache': 'oh mon Dieu', 'de ouf': 'carrément',
    'pas ouf': 'pas très bon', "c'est pas ouf": "ce n'est pas très bon", "c'est pas terrible": "ce n'est pas très bon",
    'je me casse': "je m'en vais", 'casse toi': "va-t'en", 'casse-toi': "va-t'en",
    "j'ai le seum": 'je suis énervé', 'il a le seum': 'il est énervé', 'ca passe creme': 'ça passe sans problème', 'force a toi': 'bon courage',
    'rien a foutre': "je m'en fous", "c'est abuse": "c'est exagéré", 'ca lag': 'il y a du lag',
  },
  es: {
    'eres un crack': 'eres buenísimo', 'no mames': 'no lo puedo creer',
    nmms: 'no lo puedo creer', 'ni modo': 'no hay remedio', 'ya valio': 'ya se acabó todo',
    'de puta madre': 'buenísimo', 'la madre que me pario': 'no me lo puedo creer',
  },
  pt: {
    vlw: 'obrigado', vsf: 'vá se foder', nossa: 'meu Deus',
    'vc e foda': 'você é incrível', 'voce e foda': 'você é incrível',
    'caiu a live': 'a transmissão foi interrompida',
    'boa mano': 'muito bem, mano',
    'man do ceu': 'meu Deus',
  },
  de: { 'lauft bei dir': 'du machst das großartig', 'kein plan': 'keine Ahnung' },
  it: { 'sei scarso': 'giochi male' },
  pl: { nwm: 'nie wiem' },
  ru: { 'го катку': 'давай сыграем', 'лагает': 'есть лаги', 'жиза': 'знакомая ситуация' },
  id: { 'gas terus': 'ayo terus' },
  ja: {
    'ないす': 'ナイス', 'どんまい': '気にしないで', 'おつ': 'お疲れ様', 'りょ': '了解', 'わろた': '笑った', 'つよ': '強い',
    'それな': '本当にそう',
    // Measured 2026-12-28, into English and French: "Otsu", "Upotu", "Yaba", "Azasu", "Concha", "Kiccha", "Donmai", "Teetee", "grass".
    'おつです': 'お疲れ様です', 'おつー': 'お疲れ様', 'うぽつ': 'アップロードお疲れ様', 'わこつ': '配信お疲れ様', 'わこつです': '配信お疲れ様です',
    'やば': 'やばい', 'あざす': 'ありがとうございます', 'あざっす': 'ありがとうございます', 'おけ': 'オッケー',
    'こんちゃ': 'こんにちは', 'こんちゃー': 'こんにちは', 'ばんちゃ': 'こんばんは', 'ばんちゃー': 'こんばんは', 'きちゃ': '来た', 'きちゃー': '来た',
    'ドンマイ': '気にしないで', 'てぇてぇ': '尊い', 'てえてえ': '尊い',
    '草生える': '笑える', 'それは草': 'それは笑える', 'これは草': 'これは笑える', 'めっちゃ草': 'めっちゃ笑える', 'さすがに草': 'さすがに笑える', '普通に草': '普通に笑える', '草すぎる': '笑いすぎる',
  },
  ko: {
    '존버': '끝까지 버티자', '수고': '수고했어요', 'ㄹㅇ': '진짜',
    // Measured 2026-12-28: handed back as typed, or "I got king", "super cheap", "Nuclear fun".
    'ㄴㅇㅅ': '나이스',
    '갑분싸': '갑자기 분위기 싸해졌네', '킹받네': '열받네', '꿀잼': '정말 재밌어', '핵노잼': '정말 재미없어',
  },
  ar: { 'كفو': 'عمل رائع', 'والله قوي': 'إنه قوي حقا' },
};

/** English words alone on a line, which `englishInContext.ts` reads: "bet" and "based" are Dutch, Turkish or French elsewhere. */
const ENGLISH_ALONE = ['mb', 'stg', 'alr', 'nt', 'gm', 'lfg', 'sup', 'wb', 'tf', 'wtf', 'kms', 'bet', 'say less', 'based', 'facts', 'so real', 'no shot', 'be fr', 'bottled it', 'fair play', 'piss off', 'mogged', 'yapping', 'malding', 'crashout', 'ragebait', 'run it back'];

/**
 * A whole line that is also a word, a name or an abbreviation elsewhere ("boh" is God in Slovak, "dale" a
 * first name, "que mito" Spanish too): read only when the line or the channel is known to be in that language.
 */
const LINES_AT_HOME: Record<string, Record<string, string>> = {
  // "ig" alone may be Instagram, and "goat" the animal.
  en: Object.fromEntries([...SPELLED_OUT.keys(), ...ENGLISH_ALONE].filter((word) => word !== 'ig' && word !== 'goat').map((word) => [word, word])),
  fr: { balek: "je m'en fous", tkt: "ne t'inquiète pas", jsp: 'je ne sais pas', slt: 'salut', bsr: 'bonsoir', dsl: 'désolé', ptn: 'putain', frr: 'mon frère', nan: 'non', poto: 'mon ami', wesh: 'salut' },
  es: { 'que onda': 'qué tal', 'que manco': 'qué malo', 'que crack': 'qué bueno', manco: 'qué malo', dale: 'vamos', hostia: 'joder', ostia: 'joder', wey: 'amigo', ntp: 'no te preocupes', tqm: 'te quiero mucho', alv: 'a la mierda',
    mrd: 'mierda', ctm: 'mierda', ptm: 'joder', hdp: 'hijo de puta', nms: 'no lo puedo creer', 'la neta': 'la verdad', 'si we': 'sí, bro', 'no we': 'no, bro', we: 'bro',
    'a huevo': 'claro que sí', nel: 'no', chale: 'qué mal', 'que fome': 'qué aburrido', mancos: 'qué malos' },
  pt: { 'que mito': 'que lenda', eita: 'uau', 'manda salve': 'manda um alô', 'sem som': 'está sem som', flw: 'tchau', blz: 'tudo bem', tmj: 'estamos juntos', mds: 'meu Deus', sqn: 'só que não', bora: 'vamos',
    salve: 'olá', pprt: 'sério', crl: 'caralho', tnc: 'vai tomar no cu', sla: 'sei lá', ctz: 'com certeza', tlg: 'você sabe', sepa: 'talvez', mlk: 'moleque',
    resenha: 'que engraçado', 'que resenha': 'que engraçado', paia: 'que ruim', 'mó paia': 'muito ruim', 'bom dia tropa': 'bom dia, galera', 'boa noite tropa': 'boa noite, galera' },
  de: { digga: 'Bruder', kp: 'keine Ahnung', moin: 'hallo', servus: 'hallo',
    gz: 'Glückwunsch', gn8: 'gute Nacht', n8: 'gute Nacht', ka: 'keine Ahnung', kb: 'kein Bock', diggah: 'Bruder', 'digga was': 'Bruder, was', alda: 'Alter', bodenlos: 'unfassbar schlecht', ehre: 'Respekt' },
  it: { peccato: 'che peccato', boh: 'non lo so', tvb: 'ti voglio bene' },
  tr: { slm: 'selam', aga: 'kardeşim', kib: 'kendine iyi bak', nbr: 'ne haber', oha: 'vay canına',
    sa: 'selamün aleyküm', tmm: 'tamam', sg: 'siktir git', amk: 'amına koyayım', cnm: 'canım', dimi: 'değil mi' },
  pl: { nara: 'do zobaczenia', masakra: 'to jest straszne', zw: 'zaraz wracam',
    rel: 'zgadzam się', beka: 'śmieszne', 'ale beka': 'ale śmieszne', git: 'w porządku', 'git jest': 'jest w porządku', wsm: 'w sumie', okurwa: 'o kurwa', jprdl: 'ja pierdolę', sztos: 'super', mordo: 'stary' },
  ru: { 'красава': 'молодец', 'го': 'давай', 'изи': 'это было легко',
    'с др': 'с днём рождения', 'сдр': 'с днём рождения', 'ку': 'привет', 'ку всем': 'привет всем', 'всем ку': 'всем привет', 'ку чат': 'привет, чат', 'дароу': 'привет', 'го го': 'давай, давай',
    'пон': 'понятно', 'спс': 'спасибо', 'пж': 'пожалуйста', 'плиз': 'пожалуйста', 'мб': 'может быть', 'хз': 'не знаю', 'крч': 'короче', 'поч': 'почему', 'нзч': 'не за что', 'лан': 'ладно',
    'ппц': 'пиздец', 'збс': 'отлично', 'офк': 'конечно', 'рил': 'реально', 'рофл': 'шутка', 'анлак': 'не повезло', 'лудик': 'лудоман' },
  id: { semangat: 'tetap semangat', anjir: 'astaga', anjay: 'wow' },
  ja: { '乙': 'お疲れ様' },
};

const base = (code: string | undefined): string | undefined => code?.toLowerCase().split('-')[0];

/** As the tables write it: small letters, no Latin accents, a straight apostrophe, one space. */
const plainKey = (text: string): string =>
  foldCase(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').replace(/[’`]/g, "'").replace(/\s+/g, ' ');

const lineIndex = (tables: Record<string, Record<string, string>>): Map<string, [string, string][]> => {
  const index = new Map<string, [string, string][]>();
  for (const [lang, lines] of Object.entries(tables)) {
    for (const [said, plain] of Object.entries(lines)) index.set(plainKey(said), [...(index.get(plainKey(said)) ?? []), [lang, plain]]);
  }
  return index;
};
const merged = (...tables: Record<string, Record<string, string>>[]): Record<string, Record<string, string>> =>
  Object.fromEntries([...new Set(tables.flatMap(Object.keys))].map((lang) => [lang, Object.assign({}, ...tables.map((table) => table[lang]))]));
const ANYWHERE = lineIndex(merged(LINES, ASIAN_LINES));
const AT_HOME = lineIndex(merged(LINES_AT_HOME, ASIAN_LINES_AT_HOME));

const GLUED_LAUGH = /(?<=[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー])[wｗ]+$|(?<=\p{Script=Hangul})[ㅋㅎ]{2,}[ㅠㅜ]*$/u;

/**
 * The plain words of a line made of one slang expression, and its language, which the engine is told: alone,
 * "sem som" was read as Slovak. `known` is the looked-up language of the line, then the channel's: the first one
 * known decides, and another language than the table's leaves the line as typed. What stands around the words stays ("que onda?"), the marks inside an emoji included, and "nossaaaa" is read as "nossa".
 */
export function saySlangLine(text: string, known: (string | undefined)[]): { text: string; language: string } | undefined {
  const [, before = '', words = '', marks = ''] = /^([\s\p{P}\p{S}]*)([^]*?)((?:[\s\p{P}\p{S}]|\u200D|\u20E3|\uFE0F)*)$/u.exec(text) ?? [];
  if (!words || words.length > 40) return undefined;
  const key = plainKey(words);
  const home = known.map(base).find(Boolean);
  // "おつwww", "킹받네ㅋㅋ": the laugh is typed against the word.
  const laugh = GLUED_LAUGH.exec(words)?.[0] ?? '';
  for (const said of [key, key.replace(/(\p{L})\1{2,}/gu, '$1'), ...(laugh ? [plainKey(words.slice(0, -laugh.length))] : [])]) {
    const found = [...(ANYWHERE.get(said) ?? []), ...(home ? (AT_HOME.get(said) ?? []) : [])].find(([lang]) => !home || lang === home);
    if (found?.[0] === 'en') {
      // "np?" and "#ftw" stay there too.
      const plain = spellOutAbbreviations(text);
      return plain === text ? undefined : { text: plain, language: 'en' };
    }
    if (found) return { text: before + found[1] + laugh + marks, language: found[0] };
  }
  return undefined;
}

/** "ne te tkt pas", "jme tkt pas", "j'en jpp": a pronoun makes it a verb, where the whole clause would not fit. */
const VERB_BEFORE = String.raw`(?<!\p{L})(?:ne|te|me|se|je|tu|en|on|jme|jte)\s+`;
/** "tkt pas" is one expression at the end of what is said, or before a new clause or someone (a name or a link is a mark): elsewhere "pas" belongs to what follows ("tkt pas grave"). */
const TKT_PAS = String.raw`t[kq]t\s+pas(?=\s*(?:$|[\p{P}\p{S}]|${MARK_SOURCE})|\s+(?:[jtc]['’]|(?:je|tu|il|ils|on|ça va|ca va|mec|frr|frère|reuf|bro|poto|gros|mdr|lol)(?![\p{L}\p{N}])))`;
/** "tape !msg dans le chat": a command is typed as it is. */
const NO_COMMAND = String.raw`(?<!(?<![\p{L}\p{N}])!)`;
/** Accents typed apart from their letter, as Vietnamese keyboards do: "chu\u0301t" is one word, whose "t" stands alone for no one. */
const ACCENTS = String.raw`\u0300-\u036f`;
const WORD_RULES = new Map(
  Object.entries(WORDS).map(([lang, words]) => {
    const said = Object.keys(words).sort((a, b) => b.length - a.length);
    return [lang, new RegExp(String.raw`(?<![\p{L}\p{N}${ACCENTS}@#_'’.-])${NO_COMMAND}(?<!${lang === 'fr' ? VERB_BEFORE : '$^'})(?:${[...(lang === 'fr' ? [TKT_PAS] : []), ...said].join('|')})(?![\p{L}\p{N}${ACCENTS}_'’-])`, 'giu')] as const;
  }),
);

/** Not in a name, a hashtag, a link or a file. The longest first: "tt le monde" before any part of it. */
const ABBREVIATED_RULES = new Map(
  Object.entries(ABBREVIATED).map(([lang, words]) => {
    const said = Object.keys(words).sort((a, b) => b.length - a.length).map((w) => w.replace(/ /g, String.raw`\s+`).replace(/'/g, "['’]"));
    return [lang, new RegExp(String.raw`(?<![\p{L}\p{N}${ACCENTS}@#_'’./-])${NO_COMMAND}(?:${said.join('|')})(?![\p{L}\p{N}${ACCENTS}_'’/-]|\.[\p{L}\p{N}])`, 'giu')] as const;
  }),
);
const wordsIn = (words: string): string => String.raw`(?<!\p{L})(?:${words})`;
const endsWith = (words: string): RegExp => new RegExp(`${wordsIn(words)}$`, 'iu');
const startsWith = (words: string): RegExp => new RegExp(String.raw`^\s+(?:${words})(?!\p{L})`, 'iu');
/** "un nouveau vrm", "les derniers msg": at most one of these between the article and the word. */
const NEW = String.raw`(?:nouve(?:au|aux|l)|ancien|vieux|petit|grand|gros|beau|beaux|joli|propre)s?\s+`;
const RANKED = String.raw`(?:bon|mauvais|meilleur|premier|dernier|autre|vrai|m[eê]me|super|simple)s?\s+`;
const ONE = 'le|un|du|ce|cet|mon|ton|son|notre|votre|leur|quel|chaque|aucun';
const SEVERAL = 'les|des|mes|tes|ses|nos|vos|ces|leurs|quels|quelques|plusieurs';
const FILES = String.raw`fichiers?|mod[eè]les?|formats?|avatars?`;
/** What makes "vrm" an avatar's file and "dcp" a film's. "Du coup" often follows a number or "le même", so those say nothing of "dcp". */
const AN_AVATAR = endsWith(String.raw`(?:${FILES}|${ONE}|${SEVERAL}|de|deux|trois|\d+)\s+(?:${NEW}|${RANKED})?`);
const A_FILM = endsWith(String.raw`(?:${FILES}|${ONE}|${SEVERAL})\s+(?:${NEW})?`);
/** "des vrm bons joueurs" are really good players. */
const PRAISED = /^\s+(?:bon|bonne|beau|belle|beaux|grand|grande|gros|grosse|mauvais|mauvaise|petit|petite|vrai|vraie)s?\s+\p{L}/iu;
const MESSAGES = endsWith(String.raw`(?:${SEVERAL}|du|de|deux|trois|\d+)\s+(?:${NEW}|${RANKED})?`);
/** "mon forfait mtn", "chez mtn", "le réseau de mtn". "Compte" is also a verb ("ça compte bcp"): only after its article. */
const ACCOUNT = String.raw`cartes?|(?:${ONE}|${SEVERAL})\s+comptes?`;
const OF_A_COMPANY = endsWith(String.raw`(?:forfaits?|abonnements?|r[eé]seaux?|puces?|sim|chez|op[eé]rateurs?|${ACCOUNT})\s+(?:de\s+)?`);
const OF_A_BANK = endsWith(String.raw`(?:banques?|agences?|${ACCOUNT})\s+(?:de\s+)?`);
/** "il est en sah lui" is "sérieux"; before what it strengthens ("il est en sah trop fort"), "franchement" as elsewhere. */
const TO_BE = endsWith(String.raw`(?:es|est|suis|sont|jsuis|chuis?|[eé]tais|[eé]tait|sommes|[eê]tes|(?:es|est|sont|[eê]tes)-(?:tu|ils?|elles?|on|vous))(?:\s+(?:pas|plus|toujours|vraiment))?\s+`);
const SAID_OF_SOMEONE = new RegExp(String.raw`^\s*(?:$|[\p{P}\p{S}]|${MARK_SOURCE})|^\s+(?:lui|elles?|eux|toi|moi|nous|vous|l[aà]|ce|cet|cette|(?:les?|la)\s+(?:gars|mecs?|gens|meufs?|chat)|mecs?|gars|frr|fr[eè]re|reuf|bro|poto|gros|wesh|chat|ou|et|mais|quand|donc|alors|hein|mdr|ptdr|lol|avec)(?!\p{L})`, 'iu');

/** "4 ipv 6" compares two numbers, "ipv 6 dagen" counts days. With neither, or on a router, "ipv 6" is the internet protocol. */
const A_PROTOCOL = /^\s+v?[46](?![\p{L}\p{N}]|[.,:]\d)/u;
const COUNTED = /^\s+[46]\s+(?:rond(?:e|es|en|jes?)|dag(?:en)?|uur|uren|weken|maanden|jaar|minuten|min|seconden|spelers|keer|man|mensen|euro|levens|kills?|potjes?|games?|punten|wins|stuks|goals?|doelpunten|teams?)(?!\p{L})/iu;
const NETWORK = /(?<!\p{L})(?:router|modem|server|netwerk|internet|provider|dns|wifi|adres|vpn|poort)/iu;
const DUTCH_NUMBER = String.raw`\d+|een|één|(?:twee|drie|vier|vijf|zes|zeven|acht|negen|tien)|tweeën|drieën|vieren|vijven|zessen|zevenen|achten|negenen|tienen`;
const A_NUMBER = new RegExp(String.raw`(?<![\p{L}\p{N}])(?:${DUTCH_NUMBER})(?![\p{L}\p{N}])`, 'iu');
const NUMBER_JUST_BEFORE = new RegExp(String.raw`(?<![\p{L}\p{N}])(?:${DUTCH_NUMBER})(?:\s+\p{L}+)?\s+$`, 'iu');
function isProtocol(before: string, after: string): boolean {
  if (!A_PROTOCOL.test(after) || COUNTED.test(after)) return false;
  const rest = before.replace(/(?<!\p{L})ipv\s*[46]/giu, ' ');
  return !NUMBER_JUST_BEFORE.test(rest) && (NETWORK.test(before + after) || !A_NUMBER.test(rest));
}

/**
 * "vgm" is "volgens mij" and video game music. The first opens what is said ("vgm weet hij het niet"), ends it ("hij is
 * weg vgm") or follows the verb, or its subject ("dat heb je vgm al"). Anywhere else, and where the words are those of
 * something one has, seeks or hears, it stays as typed.
 */
const NL_SUBJECT = "ik|je|jij|u|hij|ie|ze|zij|we|wij|jullie|het|'t|dat|dit|er";
const NL_VERB = 'is|was|zijn|waren|ben|bent|heb|hebt|heeft|hebben|had|hadden|kan|kun|kunt|kunnen|kon|konden|moet|moeten|moest|moesten|mag|mogen|mocht|wil|wilt|willen|wou|wilde|wilden|zal|zul|zult|zullen|zou|zouden|ga|gaat|gaan|ging|gingen|doe|doet|doen|deed|kom|komt|komen|kwam|kwamen|word|wordt|worden|werd|werden|weet|wist|staat|stond|zit|zat|ligt|lag|hoort|hoeft|hoefde|blijft|bleef|krijgt|kreeg|werkt|werkte|duurt|duurde|klopt|maakt|begint|begon|loopt|liep|heet|heette|wint|won|winnen|verliest|verloor|verliezen|speel|speelt|spelen|speelde|slaapt|eet|kijkt|rijdt|vertrekt|stopt|start';
const NL = {
  verb: new RegExp(`${wordsIn(NL_VERB)}(?!\\p{L})`, 'iu'),
  justAfterVerb: endsWith(NL_VERB),
  afterVerb: endsWith(`${NL_VERB}|${NL_SUBJECT}`),
  clauseEnd: new RegExp(String.raw`[.,;:!?…()"\n]|\p{S}|\p{Extended_Pictographic}|${MARK_SOURCE}`, 'giu'),
  opener: endsWith('en|of|maar|want|dus|omdat|ja|nee|nou|oh|ah|ha(?:ha)+h?|lol|xd|idd|inderdaad|bro|broer|man|gast|jongens'),
  answer: endsWith('ja|nee'),
  end: new RegExp(String.raw`^\s*(?:$|[\p{P}\p{S}]|${MARK_SOURCE})|^\s+(?:maar|want|omdat|dus|en|of|hoor|toch|h[eè]|haha\p{L}*|lol|xd|man|gast|bro|broer|joh|ofzo)(?!\p{L})`, 'iu'),
  /** "ik luister graag vgm", "een soundtrack met vgm", "ik hou van retro vgm", in the same clause. */
  music: new RegExp(String.raw`${wordsIn(String.raw`luister\p{L}*|soundtracks?|playlists?|ost|hou(?:d|den|dt)?\s+(?:\p{L}+\s+){0,2}van|fan\s+van`)}(?!\p{L})`, 'iu'),
  madeOf: startsWith('muziek|concert|remix|nummers?|liedjes?|tracks?|covers?|albums?|componist|fans?|liefhebbers?|playlists?|soundtracks?|op\\s+(?:spotify|youtube|repeat)'),
  /** An article, an amount, a preposition, an adjective ("geweldige"), or one who seeks or knows it. */
  thing: endsWith(String.raw`de|die|deze|een|geen|mijn|jouw|onze|hun|welke|zulke|zo['’]n|wat|veel|weinig|(?:heb|hebt|heeft|nooit)\s+genoeg|(?<!niet\s)meer|beetje|naar|van|met|over|voor|op|bij|aan|uit|in|zonder|door|als|dan|tot|tussen|en|of|(?!(?:einde|ronde|seconde|orde|liefde|bende|code|game|time|update|online|live|route|stage)$)\p{L}{2,}[bcdfghjklmnpqrstvwxz]e|\p{L}*(?:mooi|goei|fraai)e|(?:draai|draait|draaien|zet|zoek|zoekt|zoeken|hoor|hoorde|horen|maak|maken|ken|kent|kennen|vind|vindt|vinden|haat|mis|missen|check)(?:\s+(?:ik|je|jij|u|hij|ze|zij|we|wij|jullie))?`),
  /** "de stream staat uit vgm": the end of the verb, not a preposition. */
  verbEnd: endsWith(String.raw`(?:staat|stond|gaat|ging|is|zit|doet|komt|valt)\s+(?:uit|aan|op|in|door)`),
  had: endsWith('is|was|zijn|heb|hebt|heeft|hebben|had|wil|wilt|willen|speel|speelt|spelen|speelde'),
  played: endsWith('speel|speelt|spelen|speelde'),
  away: startsWith('op|van|voor|uit|met|in|door|bij|als'),
  /** "vgm is echt heerlijk", "vgm is de mooiste muziek": said of the music. */
  described: new RegExp(String.raw`^\s+(?:is|was|blijft|klinkt)\s+(?:(?:(?:echt|zo|heel|erg|best|gewoon|altijd|ook|nog|super|wel|niet|toch|te|vaak)\s+)*(?!(?:${NL_SUBJECT})(?!\p{L}))\p{L}+\s*(?:$|[\p{P}\p{S}])|(?:de|het)\s+\p{L}+ste(?!\p{L})|(?:\p{L}+\s+){0,3}(?:favoriete?|muziek|genre)(?!\p{L}))`, 'iu'),
  /** "er is vgm in dit spel", "dat is vgm van vroeger". */
  there: endsWith(String.raw`(?:er|dit|dat)\s+(?:is|was|zit|zat)`),
  /** "ik heb vgm op mijn telefoon", "ik heb vgm aan staan". */
  owned: endsWith('heb|hebt|heeft|had'),
  kept: /^\s+(?:(?:op|van|voor|uit|met|in)\s+(?:(?:de|het|een|mijn|je|jouw|zijn|haar|die|dit)\s+)?\p{L}+\s*(?:$|[\p{P}\p{S}])|(?:op|aan)\s+(?:staan|gezet))/iu,
};
function isGameMusic(before: string, after: string): boolean {
  const clause = before.split(NL.clauseEnd).at(-1)!.trim();
  const rest = after.split(NL.clauseEnd)[0]!;
  if (NL.madeOf.test(after) || (NL.music.test(`${clause} | ${rest}`) && !/(?<!\p{L})niet$/iu.test(clause))) return true;
  const ends = NL.end.test(after);
  if (!clause || NL.opener.test(clause)) {
    if (!ends) return NL.away.test(after) || NL.described.test(after);
    if (clause) return !NL.answer.test(clause);
    // Beside a comma it may be one of a list, unless something is said there: "hij komt niet, vgm".
    return /,\s*$/.test(before) || /^\s*,/.test(after) ? !NL.verb.test(before + ' ' + after) : false;
  }
  if (!NL.justAfterVerb.test(clause) && NL.thing.test(clause) && !(ends && NL.verbEnd.test(clause))) return true;
  if (ends) return NL.had.test(clause);
  if (NL.there.test(clause) || NL.played.test(clause)) return NL.away.test(after);
  return !NL.afterVerb.test(clause) || (NL.owned.test(clause) && NL.kept.test(after));
}

/** What an electric current is said with. */
const CURRENT = /(?<!\p{L})(?:электри|источник|напряж|провод(?!и(?:л|м|шь))|ампер|вольт|замыкани|соленоид|диод|розетк|(?:пере|по)менн|постоянн\p{L}+\s+ток|измер)/iu;
/** "vậy" ends what is said, or comes before a particle or someone: "sao v ạ", not "t1 v geng". */
const SO_THERE = /^\s*(?:$|(?!\.\s*\p{L})[\p{P}\p{S}])|^\s+(?:à|ạ|a|á|ah|ta|anh|em|e|ae|chị|bạn|b|ông|bác|mn|mọi|má|trời|bro|ơi|nè|nhỉ|nhé|nha|ha|hả|hở|chứ|mà|luôn|là|thì|nên|rồi|r|đó|đây|th|thôi|thui|thằng|nhưng|chat)(?!\p{L})/iu;
const GOOD_PLAYER = /^\s+(?!(?:com|gente|por|e|mano|mn|aqui|pra|a[ií]|chat|galera|pessoal|contigo)(?!\p{L}))\p{L}/iu;
const rink = (before: string, after: string): boolean => /(?<!\p{L})(?:упал\p{L}*|падал\p{L}*|кататься|катал\p{L}*|катаюсь|катаемся|коньк\p{L}*|л[её]д|льду|хокке\p{L}*|ледов\p{L}*)(?!\p{L})/iu.test(before + ' ' + after);
/**
 * Where one of them is, or may be, something else: "5 mn" and "2 bn" count, "mtn dew" is a drink, "eig. A. Jansen" an
 * owner, "les msg" a plural and "du msg" a seasoning, "noapte bn" is "bună", "ne vedem mn" tomorrow ("mâine"), "td bom
 * jogador" every good player.
 */
const NOT_THERE: Record<string, (before: string, after: string) => boolean> = {
  'pt mn': (before) => /\d\s*$/.test(before),
  'pt td bom': (_, after) => GOOD_PLAYER.test(after),
  'pt td certo': (_, after) => GOOD_PLAYER.test(after),
  'fr mtn': (before, after) => /^\s+(?:dew|bik|money)/iu.test(after) || OF_A_COMPANY.test(before),
  'fr bcp': (before) => OF_A_BANK.test(before),
  'fr vrm': (before, after) => AN_AVATAR.test(before) && !PRAISED.test(after),
  'fr dcp': (before) => A_FILM.test(before),
  'fr msg': (before) => MESSAGES.test(before),
  'nl eig': (_, after) => /^\.\s*\p{Lu}/u.test(after),
  'nl vgm': isGameMusic,
  'nl ipv': isProtocol,
  // A fried dough, eaten at breakfast.
  'tr bişi': (before, after) => /hamur|kahvalt[ıi]|k[ıi]zart|peynir|reçel|tarif|pişir/iu.test(before + ' ' + after),
  // "We are the champions, amigos": the English word.
  'es we': (before, after) => /(?<!\p{L})(?:that|when|if|what|how|as|because|here|and|now)\s+$/iu.test(before) || /^\s+(?:are|were|have|had|got|gotta|can|can't|will|would|could|should|must|need|want|wanna|love|like|know|see|go|going|do|did|don't|don|all|just|win|won|lost|up|the|found|came|made|say|play|still|never|be|both|back|out)(?!\p{L})/iu.test(after),
  // The console, its health points, a score.
  'es ps': (before, after) => /^\s*(?:[,/]|(?:o|u|y|vs|que)\s)\s*(?:la\s+)?(?:xbox|pc|switch|nintendo)(?!\p{L})/iu.test(after) || /(?<!\p{L})(?:xbox|pc|switch|nintendo)\s*(?:[,/]|\s(?:o|u|y|vs|que))\s*$/iu.test(before) || /^\s*\d|^\s+(?:plus|store|vita|now|portal|network|one|move|vr)(?!\p{L})/iu.test(after) || /(?:\d|(?<!\p{L})(?:la|una|play|mi|tu|su|de|en|el|para|con))\s*$/iu.test(before),
  'es pto': (before) => /(?:\d|(?<!\p{L})(?:un|otro|cada|medio|por|falta|faltan))\s*$/iu.test(before),
  // One who lost a hand.
  'es manco': (before, after) => /(?<!\p{L})(?:manos|(?:la|una)\s+mano|brazos?|tuert[oa]|coj[oa]|espada\p{L}*|lepanto|cervantes)(?!\p{L})/iu.test(before + ' ' + after),
  // A manga.
  'es csm': (before, after) => /(?<!\p{L})(?:manga|anime|leer|leyendo|cap[ií]tulo|temporada)(?!\p{L})/iu.test(before + ' ' + after),
  'es ns': (before, after) => /\d\s*$|(?<!\p{L})(?:la|una|mi)\s+$/iu.test(before) || /^\s*\d/.test(after),
  'pt mds': (before) => /(?<!\p{L})(?:o|do|no|ao|pelo)\s+$/iu.test(before),
  'pt sla': (before) => /(?<!\p{L})(?:a|da|na|o|do|no|de)\s+$/iu.test(before),
  // Private messages.
  'pt dms': (before) => /(?<!\p{L})(?:as|nas|das|minhas|suas|tuas|por|amo|abre|manda|mandou|via|nos|os|meus|seus)\s+$/iu.test(before),
  // Kills to deaths.
  'pt kd': (before, after) => !/(?:^|@\S+|[\p{P}\p{S}]|(?<!\p{L})(?:mas|e|ue|ué|mano|chat|gente|galera))\s*$/iu.test(before) || /^\s*(?:$|\d|[\p{P}\p{S}]|(?:alt|baix|bo[mn]|positiv|negativ|ruim|dele|dela|é|eh|t[aá]|está)\p{L}*(?!\p{L}))/iu.test(after),
  // Angry.
  'pt brabo': (before) => /(?<!\p{L})(?:fic\p{L}+|t[aá]|est[aá]|estar|estou|estava|tava|parec\p{L}+|deix\p{L}+)\s+(?:muito\s+|mt\s+|mto\s+)?$/iu.test(before),
  // A review.
  'pt resenha': (before, after) => /(?<!\p{L})(?:faz\p{L}*|fez|fiz|ler|li|leu|escrev\p{L}+)\s+(?:a|uma|sua|minha)\s+$/iu.test(before) || /^\s+(?:cr[ií]tica|d[oae]s?\s+(?:filme|livro|jogo|s[eé]rie|produto|anime))/iu.test(after),
  // A sausage: bad only where the line says of something that it is.
  'pt paia': (before) => !/(?<!\p{L})(?:[eé]|eh|foi|era|t[aá]|est[aá]|m[oó]|mt|mto|muito|bem|t[aã]o|fic\p{L}+|achei|acho|mas|que|q|jogo|meio)\s+$/iu.test(before),
  // Soldiers, or someone's crew: the chat only when it is spoken to.
  'pt tropa': (before, after) => /^\s+\d/.test(after) || /(?<!\p{L})(?:a|à|da|na|uma?|minha|nossa|ess?[at]a?|d?est[ae]|dessa|nest[ae]|nessa|toda|pra|com|de)\s+$/iu.test(before) || /^\s+(?:d[aeo]s?|que)(?!\p{L})/iu.test(after),
  // "Do nada", out of nowhere, or of rank.
  'pt nd': (before) => /(?<!\p{L})do\s+$/iu.test(before),
  // An actor, and "that" in Kazakh, which is often taken for Russian.
  'ru деп': (before) => !/(?:^|\d|(?<!\p{L})(?:на|за|мой|твой|его|новый|какой|этот|первый|последний|мин|минимальный|без|через|сделал\p{L}*|закин\p{L}*|дай|дал|сделай|нужен|был|под))\s*$/iu.test(before),
  // "Nomás" at the end of what is said.
  'es nms': (before) => !/(?:^|[\p{P}\p{S}]|(?<!\p{L})(?:ay|no|nah|pero|we|wey|bro|jaja\p{L}*))\s*$/iu.test(before),
  // "I hab ka Zeit" is "keine Zeit", in the south.
  'de ka': (before, after) => /\d\s*$/.test(before) || /^\s+(?:\p{Lu}|(?:zeit|lust|bock|geld|problem|stress|chance|plan|ahnung)(?!\p{L}))/u.test(after),
  // Not normal, unless it makes the next word stronger: "unnormal gut".
  'de unnormal': (before, after) => /(?<!\p{L})(?:ist|bist|bin|sind|seid|war|waren|wäre)\s+(?:\p{L}+\s+){0,2}$/iu.test(before) && !/^\s+(?!(?:für|oder|und|aber|dass|wenn|weil|wie|zu|so|viel|ist|war)(?!\p{L}))\p{L}/iu.test(after),
  'de kp': (before) => /(?:\d|(?<!\p{L})(?:viele?|wenig|wenige|kaum|mehr|volle?|seine?|meine?|deine?|ihre?|alle|die|der|den|null|paar|weniger|genug|pro|auf|an|mit|ohne))\s*$/iu.test(before),
  'de kb': (before) => /(?:\d|(?<!\p{L})(?:in|pro|viele?))\s*$/iu.test(before),
  // "vll. hat er": Google reads it with its stop, which said in full would end the sentence.
  'de vll': (_, after) => /^\./.test(after),
  'de eigtl': (_, after) => /^\./.test(after),
  'de eig': (_, after) => /^\.\s*\p{L}/u.test(after),
  'de digger': (before) => /gold\s+$/iu.test(before),
  // Windows runs Linux in it.
  'de wsl': (before) => /(?<!\p{L})(?:nutze|nutzt|benutze|in|im|unter|mit|über|per|von|das|die|mein|windows|linux|ubuntu)\s+$/iu.test(before),
  'de safe': (before, after) => /(?<!\p{L})(?:de[rnms]|das|ein(?:en|em|es)?|'?nen|im|mein(?:en|em)?|dein(?:en|em)?|sein(?:en|em)?|zum|vom|stay|be|is)\s+$/iu.test(before) || /^\s+(?:zone|zones|places?|room|spot|house|space|word|mode)(?!\p{L})/iu.test(after),
  'ru мб': (before) => /(?:\d|(?<!\p{L})(?:размер|объ[её]м|вес|файл)\p{L}*\s+(?:\p{L}+\s+)?(?:в\s+)?|(?<!\p{L})(?:сколько|скок|скока|пару|несколько|много|мало|сто|тысяч\p{L}?))\s*$/iu.test(before),
  'ru ток': (before, after) => /(?<!\p{L})(?:тик|бь[её]т|проходит|ид[её]т|подают|удар\p{L}*|переменный|постоянный|электрический|под|есть|нет|этот)\s+$/iu.test(before) || /^\s*(?:$|[\p{P}\p{S}])|^[\s-]*шоу/iu.test(after) || CURRENT.test(before + 'ток ' + after),
  'ru тока': (before, after) => /(?<!\p{L})(?:тик|удар\p{L}*|сил\p{L}*|подач\p{L}|без|от)\s+$/iu.test(before) || CURRENT.test(before + 'ток ' + after),
// "Ответ прост": simple. "Just" opens what is said or follows who says it, and something comes after.
  'ru прост': (before, after) => !/(?:^|[\p{P}\p{S}]|(?<!\p{L})(?:я|ты|мы|вы|они|мне|это|эт|а|и|да|ну|там|тут|щас|ща|же|бы|чтоб|чтобы|потому\s+что))\s*$/iu.test(before) || !/^\s+(?!(?:как|и|но|до)(?!\p{L}))\p{L}/iu.test(after),
  'ru лан': (before, after) => /(?<!\p{L})(?:на|еб|по|в|\p{L}+(?:ый|ий|ой)|или)\s+$/iu.test(before) || /^\s+(?:или|турнир\p{L}*|финал\p{L}*|сервер\p{L}*|пати|парти|кабель)(?!\p{L})/iu.test(after),
  'ru го': (before) => /(?<!\p{L})(?:летс|лэтс|вэри|игр\p{L}*|в|для|ни\s+ч[её])\s+$|\d[\s-]*$/iu.test(before),
  // "С др. людьми": with other people.
  'ru с др': (_, after) => /^\.\s*\p{L}|^\s+\p{L}+(?:ами|ями|ьми)(?!\p{L})/iu.test(after),
  // An ice rink, where one falls and skates.
  'ru катке': (before, after) => /(?<!\p{L})на\s+$/iu.test(before) || rink(before, after),
  'ru катки': rink,
  'ru катку': (before, after) => /(?<!\p{L})по\s+$/iu.test(before) || rink(before, after),
  'ru катка': rink,
  // An ice rink, unless they are counted or wished.
  'ru каток': (before) => !/(?:\d|(?<!\p{L})(?:\p{L}+[ыи]х|несколько|пару|много|мало|сколько|скок|скока|пять|шесть|десять))\s+$/iu.test(before),
  // An old man, unless he is spoken to.
  'tr moruk': (before) => /(?<!\p{L})(?:şu|bu|o|bir|yaşlı|ihtiyar)\s+$/iu.test(before),
  // "Tak zwany", so-called.
  'pl zw': (_, after) => /^\.\s*\p{L}/u.test(after),
  'ro bn': (before, after) => /(?:\d|(?<!\p{L})(?:noapte|sear[aă]|zi|ziua))\s*$/iu.test(before) || /^\s+(?:seara|ziua|diminea[tțţ]a|tuturor|la\s+to[tțţ])/iu.test(after),
  // "20 ms": a number and its unit. "chiêu r", "qwer": a key of the game. "T1 vs Gen": two teams.
  // "sn 99" is a year of birth.
  'vi sn': (_, after) => /^\s*\d/.test(after),
  'vi ms': (before) => /\d\s*$/.test(before),
  'vi đ': (before, after) => /\d\s*(?:k|tr|triệu|nghìn|ngàn|tỷ|tỉ)?\s*$/iu.test(before) || !/^\s+\p{L}/u.test(after),
  'vi r': (before) => /(?<!\p{L})(?:chiêu|skill|phím|nút|bấm|dùng|xài|nhấn|combo|có|hồi|tung|ulti|[qweadf]|\d+)\s+$/iu.test(before),
  'vi v': (before, after) => /(?<!\p{L})(?:phím|nút|bấm|nhấn|gta|ctrl)\s+$|\d\s+$/iu.test(before) || !SO_THERE.test(after),
  'vi z': (before, after) => !SO_THERE.test(after) || /(?<!\p{L})(?:gen|ball|phím|nút|bấm|nhấn|ctrl|từ a đến)\s+$/iu.test(before),
  'vi vs': (_, after) => !/^\s+(?:t|e|a|m|b|c|n|tôi|em|anh|chị|mày|tao|bạn|mình|nhau|mn|ae|ai|mọi|người|ngta|nó|tụi|bọn|mấy|cả|con|thằng)(?!\p{L})/iu.test(after),
  'vi t': (before) => /\d\s*$/.test(before),
  // "bảng b", "đội b": the letter itself. "áo size xl": the size.
  'vi b': (before) => /(?<!\p{L})(?:bảng|đội|team|vitamin|nhóm|hạng|kế hoạch|phương án|loại|phần|lớp|khối|gói|câu|đáp án|a,?|\d+)\s+$/iu.test(before),
  'vi xl': (before) => /(?<!\p{L})(?:size|sz|áo|quần|cỡ|\d+)\s+$/iu.test(before),
  // "chồng" beside the family only: it is a bank transfer and a final ("chung kết") too.
  'vi ck': (before, after) =>
    !/^\s+(?:em|e|mình|mk|t|tôi|tao|iu|yêu|ơi|nó|bả|chị)(?![\p{L}\p{N}])/iu.test(after) && !/(?<!\p{L})(?:vk|vợ|lấy|có)\s+$/iu.test(before),
  // "biết", or "bình thường": only the first is known, not said, asked.
  'vi bt': (before) => !/(?<!\p{L})(?:k|ko|kh|không|khum|hok|hong|chưa|ai|đâu|t|e|m|mình|tôi|em|đã|cũng|cx|mới|ms)\s+$/iu.test(before),
  'vi hong': (_, after) => /^\s+(?:cho\s+|quần\s+)?(?:khô|khói|tóc|gió|nắng|váy|áo|kong)/iu.test(after),
  // Dark ("tối thui"), clear-cut ("rạch ròi"), a steak or something blocked ("bít tết", "bít lại").
  'vi thui': (before) => /(?<!\p{L})(?:tối|đen|bê)\s+$/iu.test(before),
  'vi ròi': (before) => /(?<!\p{L})(?:rạch|con)\s+$/iu.test(before),
  'vi bít': (before) => !/(?<!\p{L})(?:k|ko|kh|không|khum|hok|hong|hông|hổng|chưa|ai|t|e|m|mình|tôi|tui|em)\s+$/iu.test(before),
  'ro mn': (before) => !/(?<!\p{L})(?:la|cu|ca|despre|l[aâ]ng[aă]|f[aă]r[aă]|spre|dup[aă])\s+$/iu.test(before),
};
/** "ese ctm" is said of someone. */
const SOMEONE = /(?<!\p{L})(?:el|ese|este|un|al|del|esos|estos|los)\s+$/iu;
/** "los wey" are several. */
const THEY = /(?<!\p{L})(?:esos|estos|los)\s+$/iu;
const cursed = (before: string): string | false => (THEY.test(before) ? 'hijos de puta' : SOMEONE.test(before) ? 'hijo de puta' : /(?<!\p{L})la\s+$/iu.test(before) && 'mierda');
/** Said another way beside these words: "ese ctm" is someone, "го в пермь" goes somewhere, "tenho ctz" has a certainty. */
const SAID_THERE: Record<string, (before: string, after: string) => string | false> = {
  'es ctm': cursed,
  'es csm': cursed,
  // "el güey" is a guy, where "el bro" is someone's brother.
  'es we': (before) => SOMEONE.test(before) && (THEY.test(before) ? 'güeyes' : 'güey'),
  'es wey': (before) => SOMEONE.test(before) && (THEY.test(before) ? 'güeyes' : 'güey'),
  // "Está de la ptm" praises.
  'es ptm': (before) => /(?<!\p{L})la\s+$/iu.test(before) && 'puta madre',
  'pt tlg': (before) => /(?<!\p{L})(?:t[oôaá]|tou|est[aá]|estou|t[aá]s)\s+$/iu.test(before) && 'ligado',
  'pt ctz': (before) => /(?<!\p{L})(?:t[eê]m|tenho|ter|tinha|tenha|de|com|a|uma|toda)\s+$/iu.test(before) && 'certeza',
  // "Vai tnc": the verb is typed already.
  'pt tnc': (before) => /(?<!\p{L})vai\s+$/iu.test(before) && 'tomar no cu',
  'pt vsf': (before) => /(?<!\p{L})vai\s+$/iu.test(before) && 'se foder',
  // "Niezła beka": a noun there.
  'pl beka': (before) => /(?<!\p{L})(?:niez[łl]a|du[żz]a|taka|jaka|sama|dobra|straszna|wielka|by[łl]a|jest)\s+$/iu.test(before) && 'zabawa',
  // "Кто го в кс": who is in.
  'ru го': (before, after) => (/(?<!\p{L})кто\s+$/iu.test(before) ? 'хочет' : /^\s+(?:в|на|к|во|ко)\s/iu.test(after) && 'пошли'),
};
/** As often a company, a channel or music in a line all in capitals, where nothing tells them apart. */
const NAMES_SHOUTED = new Set(['mtn', 'bcp', 'dcp', 'vrm', 'stv', 'vgm', 'sws', 'krl', 'tamo', 'carai', 'plm', 'bn', 'ps', 'ns', 'ka', 'tnc', 'sla', 'csm', 'nms', 'safe', 'rel', 'ned']);

function inFull(text: string, lang: string, shouted: boolean): string {
  const rule = ABBREVIATED_RULES.get(lang);
  if (!rule) return text;
  return text.replace(rule, (typed, at: number) => {
    const before = text.slice(0, at).normalize('NFC');
    // "MTN" is a phone company, and a capital inside a sentence a name. A line all in capitals was lowered
    // before this, and `shouted` says so.
    if (typed === typed.toUpperCase() || typed === 'Ned' || (/^\p{Lu}/u.test(typed) && /[\p{L}\p{N},]\s*$/u.test(before))) return typed;
    const word = typed.toLowerCase().replace(/’/g, "'").replace(/\s+/g, ' ');
    if (shouted && NAMES_SHOUTED.has(word)) return typed;
    const after = text.slice(at + typed.length).normalize('NFC');
    if (NOT_THERE[`${lang} ${word}`]?.(before, after)) return typed;
    const other = SAID_THERE[`${lang} ${word}`]?.(before, after);
    if (other) return other;
    if (word === 'en sah' && TO_BE.test(before) && SAID_OF_SOMEONE.test(after)) return 'sérieux';
    return ABBREVIATED[lang]![word] ?? typed;
  });
}

/**
 * Korean words typed by their first consonants, inside a line: the stem before 하다 and 드리다 ("ㅊㅋ드려요") and the word
 * said alone. Measured 2026-12-28, into English and French: "승급 ㅊㅋㅊㅋ" "Promotion haha",
 * "다들 ㅎㅇ" "Everyone haha". Not ㄱㅅ and ㅅㄱ (thanks and well done, or breasts), ㄱㅇㅇ (cute, or "gay"),
 * ㅇㅈ (agreed, or a woman), ㅁㅊ (coarse), ㅎㅇㅎㅇ (hi, or panting), ㅇㄷ (where, or a video), nor ㅇㅇ, ㄴㄴ and ㄱㄱ, which Google reads.
 */
const INITIALS: Record<string, { stem?: string; said: string }> = {
  'ㅊㅋ': { stem: '축하', said: '축하해요' },
  'ㅎㅇ': { said: '안녕하세요' },
  'ㅇㅋ': { said: '오케이' },
  'ㄹㅇ': { said: '진짜' },
  'ㅎㄷㄷ': { said: '후덜덜' },
};
/** Twice counts once ("ㅊㅋㅊㅋ"). No other consonant touches them, but a laugh or tears may: a laugh before ㅊㅋ, ㅎㅇ or ㅇㅋ is one long laugh. */
const INITIALS_RULE = new RegExp(
  String.raw`(?<![\p{Script=Latin}\p{N}@#_ㄱ-ㅊㅌㅍ])${NO_COMMAND}(?:(ㄹㅇ)\1*|(?<![ㅋㅎ])(ㅊㅋ|ㅎㅇ|ㅇㅋ|ㅎㄷㄷ)\2*)(?![\p{Script=Latin}\p{N}_ㄱ-ㅊㅌㅍ])(요(?!\p{L}))?`,
  'gu',
);
/**
 * ㅈㅅ is "sorry" (죄송) and also "suicide" (자살): "한강에서 ㅈㅅ", "걔 ㅈㅅ해요?". Said in full only for these whole lines, a laugh
 * or punctuation behind, never a question. A missed apology comes back as typed; the other mistake must not happen, so
 * this list is not to be loosened into a rule.
 */
const APOLOGY = /^\s*(?:(?:늦어서|못해서|몰라서)\s*)?(?:ㅈㅅㅈㅅ|ㅈㅅ(?:합니다|해요|해여|함)?)[\s!！.,。、~～…ㅋㅎ]*$/u;
function initialsInFull(text: string, line: string): string {
  const panting = /ㅎㅇ\P{L}*ㅎㅇ/u.test(line);
  // ㅊㅋ is chicken too ("피자 ㅊㅋ", "ㅊㅋ 먹고싶다"): congratulations alone on its line, typed twice, or with an ending of the word.
  const congratulates = /ㅊㅋㅊㅋ/u.test(line) || /^[\s\p{P}\p{S}]*ㅊㅋ[\s\p{P}\p{S}ㅋㅎㅠㅜ]*$/u.test(line);
  return text.replace(INITIALS_RULE, (typed, one: string | undefined, two: string | undefined, _polite, at: number) => {
    const { stem, said } = INITIALS[(one ?? two)!]!;
    const next = text[at + typed.length] ?? '';
    const ended = /^(?:드려|드립|드림|합니다|해요)/u.test(text.slice(at + typed.length));
    if (two === 'ㅊㅋ' && (/[?？]/u.test(line) || !(congratulates || ended))) return typed;
    if (panting && two === 'ㅎㅇ') return typed;
    const before = /[가-힣ㅋㅎㅠㅜ]/u.test(text[at - 1] ?? '') ? ' ' : '';
    if (stem && /[합해드]/u.test(next)) return before + stem;
    // "ㄹㅇ임?", "ㄹㅇ로" take their ending; the others are followed by someone: "ㅎㅇ형".
    return before + said + (one !== 'ㄹㅇ' && /[가-힣]/u.test(next) ? ' ' : '');
  });
}

/** The same for the words inside a sentence of a known language. The worker refuses a longer text: a wall of "tkt" goes as typed. `line` is the message before anything was trimmed off it. */
export function saySlangWords(text: string, language: string | undefined, shouted = false, line = text): string {
  const lang = base(language) ?? (INDONESIAN_ALONE.test(text) ? 'id' : '');
  const rule = WORD_RULES.get(lang);
  const said = !rule ? text : text.replace(rule, (word, at: number) => {
    const full = WORDS[lang]![word.toLowerCase().replace(/\s+pas$/, '')] ?? word;
    return /^t[kq]t$/i.test(word) && /^\s+pas(?![\p{L}\p{N}])/iu.test(text.slice(at + word.length)) ? `${full},` : full;
  });
  if (lang === 'ko' && APOLOGY.test(line)) return said.replace(/(?:ㅈㅅ)+(합|해|함)?/u, (_, next?: string) => (next ? `죄송${next}` : '죄송합니다'));
  const plain = sayAsianSlang(lang === 'ko' ? initialsInFull(said, line) : inFull(said, lang, shouted), lang);
  return plain.length > MAX_TEXT_LENGTH ? text : plain;
}
