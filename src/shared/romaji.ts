import { isLaughter } from './laughter';

/**
 * Japanese typed in Latin letters, written back in kana.
 *
 * Google names such a line Japanese and then hands it back untranslated, with or
 * without the source language: "kore wa kateru" comes back as "kore wa kateru".
 * The same line in kana is translated. Measured numbers are in
 * docs/language-identification.md.
 */

const VOWELS = ['a', 'i', 'u', 'e', 'o'];
const ROWS: Record<string, string> = {
  '': 'あいうえお', k: 'かきくけこ', s: 'さしすせそ', t: 'たちつてと', n: 'なにぬねの',
  h: 'はひふへほ', m: 'まみむめも', r: 'らりるれろ', g: 'がぎぐげご', z: 'ざじずぜぞ',
  d: 'だぢづでど', b: 'ばびぶべぼ', p: 'ぱぴぷぺぽ',
};
/** Consonant groups that take the i-column kana and a small ya, yu or yo. */
const GLIDES: Record<string, string> = {
  ky: 'き', sy: 'し', ty: 'ち', cy: 'ち', ny: 'に', hy: 'ひ', my: 'み', ry: 'り',
  gy: 'ぎ', zy: 'じ', jy: 'じ', by: 'び', py: 'ぴ', sh: 'し', ch: 'ち', j: 'じ',
};

const SYLLABLES = new Map<string, string>([
  ['ya', 'や'], ['yu', 'ゆ'], ['yo', 'よ'], ['wa', 'わ'], ['wo', 'を'], ['tsu', 'つ'],
  ['fu', 'ふ'], ['fa', 'ふぁ'], ['fi', 'ふぃ'], ['fe', 'ふぇ'], ['fo', 'ふぉ'],
  ['shi', 'し'], ['chi', 'ち'], ['ji', 'じ'], ['she', 'しぇ'], ['che', 'ちぇ'], ['je', 'じぇ'],
]);
for (const [c, kana] of Object.entries(ROWS)) VOWELS.forEach((v, i) => SYLLABLES.set(c + v, kana[i]!));
for (const [c, kana] of Object.entries(GLIDES)) {
  for (const [v, small] of [['a', 'ゃ'], ['u', 'ゅ'], ['o', 'ょ']]) SYLLABLES.set(c + v, kana + small);
}

/** The particles that follow a noun. Three are written with another kana than the one they sound like. */
const PARTICLES = new Map([
  ['wa', 'は'], ['o', 'を'], ['e', 'へ'], ['no', 'の'], ['ga', 'が'], ['ni', 'に'], ['de', 'で'], ['to', 'と'], ['mo', 'も'],
]);
const LONG: Record<string, string> = { ā: 'aa', ī: 'ii', ū: 'uu', ē: 'ei', ō: 'ou', â: 'aa', î: 'ii', û: 'uu', ê: 'ei', ô: 'ou' };

/**
 * The word as every list below spells it. A drawn-out letter says nothing more, "sugoiiii" is "sugoi",
 * unless it leaves a particle: "eee" and "nooo" are cries.
 */
function plain(word: string): string {
  const w = word.normalize('NFC').toLowerCase().replace(/[āīūēōâîûêô]/g, (c) => LONG[c]!);
  // "kawaiiii" is "kawaii", which has two of its own.
  const double = w.replace(/([a-z])\1{2,}/g, '$1$1');
  if (COMMON_WORDS.has(double)) return double;
  const short = w.replace(/([a-z])\1{2,}/g, '$1');
  return PARTICLES.has(short) ? w : short;
}

