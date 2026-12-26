import { MAX_TEXT_LENGTH } from '~/shared/constants';
import { MARK_SOURCE } from '~/shared/links';

/**
 * English chat abbreviations, spelled out before an English line goes to the
 * engine for a reader in another language.
 *
 * Google leaves most of these as they are, so the reader gets "ngl c'était
 * propre", or worse, reads them as something else: "idc about the score" came
 * back as "je ne sais pas à propos du score", "lmk when he goes live" as "je
 * verrai quand il sera en direct" and as "kkkkk quando ele entrar ao vivo",
 * "wyd chat" as "charla de la jornada laboral", "irl" as "merde". Spelled out,
 * the same lines come back as what was said. "he is the goat" came back as
 * "c'est lui la chèvre", "el es la cabra", "er ist die Ziege".
 *
 * Measured on 34 chat lines into all 42 other languages, one Google request per
 * language: of 1386 abbreviations, 952 came back exactly as typed. Spelled out,
 * none did.
 *
 * Only abbreviations Google gets wrong are here. `pls`, `btw`, `thx`, `omg`,
 * `bc`, `ppl`, `fyi` and `u` were measured and come back right as they are.
 * `af`, `asf` and `tf` come back WORSE spelled out: "fast asf" became "rapide
 * comme de la merde" where Google alone said "très rapide".
 *
 * The caller spells out only lines the detector reads as English and that carry
 * no letter English does not write. `w` is a preposition in Polish, `l` an
 * article in French and Romanian; measured on 1085 foreign chat lines and 4920
 * Tatoeba lines, that gate rewrites none of them.
 */
const SPELLED_OUT = new Map<string, string>(Object.entries({
  ngl: 'not gonna lie',
  icl: "I can't lie",
  fr: 'for real',
  frfr: 'for real',
  tbh: 'to be honest',
  tbf: 'to be fair',
  imo: 'in my opinion',
  rn: 'right now',
  nvm: 'never mind',
  wdym: 'what do you mean',
  istg: 'I swear',
  ong: 'I swear',
  idc: "I don't care",
  idek: "I don't even know",
  ikr: 'I know, right',
  irl: 'in real life',
  lmk: 'let me know',
  hbu: 'how about you',
  wyd: 'what are you doing',
  w: 'win',
  l: 'loss',
  mf: 'motherfucker',
  ofc: 'of course',
  jk: 'just kidding',
  dw: "don't worry",
  atp: 'at this point',
  fs: 'for sure',
  iirc: 'if I remember correctly',
  goat: 'greatest of all time',
  ig: 'I guess',
  gl: 'good luck',
  smh: 'disappointing',
  sm: 'so much',
}));

/**
 * Chat shorthand of other languages. Each entry has two independent sources (a
 * Wiktionary edition and a slang dictionary) and beat the engine on real chat.
 * Applied only to the text the engine gets, only when the looked-up language of
 * the line is this one.
 *
 * Google left `slk` as typed and read `pqp` as `pq`, "because". Measured on the 9
 * Google outputs of the 3 real lines these reach, two blind judges: 10.5 penalty
 * points a line before, 0.72 after. One of the 3 lines, untranslated before, now
 * comes back with a word Google seems to have invented, which the judges did not
 * score; without it, 3.25 and 0.25 on 6 outputs.
 *
 * `vc` and `tb` were measured and Google already gets them right. `msm` gains
 * nothing and "mesmo" can come back as "the same". `pfv`, `vtnc`, `mdr` and `wlh`
 * have two sources too, but no real line carrying them got a looked-up language,
 * so they were never measured.
 */
const SPELLED_OUT_BY_LANGUAGE = new Map<string, Map<string, string>>([
  ['pt', new Map(Object.entries({
    slk: 'você é louco',
    pqp: 'puta que pariu',
  }))],
]);

