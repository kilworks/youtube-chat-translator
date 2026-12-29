/**
 * Written laughter, by language.
 *
 * Why this file exists. Laughter is the most repeated thing in a chat and the
 * hardest for a language detector: franc is unreliable below about twenty
 * characters and "kkkkk" is five. Until now the product handled it in two
 * unrelated places, both grown by hand: an alternation inside `isNoise` that
 * covered about ten forms, and two French entries sitting in the short-word
 * table because somebody hit them. Measured on the shipped function before this
 * file existed: jaja, haha, rsrs, huehue, lolol, hehe and hihi were all skipped
 * in their repeated form, and xdxd was translated, because the pattern carried
 * `x+d+` and not the repeated syllable.
 *
 * Nothing reusable exists to import. The academic work on social-media text
 * normalisation treats laughter as a category to strip and publishes no lexicon;
 * the popular write-ups are prose, not data; the one machine-readable list found
 * on GitHub carries no licence at all, so it could not be used even as a
 * starting point. What is not anybody's property is the linguistic fact that
 * Thai writes 555 and Indonesian writes wkwk, and those facts are what this
 * table records, each with where it is attested.
 *
 * Sources, all consulted 2026-08-31 and cross-checked against each other:
 *   preply.com/en/d/laughing-around-the-world-map--lp  (26 languages)
 *   restofworld.org/2023/how-people-laugh-online       (journalism, widest set)
 *   blog.duolingo.com/laughter-in-different-languages
 *
 * The table does two jobs. It says whether a message is nothing but laughter,
 * which saves a provider call, and it says which language a form belongs to when
 * it belongs to one unambiguously. The second job follows the rule the
 * short-word table already states about itself: an entry earns a language only
 * if it is unambiguous against common English and against the other entries.
 * `haha`, `lol` and `xd` are used everywhere and mark nothing.
 *
 * A form in a non-Latin script mostly does not need to mark anything either:
 * `detectByScript` already resolves Arabic, Hebrew, Cyrillic, Hangul, kana, Thai
 * and Devanagari from the characters alone. The entries that earn their place as
 * language marks are therefore the Latin-script and digit ones, which are
 * exactly the ones a detector cannot resolve at five characters.
 */

interface FormeDeRire {
  /** Anchored on the whole message: these are checked against a lone token. */
  motif: RegExp;
  /** ISO-2 code when the form marks a language on its own, else undefined. */
  langue?: string;
  /** Read in one word only: with its spaces taken out, Polish "ma jaja" is a "majaja". */
  motSeul?: true;
}