/** The kana of a word already `plain`. */
function wordToKana(w: string): string | undefined {
  const particle = PARTICLES.get(w);
  if (particle) return particle;
  let out = '';
  for (let i = 0; i < w.length; ) {
    // Inside a word, ny is ん and y: "konya", "kinyoubi". Not before u ("gyuunyuu") nor after n ("konnyaku").
    const split = i > 0 && w[i - 1] !== 'n' && /^ny[ao]/.test(w.slice(i));
    const syllable = split ? undefined : [3, 2, 1].map((n) => w.slice(i, i + n)).find((s) => SYLLABLES.has(s));
    if (syllable) {
      out += SYLLABLES.get(syllable)!;
      i += syllable.length;
    } else if (w[i] === 'n' || (w[i] === 'm' && /[bmp]/.test(w[i + 1] ?? ''))) {
      out += 'ん';
      i += 1;
    } else if (/^(?:([kstgdbpjzfrh])\1|[ct]ch)/.test(w.slice(i))) {
      out += 'っ';
      i += 1;
    } else {
      return undefined;
    }
  }
  return out;
}

/** A name inside a line, applause and thanks taken out: yabai123, yabai_neko. Not 8ji30 nor gogo3ji, a time. */
const NAME = /_|^\p{L}.*\p{N}$/u;

/** The line in kana, or undefined when one of its words cannot be Japanese in Latin letters. */
export function romajiToKana(text: string): string | undefined {
  let words = 0;
  let foreign = false;
  const kana = text.replace(/[\p{L}\p{M}\p{N}_＿]+/gu, (token) => {
    const named = NAME.test(token.normalize('NFKC').replace(SPOKEN_FIGURES, ' ').trim());
    return token.replace(/\p{L}[\p{L}\p{M}]*/gu, (word) => {
      if (isLaughter(word)) return word;
      const w = wordToKana(plain(word));
      words += 1;
      foreign ||= w === undefined;
      return w === undefined || named ? word : w;
    });
  });
  if (foreign || words === 0) return undefined;
  // Japanese puts no space between words.
  return kana.replace(/(?<=\p{Script=Hiragana}) +(?=\p{Script=Hiragana})/gu, '');
}

/**
 * Words that Japanese alone writes this way: one names the line. Left out: the words English chat
 * borrowed (kawaii, sugoi, senpai, baka), "so kawaii" is not Japanese.
 */
const JAPANESE_WORDS = new Set([
  'desu', 'desho', 'deshou', 'daro', 'darou', 'nande', 'naze', 'doushite', 'dareka',
  'watashi', 'omae', 'kanojo', 'kyou', 'ashita', 'kinou', 'hontou', 'hontouni', 'zettai', 'totemo', 'chotto', 'hayaku',
  'kudasai', 'onegai', 'nasai', 'kowai', 'nemui', 'yabai', 'sasuga', 'sugiru', 'nihongo', 'eigo', 'haishin',
]);
/** Verb and adjective endings, on a word long enough to carry one: chigaimasu, tanoshikatta, owaranai. */
const JAPANESE_ENDING = /^\p{L}{2,}(?:masu|masen|mashita|deshita|katta|shita|shite|teru|anai)$/u;
/** What people of every language say: Japanese alone on its line, a clue like the ones below in a longer one ("arigato amigo"). */
const GREETINGS = [
  'arigato', 'arigatou', 'ohayo', 'ohayou', 'konnichiwa', 'itadakimasu', 'otsukare', 'otsukaresama', 'oyasumi', 'tadaima',
  'okaeri', 'ganbare', 'ganbatte', 'naruhodo', 'tasukete', 'yoroshiku', 'subarashii',
];
/**
 * Everyday words another language writes too, so two different ones are needed: wa (Dutch), boku (Polish),
 * nani (Hindi), sono (Italian), minna (Estonian), koko (Finnish), sore (Indonesian), kore and suru (Turkish).
 */
const SHARED_WORDS = new Set([
  ...GREETINGS,
  'wa', 'boku', 'nani', 'datta', 'kono', 'gomen', 'doko', 'kore', 'sore', 'sono', 'koko', 'minna', 'suru', 'kare', 'mou',
]);

/**
 * Japanese when it is the whole line, without even a laugh: "yabai lol" is said in English. Their kana were each
 * translated right on Google (2026-12-28). Not naze (French), maji (Swahili), matte (German), itai (Shona) nor gomen (Indonesian).
 */