export function spellOutForLanguage(text: string, language: string | undefined): string {
  const table = language ? SPELLED_OUT_BY_LANGUAGE.get(language) : undefined;
  if (!table) return text;
  return text.replace(/[\p{L}\p{N}']+/gu, (word) => table.get(word.toLowerCase()) ?? word);
}

/** "follow my ig" is Instagram, and so is "ig" after any of these. */
const INSTAGRAM_BEFORE = /(^|[^\p{L}])(my|on|his|her|their|your|ur|the)[^\p{L}]+$/iu;

/** Who the slang is about: "he is cooked" is chat, "the chicken is cooked" is dinner. */
const WHO = String.raw`(?:i|he|she|we|you|they|u|bro|bruh|chat|dude|streamer|this guy|my guy|this man)`;
/** The same without "they", which is as often the food or the plates. */
const ONE = WHO.replace('they|', '');
const IS = String.raw`(?:\s+(?:am|is|are|was|were|r|look|looks)|['’](?:m|s|re)|(?<=(?<!\p{L})i)m|(?<=he)s|(?<=they|you)re|(?<=(?<!\p{L})u)r)`;
const VERY = String.raw`(?:\s+(?:so|absolutely|totally|completely|actually|really|just|too|literally|straight|pure|kinda|pretty|fully|all|always))*`;
/** The sentence stops here, or goes on with a chat tail: "he is cooked fr", never "he got cooked food". */
const END = String.raw`(?=\s*(?:$|[^\p{L}\p{N}\s]|(?:fr|frfr|bro|bruh|man|dude|chat|guys|lol|lmao|ngl|tbh|rn|now|today|tonight|again|already|and|but|because|cuz|if|when|after|though|tho)(?![\p{L}\p{N}])))`;

/** The line stops here, at most after a "bro", a name or a link: their marks hold letters. */
const STOP = String.raw`(?=(?:\s*(?<![\p{L}\p{N}])(?:fr|frfr|bro|bruh|man|dude|chat|guys|lol|lmao|ngl|pls|please)(?![\p{L}\p{N}])|[^\p{L}\p{N}\uE000]*${MARK_SOURCE})*[^\p{L}\p{N}]*$)`;
/** Words that make "mid" an opinion: "it's mid" alone is as often the lane. */
const INTENSE = '(?:so|really|absolutely|totally|completely|pretty|kinda|straight|pure|super)';
/** Before "no cap", what makes it a missing cap or limit: "there is literally no cap", "it came with no cap". */
const A_REAL_CAP = String.raw`(?:\p{L}+ly|there|theres|is|was|are|were|be|isnt|ain['’]?t|has|have|had|got|get|with|of|on|at|a|the|puts?|sees?|saw|needs?|needed|wants?|wears?|wearing|finds?|found|lost|means?|still|just|also|even|basically|currently|now|yet|with|and|or|but|so|set|by)`;
/** What comes before an opinion: nothing, or "a", "that's a", "what a". Never a verb ("took the L, take a break"). */
const NOUN_NEXT = String.raw`(?<=^|(?<!\p{L})(?:a|an|this|that|what|such|another|worst|best|biggest|huge|massive|my|your|his|her) )`;

/**
 * Chat slang that Google translates word for word, and its plain English.
 *
 * Measured on the free endpoint, 68 English chat lines into French, Spanish, German and
 * Portuguese: "he is cooked" came back as "il est cuit", "no cap this is good" as "pas de
 * plafond", "stop glazing" as "arrêter le vitrage", "he got clapped" as "il a été applaudi",
 * "he is so goated" as "il est tellement capricieux". Said plainly, those
 * a rule reaches come back as meant, read one by one in French, Spanish and Polish.
 *
 * An ordinary sentence spoiled costs more than slang missed: "it's mid", "he is locked in", "that
 * was sick" and "stop throwing" alone go as typed, and "no cap" counts only at an end of the line.
 *
 * Every rule holds the whole expression and what must stand around it, because the words
 * have an ordinary meaning too: a mid lane, cooked food, a tilted screen, a cap on a bottle.
 * Left out for having both in a chat: "he fell off", "he choked", "he is cooking", "he sold",
 * "I'm dead", "he is a bot". Same gate as the abbreviations: an English line, another reader.
 */
const SAID_PLAINLY: [RegExp, string][] = ([
  [`(got|get|gets|getting) clapped${END}`, '$1 destroyed'],
  [`(^|${ONE}(?:${IS})?${VERY} )(got|get|gets|getting) cooked(?! and)${END}`, '$1$2 destroyed'],
  [`(${ONE}${IS}${VERY}) cooked(?! and)${END}`, '$1 doomed'],
  [`let (him|her|them|me|bro|us) cook${STOP}`, 'let $1 do it'],
  [`(that(?:['’]?s| is)) no cap${STOP}`, '$1 the truth'],
  [String.raw`(?<=^[^\p{L}\p{N}]*)no cap(?=${STOP}|[^\p{L}\p{N}\s]+ (?!no )|,? (?:this|that|thats|the|i|im|he|hes|she|shes|we|they|you|u|it|its|bro|my|best|worst)(?!\p{L}))`, 'seriously'],
  [String.raw`(?<!(?:['’]s|(?:^|[^\p{L}])${A_REAL_CAP})[\s,]+)(?<=[\p{L}\p{N}][^\p{L}\p{N}]*)no cap${STOP}`, 'seriously'],
  [String.raw`((?:that|this|it)(?:['’]?s| is))(?: all)? cap${END}`, '$1 a lie'],
  [`stop (?:the cap|capping|cappin)${END}`, 'stop lying'],
  [`(${WHO}${IS}${VERY}) cappin(?:g|['’])?${END}`, '$1 lying'],
  [`(${WHO}${IS})${VERY} cracked(?= at (?:this|that|it|the game)(?!\\p{L})|${END})`, '$1 insanely good'],
  [String.raw`(?<=^[^\p{L}\p{N}]*(?:(?:bro|bruh|dude|chat|please|pls|just) )?)touch(?: some)? grass${END}`, 'go outside'],
  [String.raw`(?<!(?:can|could|do|did|does|would|should|wo)(?:n['’]?t| not) |cannot |never |not )go touch(?: some)? grass${END}`, 'go outside'],
  [`(${WHO}(?: really| just| all)? (?:should|needs? to|gotta|have to|has to)(?: really| just)?) touch(?: some)? grass${END}`, '$1 go outside'],
  [String.raw`((?:this|that|the|new|his|her) (?:song|track|beat|music|album|intro|remix|playlist)) slaps(?: hard)?${END}`, '$1 is amazing'],
  [`(this|it) slaps(?: hard)?${END}`, '$1 is amazing'],
  [`throwing (?:the|this) (?:game|match|round)${END}`, 'losing the game on purpose'],
  [`stop throwing(?= (?:bro|bruh|man|dude|guys)${STOP})`, 'stop losing on purpose'],
  [`stop throwing (?:games|ranked|(?:my|our) (?:games|ranked))${STOP}`, 'stop losing games on purpose'],
  [`((?:song|beat|track|clip|outfit|fit|intro|game|stream)(?:['’]?s| is| was)${VERY}) fire${STOP}`, '$1 amazing'],
  [`((?:this|that|it)(?:['’]?s| is| was) (?:so|straight|pure|absolutely)) fire${STOP}`, '$1 amazing'],
  ['(what|such) a banger (song|track|beat|tune|clip|video|game|remix)', '$1 a great $2'],
  [`(what|such) a banger${END}`, '$1 a great one'],
  [`((?:game|song|stream|show|movie|food|map|skin|update|content)(?:['’]?s| is| was)${VERY}|(?:this|that|it)(?:['’]?s| is| was) ${INTENSE}|^(?:so|kinda|pretty|super)) mid${END}`, '$1 mediocre'],
  [`(${ONE}${IS})${VERY} washed(?: up)?${STOP}`, '$1 not as good as before'],
  [`(${ONE}${IS})(?: just| actually| really)? so washed(?: up)?(?! (?:and|now|today|tonight)(?!\\p{L}))${END}`, '$1 not as good as before'],
  [`${NOUN_NEXT}w take${END}`, 'good opinion'],
  [`(?<=^|(?<!\\p{L})(?:is|was|such|that|this|what|['’]s) )an l take${END}`, 'a bad opinion'],
  [`${NOUN_NEXT}l take${END}`, 'bad opinion'],
  [`${NOUN_NEXT}hot take${END}`, 'controversial opinion'],
  ['ate and left no crumbs', 'did it perfectly'],
  [`((?:he|bro)(?:['’]?s| is| thinks he(?:['’]?s| is))) him${END}`, '$1 the best'],
  [`(^|${WHO}${IS}${VERY} )built different${END}`, '$1on another level'],
  ['^(?:lowkey|low-key|highkey|high-key)(?= (?:this|that|the|i|my|he|she|we|they|you|it|im|its)(?!\\p{L}))', 'honestly'],
  [String.raw`(?<=^|(?<!\p{L})(?:i|im|i['’]m|he|she|we|they|you|u|bro|is|was|are|am|['’]s|and|but) )(?:lowkey|low-key)(?= \p{L})`, 'kind of'],
  [String.raw`(?<=^|(?<!\p{L})(?:i|im|i['’]m|he|she|we|they|you|u|bro|is|was|are|am|['’]s|and|but) )(?:highkey|high-key)(?= \p{L})`, 'really'],
  [`(${WHO}${IS}${VERY}) tilted${END}`, '$1 angry'],
  [`(${WHO}${IS}${VERY}) trippin(?:g|['’])?${END}`, '$1 talking nonsense'],
  [`(${WHO}${IS}${VERY}) salty${STOP}`, '$1 upset'],
  [`stop glazing${END}`, 'stop flattering people'],
  [String.raw`(stop|keep|keeps|${WHO}${IS}${VERY}) glazing (him|her|them|me|this guy|bro)`, '$1 flattering $2'],
  [`(${WHO}${IS}${VERY}) glazing${END}`, '$1 flattering people'],
  [`(?<=^[^\\p{L}\\p{N}]*(?:(?:just|please|pls|bro|chat) )?|(?:need to|needs to|gotta|have to|time to|let['’]?s) )lock in(?= (?:bro|bruh|dude|man|guys)${STOP})`, 'focus'],
  [`caught lacking${END}`, 'caught off guard'],
  [`(^|(?:that|this|it)(?:['’]?s| is| was) )crazy work${END}`, '$1insane'],
  ['a goated', 'an amazing'],
  ['so goated', 'so good'],
  [`(^|${WHO}${IS} )(?:the )?goated${END}`, '$1the best'],
  ['the goated', 'the best'],
  ['goated', 'amazing'],
  ['(got|get|gets|was|were|been) one[ -]?tapped', '$1 killed in one shot'],
  ['one[ -]?tapped (him|her|them|me|you|us)(?! (?:on|in|with))', 'killed $1 in one shot'],
  [`clutch or kick${STOP}`, 'win it or get kicked'],
  [`fumbled the bag${END}`, 'wasted the chance'],
  [`(${WHO}(?: really| just)?) fumbled${END}`, '$1 messed up'],
] as [string, string][]).map(([re, plain]) => [new RegExp(String.raw`(?<![\p{L}\p{N}])(?:${re})(?![\p{L}\p{N}])`, 'giu'), plain]);

/** Nearly every line holds none of these: one look instead of forty. */
const MAYBE_SLANG =
  /cook|cap|crack|grass|slap|throwing|clapped|fire|banger|mid|wash|take|crumbs|him|built|key|tilted|trippin|salty|glazing|lock|lacking|crazy|goated|tapped|clutch|fumbled/i;

function sayPlainly(text: string): string {
  if (!MAYBE_SLANG.test(text)) return text;
  let out = text;
  for (const [re, plain] of SAID_PLAINLY) out = out.replace(re, plain);
  return out;
}

export function spellOutAbbreviations(text: string): string {
  const plain = sayPlainly(text).replace(/[\p{L}\p{N}']+/gu, (word, offset: number, text: string) => {
    const lower = word.toLowerCase();
    if (lower === 'ig' && INSTAGRAM_BEFORE.test(text.slice(0, offset))) return word;
    // A lone letter against a dot or a slash is an initial or a shorthand:
    // "L.A.", "w/ the boys". Only a free-standing W or L is the verdict.
    if (word.length === 1 && /[./&-]/.test((text[offset - 1] ?? '') + (text[offset + 1] ?? ''))) return word;
    return SPELLED_OUT.get(lower) ?? word;
  });
  // The worker refuses a longer text: a wall of "no cap" goes as typed rather than not at all.
  return plain.length > MAX_TEXT_LENGTH ? text : plain;
}