const FORMES: FormeDeRire[] = [
  // ── Latin script, marks a language ──────────────────────────────────────
  {
    motif: /^(?:ja){2,}j?a?$/i,
    langue: 'es',
  },
  {
    motif: /^(?:je){2,}j?e?$/i,
    langue: 'es',
  },
  {
    motif: /^(?:ji){2,}j?i?$/i,
    langue: 'es',
  },
  {
    motif: /^(?:js){2,}j?s?$/i,
    langue: 'es',
  },
  {
    motif: /^k{3,}$/i,
    langue: 'pt',
  },
  {
    motif: /^(?=(?:[^k]*k){3})[a-z]?k{2,}(?:[a-jl-z]k{2,})*[a-z]?$/i,
    langue: 'pt',
  },
  {
    motif: /^(?=.*kkk)[a-jl-z]?(?:k+[a-jl-z])*k+[a-jl-z]?$/i,
    langue: 'pt',
  },
  {
    motif: /^(?=(?:[^k]*k){3})(?=.*q)[kq]{6,}$/i,
    langue: 'pt',
  },
  {
    motif: /^k{3,}([a-jl-z])\1*$/i,
    langue: 'pt',
  },
  {
    motif: /^(?=.{6,}$)(?=.*ka)[oa]?(?:ka|ak|kk|aa)+[ka]?$/i,
    langue: 'pt',
  },
  {
    motif: /^(?:rs){2,}$/i,
    langue: 'pt',
  },
  {
    motif: /^(?:hue){2,}h?u?e?$/i,
    langue: 'pt',
  },
  { motif: /^m+d+r+(?:d+r+)*$/i, langue: 'fr', motSeul: true },
  { motif: /^x?p+t+d+r+$/i, langue: 'fr', motSeul: true },
  { motif: /^(?=.*é)(?:h[eé]){2,}h?[eé]?$/i, langue: 'fr', motSeul: true },
  {
    motif: /^m+o?u+ha(?:ha)+h?a?$/i,
    langue: 'fr',
  },
  { motif: /^asg$/i, langue: 'sv' },
  {
    motif: /^(?:h[oø]){1,}(?:hø)(?:h[oø])*h?[oø]?$/i,
    langue: 'da',
  },
  {
    motif: /^(?:h[aæ])*(?:hæ)(?:h[aæ])*h?[aæ]?$/i,
    langue: 'da',
  },
  {
    motif: /^(?:wk){2,}w?k?$/i,
    langue: 'id',
  },
  { motif: /^wa?(?:kaka)+k?a?$/i, langue: 'id' },
  { motif: /^(?:xi){2,}x?i?$/i, langue: 'id' },
  { motif: /^(?:ha3)+$/i, langue: 'ms' },
  {
    motif: /^5{3,}$/,
    langue: 'th',
  },
  // `note` est une VALEUR, pas un commentaire : chaque caractere part dans le
  // bundle injecte sur toutes les pages Kick. La table entiere pese 3791 octets
  // pour cette raison. Le raisonnement va donc ici, ou le minifieur l'efface, et
  // la note reste de la longueur des autres.
  //
  // Le `www` demi-chasse portait `ja` avec pour argument que trois w ou plus
  // "ne peuvent pas etre un hote www nu". L'argument lit le message ENTIER ; le
  // vote de `detectByShortWords` porte sur les JETONS et decoupe sur les
  // non-lettres, donc `www.kick.com` donne les jetons www, kick, com et le
  // premier vote seul. Mesure : trois vrais noms d'hotes sur quatre sortaient
  // `ja` AVEC `sl=ja`, ce qui demande au moteur de traduire une URL depuis le
  // japonais. La table se donne deja la regle qui tranche, une entree ne merite
  // une langue que si elle est non ambigue, et celle-ci ne l'est pas.
  //
  // La pleine chasse garde la marque : aucun nom d'hote ne s'ecrit en ｗ. Deux
  // ou plus, le plancher d'un caractere de `detectByScript` ne la voyant jamais.
  // Ce que le demi-chasse perd en face, mesure : le japonais en romaji suivi de
  // `www` part au moteur avec `sl` vide, donc le moteur detecte seul.
  {
    motif: /^w{3,}$/i,
  },
  {
    motif: /^(?=.*ｗ)[wｗ]{2,}$/i,
    langue: 'ja',
  },
  {
    motif: /^2+3{3,}$/,
    langue: 'zh',
  },

  // ── Non-Latin scripts. The script check resolves the language already, so
  //    these earn their place by being recognised as laughter, not as marks.
  { motif: /^а*х+а+х+[ха]*0*$/i, motSeul: true },
  { motif: /^(?=.{4})[ах]*пх(?:[ах]|пх)*п?$/i, motSeul: true },
  { motif: /^(?:(?:му|[мву])(?=х)|муа|(?:ва|уа)(?=.{4}))?(?=[ха]*(?:хаха|ахах))[ха]{4,}(?:[ъз]+|(?<=.{7})[хавъз]+)?$/i, motSeul: true },
  { motif: /^(?=(?:[авпы]*х){2})(?=(?:[хвпы]*а){2})(?=.*ы|(?:[авп]*х){3}.*$(?<=.{9}))[хавпы]{7,}$/i, motSeul: true },
  { motif: /^бг{2,}$/i, motSeul: true },
  { motif: /^(?=[хавпыз]*ъ)(?=(?:[авпыз]*[хъ]){2})(?=.{10}|(?:[хавпыз]*ъ){3}.*$(?<=.{9}))[хавпыъз]+$/i, motSeul: true },
  { motif: /^[иэ]?(?:(?:хи-?){2,}|(?:хе-?){2,}|(?:гы-?){2,})х?$/i, motSeul: true },
  { motif: /^(?:л+о+л+(?:о+л+)*|к+е+к+(?:е+к+)+)$/i, motSeul: true },
  { motif: /^(?:(?:ها){2,}ي?|ه{3,}[اه]{0,4}ي?)$/, motSeul: true },
  { motif: /^(?=.*(?:خخ|ههه))[هخ]{3,}$/, motSeul: true },
  { motif: /^[噗哇]?(?:哈){2,}啊*$/, motSeul: true },
  { motif: /^(?=[ха]*(?:ахах|ахха|хаах|хаха))[ха]+$/i },
  { motif: /^х{3,}$/i },
  { motif: /^г{3,}$/i },
  { motif: /^(?:хα|χα){2,}χ?α?$/i, langue: 'el' },
  { motif: /^(?:χ[εοι]){2,}$/i, langue: 'el' },
  { motif: /^ه{3,}$/ },
  { motif: /^خ{3,}$/ },
  { motif: /^ח{3,}$/ },
  { motif: /^ㅍ?[ㅋㅎㅠㅜ]*[ㅋㅎ][ㅋㅎㅠㅜ]*(?:(?:(?<=[ㅋㅎ])ㅌ|(?<=[ㅋㅎ]{2})[ㄱㄴㅁ])(?=[ㅋㅎ])[ㅋㅎㅠㅜ]+)*$/ },
  { motif: /^[푸크으아]?(?:([하크키히흐헤호후낄껄킥큭캬])\1+(?!\1))+[ㅋㅎㅠㅜ]*$/ },
  { motif: /^(?:哈){2,}$/ },
  { motif: /^(?:呵){2,}$/ },
  { motif: /^(?:[wｗ]*草+|大草原)[wｗ]*$/ },
  { motif: /^(?:हा){2,}$/ },
  { motif: /^(?:হা\s?){2,}$/ },

  // ── Latin script, marks nothing: used across too many languages ──────────
  { motif: /^a*(?:ha){2,}h?a*$/i },
  { motif: /^(?:he){2,}h?e?$/i },
  { motif: /^(?:hi){2,}h?i?$/i },
  { motif: /^(?:ah){2,}a?$/i },
  { motif: /^l+o+l+(?:o+l+)*$/i },
  { motif: /^l+m+f?a+o+$/i },
  { motif: /^rofl$/i },
  {
    motif: /^(?:x+d+|(?:xd){2,})$/i,
  },
  { motif: /^ke+k+w*$/i },
  { motif: /^(?=[ha]*h[ha]*h)(?=[ha]*a[ha]*a)[ha]{6,}$/i },
  { motif: /^(?=[ja]*j[ja]*j)(?=[ja]*a[ja]*a)[ja]{6,}$/i, langue: 'es' },
  { motif: /^u?wu$|^owo$/i },

  // ── Added 2026-11-03, and none of them marks a language. Each reached the
  //    provider as a lone message. They carry no `langue` on purpose: a form
  //    with one also votes per token in `detectByShortWords`, so `ksksks` as pt
  //    would pin the source language of a Turkish sentence that contains it.
  //    The first two are SHAPE rules, laughter typed across neighbouring keys,
  //    not lexicon entries, so no source attests them as written.
  { motif: /^(?=(?:.*j){2})(?=(?:.*a){2})[jas]{6,}$/i },
  { motif: /^(?=(?:.*h){2})(?=(?:.*a){2})[has]{6,}$/i },
  { motif: /^k(?:sk){2,}s?$/i },
  { motif: /^a?(?=(?:.*s){2})(?=(?:.*j){2})[sj]{4,}a?$/i, motSeul: true },
  { motif: /^(?:[a-z]|mo?u|bu|bw|mw)?(?=[haj]*(?:haha|ahah))[haj]{5,}[b-df-hj-np-tv-xz]{0,3}$/i, motSeul: true },
  // One letter more on j alone, two with an end: "ajaja" and "ajajan" are a driver in Finnish, "jajahan" a colony in Malay.
  { motif: /^(?:(?:(?:[b-ik-z]|mo?u|bu|bw|mw)[haj]{5,}|[haj]{7,})(?<=(?:jaja|ajaj)[haj]*)[b-df-hj-np-tv-xz]{0,3}|(?=.*(?:jaja|ajaj))[haj]{6})$/i, motSeul: true },
  { motif: /^(?:jo){3,}j?o?$/i, motSeul: true },
  { motif: /^(?:xa){3,}x?d*$/i, motSeul: true },
  { motif: /^x+d{3,}([a-z])\1*$/i, motSeul: true },
  { motif: /^k{3,}j+k*$/i },
  { motif: /^(?:hau|hua){2,}h?$/i },
  { motif: /^(?:kw){2,}k?$/i },
  { motif: /^(?:a?wok){2,}$/i },
  { motif: /^а?(?:за){2,}$/i },
  { motif: /^х+д+$/i },
  { motif: /^ワロタ+[wｗ]*$/ },
  { motif: /^笑死(?:了|我了)?$/ },
  { motif: /^xswl$/i },
  { motif: /^(?:อิ){2,}$/ },
];