const WHOLE_LINE = new Set([
  ...['yabai', 'onegai', 'kudasai', 'hontou', 'hontouni', 'sasuga', 'nemui', 'kowai', 'chotto', 'zettai', 'hayaku', 'nande', 'doushite'],
  ...['urusai', 'yamete', 'daijoubu', 'yokatta', 'omedetou', 'gomennasai', 'sumimasen', 'konbanwa', 'ikuzo'],
]);

/** Figures Japanese chat reads as words: applause (888), thank you (39, san kyu) and yoroshiku (4649). And the 3 of a heart or a cat's mouth. */
const SPOKEN_FIGURES = /(?<!\p{N})(?:8{3,}|(?:39)+|4649|[<:]3)(?!\p{N})/gu;
/** Letters against any other figure, an underscore, @ or #: a name. */
const NAME_LIKE = /[\p{N}_@#]\p{L}|\p{L}[\p{N}_]/u;

/** Words that settle nothing, but may stand beside a single sure one: "one more desu" is not Japanese. */
const COMMON_WORDS = new Set(
  (
    'ka ne yo na zo ya sa da dayo dane desuka kara made yori nado demo dake kedo datte dakara soshite ' +
    'ore kimi anata dare nan itsu dore docchi kocchi socchi acchi asoko ano dono konna sonna aitsu koitsu soitsu jibun minasan ' +
    'ima sugu motto sukoshi mada mata ato maji meccha metcha mecha kanari yappari yatto tabun itsumo zenzen nanka sou hai iie ' +
    'asa hiru yoru konya mainichi raishuu getsuyoubi kayoubi suiyoubi mokuyoubi kinyoubi doyoubi nichiyoubi ' +
    'suki daisuki kirai hoshii ii yoi warui sugoi sugee kawaii kakkoii oishii tanoshii ureshii kanashii samui atsui itai ' +
    'tsuyoi yowai hayai osoi takai yasui umai muzukashii omoshiroi muri dame daijoubu jouzu heta baka hen genki ' +
    'iku iru aru nai kuru yaru naru miru taberu dekiru wakaru shiru omou hanasu kiku yomu asobu neru itte kite mite matte yatte tabete ' +
    'senpai sensei tomodachi kodomo hito neko inu gohan mizu ongaku eiga uta hon namae jikan ie uchi shigoto gakkou nihon nihonjin ' +
    'anime manga geemu kami san chan kun sama'
  ).split(' '),
);

/**
 * A line of Japanese in Latin letters: every word made of Japanese syllables, laughter aside, and enough of them
 * Japanese for certain: one among words that are all known, or two where two words in three are known. The syllables
 * prove nothing: "ma dai", "one more yabai desu" and the Indonesian "nanti sore wa aku" have them too. No line opens
 * with the particle "no", a word of Spanish and English.
 */
export function readsAsRomaji(text: string): boolean {
  const typed = text.match(/\p{L}[\p{L}\p{M}]*/gu) ?? [];
  const words = typed.filter((w) => !isLaughter(w)).map(plain);
  const sure = new Set(words.filter((w) => JAPANESE_WORDS.has(w) || JAPANESE_ENDING.test(w)));
  const known = (w: string): boolean => sure.has(w) || SHARED_WORDS.has(w) || PARTICLES.has(w) || COMMON_WORDS.has(w);
  const enough =
    words.length === 1
      ? !NAME_LIKE.test(text.normalize('NFKC').replace(SPOKEN_FIGURES, ' ')) && (GREETINGS.includes(words[0]!) || (typed.length === 1 && WHOLE_LINE.has(words[0]!)))
      : words[0] !== 'no' &&
        ((sure.size === 1 && words.every(known)) ||
          ((sure.size >= 2 || new Set(words.filter((w) => SHARED_WORDS.has(w))).size >= 2) && words.filter(known).length * 3 >= words.length * 2));
  return enough && romajiToKana(text) !== undefined;
}