/** Letters that draw a face between brackets, and nothing longer than one of them at a time says a word there. */
const FACE_LETTER = '[ωДдςσεзᴥᗜヽヾノﾉっつづヮェｪロﾛツー\uFF70益皿งಠಥ๑ʖoOТTm]';
/** Mouths that are also a unit (m³) and a blank or a yes (〇〇, 〇/×): only between the marks that draw cheeks or eyes. */
const MOUTH = String.raw`(?<=\p{Sk} ?)[³〇](?= ?\p{Sk})`;
/** What makes the brackets a face: a sign no aside opens with. "(o, m)" and "(…)" hold none. */
const FACE_SIGN = String.raw`(?!\p{Emoji_Presentation}|[()（）,.!?…/:;'"-])[\p{P}\p{S}゜ﾟˊˋ]`;
const IN_FACE = String.raw`(?:(?!\p{Emoji_Presentation}|[()（）])[\p{P}\p{S}\p{M}゜ﾟﾞˊˋ ]|${FACE_LETTER}|${MOUTH}|(?<=[\p{S}\p{M}])[ㅂㅅㅁ](?=[\p{P}\p{S}]))`;
/**
 * One sign repeated says something: a price ($$/$$$), a censored word (***!), a rating (★★★☆☆). So do two around
 * a slash, (+/-), and legal marks. Any other pair is a face, (*_*), and so is one with an arm: on a side, or m(**)m on both.
 */
const COUNTED = String.raw`[\p{Sc}*＊+＋#＃%％★☆]`;
/** Prices or stars from one to another, ($$ - $$$), ($/€/£), (★/★★★). One mark on each side of a dash is a face, ($-$). */
const RANGE = String.raw`(?<step>[\p{Sc}★☆])(?:\k<step>*(?: ?[\p{Pd}~～] ?\k<step>{2,})+|\k<step>+(?: ?[\p{Pd}~～] ?\k<step>+)+)|[\p{Sc}★☆]+(?: ?[/／] ?[\p{Sc}★☆]+)+`;
const ONE_SIGN = String.raw`(?!~?(?:(?<sign>${COUNTED})\k<sign>+(?:[-/~]\k<sign>{2,})?|${RANGE}|[★☆]{2,}|(?<spaced>${COUNTED})(?: \k<spaced>){2,}|(?:${COUNTED}|-)/(?:${COUNTED}|-)|[™®©](?: ?[™®©])+)\+?[!?.]*[)）](?![ノﾉヽヾ][シｼ]?(?:(?![\p{L}\p{M}])|(?<=[(（]\P{Sc}{2}[)）].{1,2})(?=\p{Script=Hiragana}))|[っつ](?![\p{L}\p{M}])))`;
/** An arm on the left, whatever the brackets hold. */
const SIDE_ARM = String.raw`(?:[ヽヾ٩ᕙ＼]|(?<!\p{Script=Greek})Σ|(?<![\p{L}\p{M}])[ノﾉづっつง])`;
/** One that could be the end of a word, I'm(***), a unit, 10m(^_^), or a path: it makes a face of one sign only with its pair. */
const WEAK_ARM = String.raw`(?:\\|(?<![\p{Script=Latin}\p{N}'’])m|(?<=\p{N})m(?=[(（][^()（）]{2,14}[)）]m(?![\p{Script=Latin}\p{N}]))|(?<![\p{L}\p{M}])[oOლ])`;
/** An o: Japanese and Chinese put no space before it, ありがとうo(^_^)o. */
const ROUND_ARM = String.raw`(?<!(?![\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}ー\uFF70\uFF9E\uFF9F])[\p{L}\p{M}])[oO]`;
const pair = (left: string, right: string): string => String.raw`${left}(?=[(（][^()（）]{2,14}[)）]${right}(?![\p{Script=Latin}\p{N}]))`;
const BOTH_ARMS = [pair(String.raw`(?<![\p{Script=Latin}\p{N}'’])m`, 'm'), pair(ROUND_ARM, '[oO]'), pair(String.raw`(?<![\p{L}\p{M}])ლ`, 'ლ'), pair(String.raw`\\`, '[/／]')].join('|');
/** A word or a name in the brackets, which never goes: (+ mom), (@Tom), (Tom & Tom), (ノー♪). */
const WORD_IN_BRACKETS = String.raw`(?!(?:(?!⊂[ヽﾉノ])[^()（）]){0,14}?(?:[A-Za-zÀ-ɏ]{2}|[A-Za-zÀ-ɏ] +[^)）\s]|[@#&+] *\p{L}|[ノっつづロツー]{2}))`;
/** One letter touching the brackets is an arm: not the end of the word before, nor the start of the next. */
const FACE = new RegExp(
  [
    String.raw`(?:(?:${SIDE_ARM}|${BOTH_ARMS})[(（]|${WEAK_ARM}?[(（]${ONE_SIGN})(?:${WORD_IN_BRACKETS}(?=[^()（）]{0,14}?${FACE_SIGN})${IN_FACE}{2,14}|T[oO]T|[ヽノ╯]?ಠ\S{1,3}ಠ)(?:[)）]|(?<=⊂[ヽﾉノ]))(?:[*~～☆♡♪]{0,3}(?:[ヽヾ／/]|(?:[ノﾉづっつوᕗงσლ]|[oOm](?=\s*(?:$|[^\p{L}\p{N}\s]))|(?<=${WEAK_ARM}[(（][^()（）]{2,14}[)）])m|(?<=${ROUND_ARM}[(（][^()（）]{2,14}[)）])[oO])(?:(?![\p{L}\p{M}])|(?=\p{Script=Hangul})|(?<=[moO])(?=[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}])))[☆♡♪✧]?)?`,
    String.raw`ʕ[^ʕʔ]{1,10}ʔ[っつﾉノ]?`,
    String.raw`¯\\?_*[(（][ツシ][)）]_*/?¯`,
  ].join('|'),
  'gu',
);

/**
 * The line without its faces: ヽ(´▽`)ノ, (｡･ω･｡)ﾉ, ʕ•ᴥ•ʔ. Their letters are drawings, whatever language they are from:
 * "nice one ヽ(´▽`)ノ" was read as Japanese, and a face alone was sent to be translated. Words in brackets, (笑) or (今日), stay.
 */
export function withoutFaces(text: string): string {
  const words = text.replace(FACE, ' ');
  return words === text ? text : words.replace(/ {2,}/g, ' ').trim();
}

/** The laugh without the marks around it: "kkkkk!" is "kkkkk". */
const bare = (text: string): string => text.normalize('NFC').trim().replace(/^[\p{P}\p{S}]+|[\p{P}\p{S}]+$/gu, '');

/** A laugh in digits is one beside Thai or Chinese only: "donated 555" and "gold 2333" are amounts. */
export const isAmount = (token: string, line: string): boolean =>
  /^\d+$/.test(bare(token)) && !/[\p{Script=Thai}\p{Script=Han}]/u.test(line);

/** Every message that is nothing but laughter, in any of the forms above. `joined`: the text is a line whose spaces were taken out. */
export function isLaughter(text: string, joined = false): boolean {
  const t = bare(text);
  if (!t) return false;
  return FORMES.some((f) => !(joined && f.motSeul) && f.motif.test(t));
}

/**
 * The language a lone laugh belongs to, when it belongs to one.
 *
 * Returns undefined for `haha`, `lol`, `xd` and every other form used across
 * languages. A wrong answer here is worse than none: it would be handed to the
 * engine as the source language.
 */
export function laughterLanguage(text: string): string | undefined {
  const t = bare(text);
  if (!t) return undefined;
  for (const f of FORMES) {
    if (f.langue && f.motif.test(t)) return f.langue;
  }
  return undefined;
}


/**
 * Where each form is attested, keyed by the source of its pattern.
 *
 * This used to be a `note` field on every entry, which reads like a comment
 * and is not one: it is a string in an object, the minifier keeps it, and it
 * travelled to every Kick page. Measured in the shipped script, 42 of the 45
 * were in it, 1754 bytes, 0.85 percent of everything a reader downloads, and
 * about half of what this table was measured to cost in the first place.
 *
 * Nothing reads it at runtime. Keeping it out of the executed path is
 * therefore free, and the rule that made provenance non-optional survives:
 * the test below asserts one note per form, keyed so that inserting a form
 * cannot silently shift the notes of the ones after it.
 */
export const LAUGHTER_NOTES: Readonly<Record<string, string>> = {
  '^(?:ja){2,}j?a?$':
    'Spanish: j is pronounced as English h, so jajaja reads hahaha',
  '^(?:je){2,}j?e?$':
    'Spanish jejeje, the ironic register',
  '^(?:ji){2,}j?i?$':
    'Spanish jijiji, the mischievous register',
  '^(?:js){2,}j?s?$':
    'Spanish jsjsjs, jaja typed with the neighbouring key',
  '^k{3,}$':
    'Brazilian Portuguese kkkk. Three or more: kk alone is too short to claim a language',
  '^(?=(?:[^k]*k){3})[a-z]?k{2,}(?:[a-jl-z]k{2,})*[a-z]?$':
    'Brazilian kkkk with a stray key: kkkj, MKKKKKKK, kkkkkkkm, kkkjkkk. Seen reaching the engine on a live Brazilian channel (2026-10-17), 4 of 53 lines sent',
  '^(?=.*kkk)[a-jl-z]?(?:k+[a-jl-z])*k+[a-jl-z]?$':
    'Brazilian kkkk broken by single stray keys anywhere: klkkkkkkkk, kkjkkkkl. Same live channel. A run of three k is required, so Indonesian kakak (older sibling) stays a word',
  '^(?=(?:[^k]*k){3})(?=.*q)[kq]{6,}$':
    'Brazilian kkkk typed across k and its neighbour q: kqkqkqkkqqkk. Live Brazilian channel, 2026-10-17',
  '^k{3,}([a-jl-z])\\1*$':
    'Brazilian kkkk ending on a held stray key: KKKKKKKKKKKKLLL. Same channel',
  '^(?=.{6,}$)(?=.*ka)[oa]?(?:ka|ak|kk|aa)+[ka]?$':
    'Brazilian KAKAKA, the shouted kkkk: KAKAKAAKAKAKA, OAKAKAKAKKKAKAK. Same live channel. Six letters minimum, so kaka stays a word',
  '^(?:rs){2,}$':
    'Brazilian Portuguese rsrsrs, repeated from riso, laughter',
  '^(?:hue){2,}h?u?e?$':
    'Brazilian Portuguese huehuehue',
  '^m+o?u+ha(?:ha)+h?a?$':
    'French mouhahaha, the villain laugh',
  '^(?:h[oø]){1,}(?:hø)(?:h[oø])*h?[oø]?$':
    'Danish hohohoe. At least one slashed o is required: plain hohoho is the Santa laugh and belongs to nobody',
  '^(?:h[aæ])*(?:hæ)(?:h[aæ])*h?[aæ]?$':
    'Danish haehaehae. At least one ae is required, or this swallows hahaha, which marks nothing',
  '^(?:wk){2,}w?k?$':
    'Indonesian wkwkwk',
  '^5{3,}$':
    'Thai: five is pronounced ha, so 555 reads hahaha. Also used in Lao',
  '^w{3,}$':
    'Japanese w for warai. Marks nothing: www is a hostname token too',
  '^(?=.*ｗ)[wｗ]{2,}$':
    'Japanese warai typed full-width, or both ways in one laugh, which no hostname ever is',
  '^2+3{3,}$':
    'Mandarin 2333. Three threes minimum: 233 on its own is the emoticon number, and a number',
  '^(?:x+d+|(?:xd){2,})$':
    'xd and xdxd. The repeated syllable was the form that used to slip through',
  '^m+d+r+(?:d+r+)*$':
    'French mort de rire, mdrdr included',
  '^x?p+t+d+r+$':
    'French pete de rire, and xptdr',
  '^(?=.*é)(?:h[eé]){2,}h?[eé]?$':
    'French hehe with its accent, the sly register',
  '^asg$':
    'Swedish, short for asgarv, uproarious laughter',
  '^wa?(?:kaka)+k?a?$':
    'Indonesian wakaka',
  '^(?:xi){2,}x?i?$':
    'Indonesian xixixi',
  '^(?:ha3)+$':
    'Malay ha3, the 3 standing for a third ha',
  '^а*х+а+х+[ха]*0*$':
    'Cyrillic khakh, a held vowel (хаааха) and the smile typed after it, )0',
  '^(?=.{4})[ах]*пх(?:[ах]|пх)*п?$':
    'Russian pkhakha, the laugh bursting out. From four letters: пх is pH and пхп is PHP',
  '^(?:(?:му|[мву])(?=х)|муа|(?:ва|уа)(?=.{4}))?(?=[ха]*(?:хаха|ахах))[ха]{4,}(?:[ъз]+|(?<=.{7})[хавъз]+)?$':
    'Russian vakhakha, mkhakha, and a long laugh with a slipped end. Never Bulgarian махах and махаха (took off), nor хахав (silly)',
  '^(?=(?:[авпы]*х){2})(?=(?:[хвпы]*а){2})(?=.*ы|(?:[авп]*х){3}.*$(?<=.{9}))[хавпы]{7,}$':
    'Russian laugh mashed across the neighbouring keys; a shape rule, no source lists it. With an ы, which Bulgarian does not write, or from nine letters: хапвах and хапваха are Bulgarian verbs',
  '^(?=[хавпыз]*ъ)(?=(?:[авпыз]*[хъ]){2})(?=.{10}|(?:[хавпыз]*ъ){3}.*$(?<=.{9}))[хавпыъз]+$':
    'Russian mash with the hard sign, typed beside х and з. Long only: пъхвах, впъхваха and запъваха are Bulgarian verbs. Live chat, 2026-12-28',
  '^бг{2,}$':
    'Russian bgg, a smirk',
  '^[иэ]?(?:(?:хи-?){2,}|(?:хе-?){2,}|(?:гы-?){2,})х?$':
    'Cyrillic hihi, hehe and gygy, with or without the hyphen',
  '^(?:л+о+л+(?:о+л+)*|к+е+к+(?:е+к+)+)$':
    'lol typed in Cyrillic, and kek repeated: once, кек is also a word in Bulgarian subtitles',
  '^(?:(?:ها){2,}ي?|ه{3,}[اه]{0,4}ي?)$':
    'Arabic and Persian haha, with the hay after it. Never the alef before it: اههه is a sigh',
  '^(?=.*(?:خخ|ههه))[هخ]{3,}$':
    'Persian and Arabic khkhkh mixed with h',
  '^[噗哇]?(?:哈){2,}啊*$':
    'Mandarin haha trailing into a, or starting with pu, the snort',
  '^(?=[ха]*(?:ахах|ахха|хаах|хаха))[ха]+$':
    'Cyrillic hahaha and ahahaha',
  '^х{3,}$':
    'Cyrillic khkhkh: the letter repeated on its own, without the vowel',
  '^г{3,}$':
    'Cyrillic gggg, the older Slavic form',
  '^(?:хα|χα){2,}χ?α?$':
    'Greek chacha. Greek script is not in the script pre-check',
  '^(?:χ[εοι]){2,}$':
    'Greek cheche, chocho and chichi',
  '^ه{3,}$':
    'Arabic hhh',
  '^خ{3,}$':
    'Arabic and Persian khkhkh',
  '^ח{3,}$':
    'Hebrew chchch',
  '^ㅍ?[ㅋㅎㅠㅜ]*[ㅋㅎ][ㅋㅎㅠㅜ]*(?:(?:(?<=[ㅋㅎ])ㅌ|(?<=[ㅋㅎ]{2})[ㄱㄴㅁ])(?=[ㅋㅎ])[ㅋㅎㅠㅜ]+)*$':
    'Korean jamo kk and hh typed on their own, with tears (ㅋㅋㅠㅠ), the p of puhaha (ㅍㅎㅎ) or one neighbouring key inside (ㅋㅋㅌㅋㅋ). A key at the head stays a word: ㅇㅋㅋㅋ is "ok" and a laugh',
  '^[푸크으아]?(?:([하크키히흐헤호후낄껄킥큭캬])\\1+(?!\\1))+[ㅋㅎㅠㅜ]*$':
    'Korean hahaha, keukeuke, kiki, hihi, hehe, hoho, puhaha typed as full syllables, each one twice or more: 하키 is hockey, 후크 a hook',
  '^(?:哈){2,}$':
    'Mandarin haha',
  '^(?:呵){2,}$':
    'Mandarin hehe, the dry register',
  '^(?:[wｗ]*草+|大草原)[wｗ]*$':
    'Japanese grass, from www looking like blades of it; repeated and mixed with w in chat',
  '^(?:हा){2,}$':
    'Devanagari haha',
  '^(?:হা\\s?){2,}$':
    'Bengali haha',
  '^a*(?:ha){2,}h?a*$':
    'hahaha, everywhere',
  '^(?:he){2,}h?e?$':
    'hehehe, everywhere',
  '^(?:hi){2,}h?i?$':
    'hihihi, everywhere including Vietnamese',
  '^(?:ah){2,}a?$':
    'ahahah, common in Italian and Turkish',
  '^l+o+l+(?:o+l+)*$':
    'lol and lolol',
  '^l+m+f?a+o+$':
    'lmao and lmfao',
  '^rofl$':
    'rofl, rolling on the floor laughing, borrowed into many languages',
  '^ke+k+w*$':
    'kek and kekw, from streaming chat, w stretched as in KEKWWWW',
  '^(?=(?:.*j){2})(?=(?:.*a){2})[jas]{6,}$':
    'Spanish jajaja typed across the j, a, s keys (JAJSJAJS); a shape rule, no source lists it',
  '^(?=(?:.*h){2})(?=(?:.*a){2})[has]{6,}$':
    'hahaha typed across the h, a, s keys (HAHAHSHA); a shape rule, no source lists it',
  '^k(?:sk){2,}s?$':
    'ksksk, Brazilian and Turkish chat laughter; marks no language because both use it',
  '^a?(?=(?:.*s){2})(?=(?:.*j){2})[sj]{4,}a?$':
    'Turkish sjsj and the Spanish jsjs typed unevenly; both write it, so no mark. Seen on live chat (2026-12-28)',
  '^(?:(?:(?:[b-ik-z]|mo?u|bu|bw|mw)[haj]{5,}|[haj]{7,})(?<=(?:jaja|ajaj)[haj]*)[b-df-hj-np-tv-xz]{0,3}|(?=.*(?:jaja|ajaj))[haj]{6})$':
    'the same on j (wajaja, jajahahah), longer when no letter opens it: ajaja and ajajat are Finnish words, jajahan is Indonesian',
  '^(?:[a-z]|mo?u|bu|bw|mw)?(?=[haj]*(?:haha|ahah))[haj]{5,}[b-df-hj-np-tv-xz]{0,3}$':
    'bahahaha, muahaha, wajaja, hahahasdh: a long laugh with an opening or a slipped end. The end takes no vowel, "jajajano" says no. Live chat, 2026-12-28',
  '^(?:jo){3,}j?o?$':
    'Spanish jojojo, the same laugh. Three times: jojo is a name',
  '^(?:xa){3,}x?d*$':
    'xaxaxa, the Cyrillic laugh on Latin keys, and xaxaxad',
  '^x+d{3,}([a-z])\\1*$':
    'xddd ending on a held stray key: XDDDDSSS. Live chat, 2026-12-28',
  '^k{3,}j+k*$':
    'kkkj, Brazilian kkkk with the neighbouring j; chat usage, not in the three sources',
  '^(?:hau|hua){2,}h?$':
    'hauhau and huahua, Brazilian chat laughter; chat usage, not in the three sources',
  '^(?:kw){2,}k?$':
    'kwkw, the Indonesian wkwk started on the other key; chat usage',
  '^(?:a?wok){2,}$':
    'awokawok, Indonesian chat laughter; chat usage, not in the three sources',
  '^а?(?:за){2,}$':
    'Russian azaza, an internet laugh; the script already names the language',
  '^х+д+$':
    'Russian xD typed on the Cyrillic layout; the script already names the language',
  '^ワロタ+[wｗ]*$':
    'Japanese net slang warota, I laughed; kana already names the language',
  '^笑死(?:了|我了)?$':
    'Chinese xiaosi, dying of laughter; Han does not decide zh against ja, so no mark',
  '^xswl$':
    'Chinese pinyin initials of xiao si wo le, dying of laughter; Latin, so no mark claimed',
  '^(?:อิ){2,}$':
    'Thai ii, a giggle like hihi; the script already names the language',
  '^(?=[ha]*h[ha]*h)(?=[ha]*a[ha]*a)[ha]{6,}$':
    'hahaha mistyped: hahhahahahahahha, AHAHAAHAH. Measured reaching the engine on live Kick chat (2026-10-17). Six letters minimum, no word is made of h and a alone',
  '^(?=[ja]*j[ja]*j)(?=[ja]*a[ja]*a)[ja]{6,}$':
    'Spanish jajaja mistyped: jJAAJAJJA. Same live capture, same six-letter floor',
  '^u?wu$|^owo$':
    'uwu and owo',
};

/** For tests and for anyone auditing the table rather than trusting it. */
export const LAUGHTER_FORMS: ReadonlyArray<Readonly<FormeDeRire>> = FORMES;
