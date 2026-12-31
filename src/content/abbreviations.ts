import { MAX_TEXT_LENGTH } from '~/shared/constants';
import { MARK_SOURCE } from '~/shared/links';
import { CUT_BY_EMOTE, SITE, END, KEY_DOES, latin, OF_A_KIT, rules, sayInContext, STOP } from './englishInContext';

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
 * `af`, `asf` and `tf` come back WORSE spelled out here (`englishInContext.ts` says them with their adjective): "fast asf" became "rapide
 * comme de la merde" where Google alone said "très rapide".
 *
 * The caller spells out only lines the detector reads as English and that carry
 * no letter English does not write. `w` is a preposition in Polish, `l` an
 * article in French and Romanian; measured on 1085 foreign chat lines and 4920
 * Tatoeba lines, that gate rewrites none of them.
 *
 * From `idgaf` on: a dictionary page each, compared on Google one by one (2026-12-28), alone and in a sentence.
 * The pages, the other languages that write the same letters, and the words left out: docs/chat-abbreviations.md.
 */
export const SPELLED_OUT: ReadonlyMap<string, string> = new Map<string, string>(Object.entries({
  // "Not gonna lie" at the end of a line was read with what stood before: "fair price not gonna lie" came back as a price that will not lie.
  ngl: 'honestly',
  icl: 'honestly',
  fr: 'for real',
  frfr: 'for real',
  tbh: 'honestly',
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
  goat: 'best of all time',
  ig: 'I guess',
  gl: 'good luck',
  smh: 'what a shame',
  sm: 'so much',
  idgaf: "I don't give a fuck",
  idfk: "I don't fucking know",
  idrc: "I don't really care",
  idec: "I don't even care",
  idts: "I don't think so",
  idgi: "I don't get it",
  iykyk: 'if you know, you know',
  ykwim: 'you know what I mean',
  wbu: 'what about you',
  wya: 'where are you',
  wym: 'what do you mean',
  wtv: 'whatever',
  wth: 'what the hell',
  wdyt: 'what do you think',
  wsp: "what's up",
  wsg: "what's up",
  hru: 'how are you',
  stfu: 'shut the fuck up',
  sybau: 'shut the fuck up',
  gtfo: 'get the fuck out',
  gtfoh: 'get the fuck out of here',
  ffs: "for fuck's sake",
  fml: 'my life is fucked',
  jfc: 'fucking hell',
  mfs: 'people',
  ikyfl: "you're fucking lying",
  kys: 'kill yourself',
  smfh: 'what a shame',
  ihy: 'I hate you',
  ily: 'I love you',
  ilysm: 'I love you so much',
  oml: 'oh my god',
  ty: 'thank you',
  tysm: 'thank you so much',
  tyvm: 'thank you very much',
  nty: 'no thank you',
  np: 'no problem',
  nbd: 'no big deal',
  yw: "you're welcome",
  gn: 'good night',
  brb: 'be right back',
  gtg: 'gotta go',
  ttyl: 'talk to you later',
  omw: 'on my way',
  hmu: 'contact me',
  icymi: 'in case you missed it',
  tmi: 'too much information',
  ftw: 'for the win',
  nvr: 'never',
  tmr: 'tomorrow',
  tmrw: 'tomorrow',
  tdy: 'today',
  tn: 'tonight',
  g2g: 'gotta go',
  l8r: 'later',
  gr8: 'great',
  w8: 'wait',
  any1: 'anyone',
  some1: 'someone',
  every1: 'everyone',
  cya: 'see you',
  otw: 'on the way',
  atm: 'right now',
  omds: 'oh my god',
  yk: 'you know',
  fym: 'what the fuck do you mean',
  wtaf: 'what the actual fuck',
  smd: 'suck my dick',
  tfw: 'that feeling when',
  gj: 'good job',
  gz: 'congratulations',
  gratz: 'congratulations',
  ull: "you'll",
  bcs: 'because',
  bouta: 'about to',
  typa: 'type of',
  allat: 'all that',
  gaf: 'give a fuck',
  smt: 'something',
  sumn: 'something',
  gud: 'good',
  rly: 'really',
  rlly: 'really',
  defo: 'definitely',
  deffo: 'definitely',
  probs: 'probably',
  deadass: 'seriously',
  sus: 'suspicious',
  ded: 'dead',
  crine: 'crying',
  bs: 'bullshit',
  fk: 'fuck',
  fuk: 'fuck',
  fkn: 'fucking',
  fkin: 'fucking',
  mfer: 'motherfucker',
  mfers: 'motherfuckers',
  pmo: 'pisses me off',
  dih: 'dick',
  shi: 'shit',
  shii: 'shit',
  cuh: 'bro',
  bruv: 'bro',
  blud: 'bro',
  gng: 'bro',
  vro: 'bro',
  unc: 'old man',
  ight: 'alright',
  srsly: 'seriously',
  vc: 'voice chat',
  // In capitals Google keeps it: "mods are afk" came back as "les mods sont nuls".
  afk: 'AFK',
}));

/**
 * Those that no language of the extension writes for anything else: a line made of them alone is English, on any
 * channel. The others name nothing alone: `ty` is "you" in Czech and Polish, `hru` a game in Czech, `kys` a kiss in Danish.
 */
export const ENGLISH_ANYWHERE: ReadonlySet<string> = new Set([
  'idgaf', 'idfk', 'idrc', 'idts', 'idgi', 'iykyk', 'ykwim', 'wbu', 'wya', 'wth', 'wdyt', 'stfu', 'sybau', 'gtfo', 'gtfoh', 'ikyfl', 'smfh',
  'ihy', 'ilysm', 'tysm', 'tyvm', 'nty', 'yw', 'brb', 'gtg', 'ttyl', 'omw', 'hmu', 'icymi',
  'fym', 'wtaf', 'omds', 'deadass', 'l8r', 'any1', 'some1', 'every1', 'rlly', 'bruv',
  'wdym', 'istg', 'idc', 'idek', 'ikr', 'lmk', 'hbu', 'wyd', 'iirc', 'nvm', 'tbh', 'ofc', 'smh',
]);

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
  const table = language ? SPELLED_OUT_BY_LANGUAGE.get(language.split('-')[0]!) : undefined;
  if (!table) return text;
  // Not in a name, a hashtag or a command.
  const plain = text.replace(/(?<![\p{L}\p{N}_@#/]|(?<![\p{L}\p{N}])!)[\p{L}\p{N}']+(?![\p{L}\p{N}_])/gu, (word) => table.get(word.toLowerCase()) ?? word);
  return plain.length > MAX_TEXT_LENGTH ? text : plain;
}

/** "follow my ig" is Instagram, and so is "ig" after any of these. */
const INSTAGRAM_BEFORE = /(?:(?:^|[^A-Za-z])(?:my|on|his|her|their|your|ur|the)|(?:^|(?<![A-Za-z])(?:please|pls|plz|drop|send|post)\s+)link|(?<![A-Za-z])(?:twitter|tiktok|snap|insta)\s*(?:and|or|[&,/]))[^A-Za-z]+$/iu;
const INSTAGRAM_AFTER = /^\s+(?:stor(?:y+|ies)|posts?|updates?|reels?|pages?|account|handle|username)(?![A-Za-z])/iu;
const INSTAGRAM_FIRST = /^(?:\s*:\s*(?!l(?:ol|ma)|[pd](?![A-Za-z]))@?[A-Za-z\d]|\s+is the(?![A-Za-z]))/iu;
/** "I'm gtg" is good to go. */
const TO_BE_BEFORE = /(?:(?<![A-Za-z])(?:am|is|are|be|all|im|were|hes|shes)|['’](?:m|s|re))\s+$/iu;
/** "ty nikdy nejsi right" and "a ty vole" read as English too: thanks end what is said, or go to someone or for something. */
const THANKS_AFTER = /^\s*(?:$|[^A-Za-z\d\s'’]|(?:for|so|sm|very|all|bro|man|dude|guys|chat|chief|mods|lol|everyone|again|sir|hbu|wbu)(?![A-Za-z]))/iu;
const YOU_BEFORE = /(?<![A-Za-z])(?:a|i|co|to|jak|ale|kto|kdo|gdzie|kde|nie|ne|ze|że|že|jsi|si|jesteś|jestes)\s+$/iu;
const WHAT_THE_HELL_AFTER = /^\s*(?:$|[^A-Za-z\d\s]|(?:is|are|was|were|do|does|did|happened|just|bro|man|dude|chat|guys|lol)(?![A-Za-z]))/iu;
/** "no prob", "a later prob", "99 probs". */
const A_PROBLEM = /(?<![A-Za-z])(?:no|a|the|my|your|ur|his|her|their|big|biggest|another|later|other|main|only|got|get|have|has|had|any|many|some|more|these|those|with|of|same|own|solve|cause|causing|causes|health|money|trust|\d+)\s+$/iu;
/** "a l w a y s": a word spelled out, where "w w w" is not. */
const SPACED_OUT = /(?<![A-Za-z])(?=(?:[A-Za-z][ ,]+)*[^\P{L}wl][ ,])(?:[A-Za-z][ ,]+){3,}[A-Za-z](?![A-Za-z])/iu;
/** "The letters q, w and x", "an upside-down W". */
const A_LETTER = /(?<![A-Za-z])(?:letters?|alphabet|symbol|upside[- ]down|(?:line|strike) through)(?![A-Za-z])/iu;
const QUOTED = /["“«']$/u;
const UNQUOTED = /^["”»']/u;
const VERDICT_BEFORE = /(?:^|[^A-Za-z\d\s'’&]\s*|(?<![A-Za-z])(?:an?|was|is|its|it['’]s|thats|that['’]s|good|great|first|deserved|bro|nah|this|such|two|three|more|\d+|another|big|huge|massive|fat|easy|nice|common|actual|def|definite|real|certified|straight|absolute|total|pure|insane|crazy|major|solid|rare|biggest|free|quick|ez|yeah|yea|speed|fuck(?:ing|in)|(?:got|get|take|took|takes|taking|for|need|want|with|on|gimme|give me|give us|deserves?) the|(?:got|get|gets|take|took|takes|taking|need|want) (?:my|your|ur|his|her|their|that)|[wl] or|gimme|gimme that|chat|put|type|spam|drop|[wl])\s+)$/iu;
/** What follows the key that opens a line: "W is a cc", "W and smite". A verdict is said of something, or alone. */
const KEY_SUBJECT = new RegExp(String.raw`^\s*=|^\s+(?:is|was|${KEY_DOES}|into|onto|on|off|the|them|it|then|while|up|(?:and|or)(?! (?:[wl]|ratio)(?![A-Za-z])))(?![A-Za-z])`, 'iu');
/** The W beside another key: "it's W first then Q". */
const KIT = new RegExp(latin(OF_A_KIT), 'iu');
/** "L is black". "L and ratio" and "L on you" are the verdict. */
const LETTER_SUBJECT = /^\s*=|^\s+(?:is|was|does|gives)(?![A-Za-z])/iu;
/** "Second W of the day", "thank you W mods". */
const VERDICT_AFTER = /^\s+(?:of the (?:day|night|week|stream|year)|streak|mods?|chats?|streams?|streamers?|gifters?|gifted)(?![A-Za-z])/iu;
/** "52 hours W" ends on the verdict, "wait for ur W" on the key. */
const KEY_LAST = /(?:(?<![A-Za-z])(?:the|my|your|ur|his|her|their|its|in|into|with|without|on|for|to|of|at|and|or|not|no|use|uses|used|using|press|pressed|pressing|hold|spam|cast|casts|max|level|take|after|before|then|has|have|had|hit|hits|hitting|miss|missed|land|landed|proc|procs|charge|wait|is|are|does|doing|do|it|why|when|if|you|u|he|she|they|i|we|play|playing|omegalul|second|2nd|first|[a-z])|[^A-Za-z\d\s])\s+$/iu;
/** "W H", "L o L": letters of something else. Not "W o7" nor "W T1". */
const LETTER_AFTER = /^\s+[b-hj-km-tvx-z](?![A-Za-z\d'’])/iu;
/** "When i'm w my mom", never "she w her" or "start w the". */
const WITH_BEFORE = /(?<!(?<![A-Za-z])(?:us(?:e|es|ed|ing)|press|hold|max|level|the|an?|his|her|my|your|ur|q|e|r|then|no|w|l|big|and|she|he|can|to|read(?:ing)?|apply|sav(?:e|ing)|(?<!(?:good|great|bad|nice|the) )start)\s+)(?<=[A-Za-z\d]\s+)$/iu;
/** "Gotta w that", "after you w them": the key, unless it is "with my mom", "with all my heart". */
const KEY_USED = /(?<![A-Za-z])(?:with|or|that|gotta|dont|don['’]t|saved|(?<!(?<![A-Za-z])(?:are|r|is|was|were|be) )(?:you|u))\s+$/iu;
const WITH_MINE = /^\s+(?:all )?(?:my|his|him|her|me|us)(?![A-Za-z])/iu;
const WITH_SOMEONE = /^\s+(?:my|his|him|her|them|me|us)(?![A-Za-z])/iu;
const WITH_AFTER = /^\s+(?:my|his|her|him|them|me|us|the|u|you|a|an|these|those|your|ur|our|their|some|all|it|that|this)(?![A-Za-z]|\s[A-Za-z]\s[A-Za-z](?![A-Za-z]))/iu;
const A_KEY = /^\s+(?:keys?|keybinds?)(?![A-Za-z])/iu;
const SENTENCE_END = new RegExp(`^${END}`, 'iu');
/** "Going to see him brb": run together it is him who comes back. Not "i'll brb". */
const RUN_TOGETHER = new RegExp(latin(String.raw`(?<!(?<!\p{L})(?:i|im|ill|well|will|gonna|to|and|but|or|so|just|then|might|gotta|should|must|can|ok|okay|yo|oh|sorry|sry|guys|chat|bro|now|he|she|we|they|you|u|said|says|it|a|an|the|my|your|ur|his|her|\p{L}+['’]\p{L}+))(?<=[\p{L}\p{N}]) brb(?!_|${SITE})${END}`), 'giu');
/** "i gtg see you tomorrow": run together it is "I must go see you tomorrow". */
const GOODBYE_AFTER = /^\s+(?=(?:see|cya|cu|bye|talk|good|gn|ttyl|catch|love|have|thanks|thank|thx|ty|later|peace)(?![A-Za-z]))/iu;

/** Around "VC" in capitals: Vice City, or the voice chat. */
const A_CITY = /(?<![A-Za-z])(?:gta|vice|mayor|map|missions?|cars?|driv(?:e|es|ing)|police|cops?|heists?|island|rp|rockstar)(?![A-Za-z])/iu;
/** "join VC", "talking to him in VC". Never "the" or "with", which Vice City takes too. */
const VOICE_BEFORE = /(?<![A-Za-z])(?:join(?:s|ed|ing)?|enabled?|(?:get|got|getting|hop|hopped) (?:in|on|out of)|(?:talk|listen|speak|laugh|yell)(?:s|ing|ed)?(?: \S+){0,3} (?:in|on|over))(?: the)?\s+$/iu;
/** "Using VC" ends there, or goes on with someone: "VC mods" and "VC cars" are the city's. */
const USED_ALONE = /^\s*(?:$|[^A-Za-z\d\s]|(?:you|u|he|she|they|we|i|and|or|but|if|to|when|because|instead|rn|now|today|tonight|please|pls)(?![A-Za-z]))/iu;
const A_VOICE = /(?<![A-Za-z])(?:mics?|muted?|teammates?|league|lol ha(?:s|ve)|euw|matchmaking|jungl(?:e|er|ers)|top ?lan(?:e|er))(?![A-Za-z])/iu;

/** "I am tired atm": something goes on. "Rob one atm" is the machine. */
const RIGHT_NOW_BEFORE = /(?<![A-Za-z])(?:am|is|are|was|were|be|not|cant|can['’]?t|dont|don['’]?t|aint|im|its|hes|shes|theyre|youre|were|thats|[A-Za-z]+['’](?:m|s|re)|[A-Za-z]+ing|(?:have|has|got)\s+\S+\s+\S+)(?![A-Za-z])/iu;
const SMD_AFTER = /^\s*(?:$|[^A-Za-z\d\s-]|(?:bro|bruh|bitch|hoe|dude|man|lol|lmao|pussy|fool|loser|streamer|chat|u|you)(?![A-Za-z]))/iu;
const GOAT_BEFORE = /(?<![A-Za-z])(?:is|are|r|was|be|been|you|u|ur|youre|you['’]re|hes|he['’]s|shes|she['’]s|thats|that['’]s|real|actual|true|called|still|really|actually|truly|literally|not|happy (?:birthday|bday)|thank you|thanks|ty|yo|hey|hi)(?: (?:the|da|a real|the real|my))?\s+$/iu;

const MENTION = new RegExp(String.raw`${MARK_SOURCE}|@\S+`, 'gu');
/** What settles a lone W or L stands beside it: a wall of "w w w" is not read whole for each one. A mark in front keeps the start of the line from being taken for it. */
const NEAR = 48;
const near = (before: string): string => (before.length > NEAR ? `a${before.slice(-NEAR)}` : before);

/** Something was said before, and not only the name the line starts with. */
const inSentence = (before: string): boolean => /[A-Za-z]/u.test(before.replace(MENTION, ''));

/** Where one of them is something else in English too. */
const NOT_THERE: Record<string, (word: string, before: string, after: string) => boolean> = {
  ig: (_, before, after) => INSTAGRAM_BEFORE.test(before) || (INSTAGRAM_AFTER.test(after) && !/(?<![A-Za-z])(?:i|you|u|he|she|we|they|it|will|can|could|would|should|to)\s+$/iu.test(before)) || (!/[A-Za-z]/u.test(before) && INSTAGRAM_FIRST.test(after)) || (/(?<![A-Za-z])(?:in|new|from)\s+$/iu.test(before) && /^\s+live/iu.test(after)),
  // "I think Ty won": a first name.
  ty: (word, before, after) => !THANKS_AFTER.test(after) || YOU_BEFORE.test(before) || (word === 'Ty' && /[A-Za-z\d]/u.test(before)),
  // "playing wth others" is "with".
  wth: (_, before, after) => /[A-Za-z\d]\s+$/u.test(before) && !WHAT_THE_HELL_AFTER.test(after),
  // The key of a champion, or "with", more often than the verdict: inside a sentence it is one only where a verdict is due, in capitals too.
  w: (word, line, rest) => {
    const before = near(line), after = rest.slice(0, NEAR);
    return A_KEY.test(after) || (word.length === 1 && KIT.test(`${before} ${after}${rest.length > NEAR ? 'a' : ''}`)) || /[A-Za-z\d]\s*\+\s*$/u.test(before) || /^\s+(?:and|or|then|into)\s+[qer](?![A-Za-z])/iu.test(after) || /^[+>][A-Za-z]/u.test(after) || LETTER_AFTER.test(after) || (!/[A-Za-z]/u.test(before) && (KEY_SUBJECT.test(after) || /^\s+[A-Za-z]+[a-df-z]ed(?![A-Za-z])/iu.test(after))) || A_LETTER.test(before + after) || (!VERDICT_BEFORE.test(before) && (word === 'w' || !(VERDICT_AFTER.test(after) || (/[A-Za-z\d]\s+$/u.test(before) && SENTENCE_END.test(after) && !KEY_LAST.test(before))))) || SPACED_OUT.test(before + word + after);
  },
  l: (word, line, rest) => {
    const before = near(line), after = rest.slice(0, NEAR);
    return A_KEY.test(after) || /(?<![A-Za-z])league of\s+$/iu.test(before) || LETTER_AFTER.test(after) || (!/[A-Za-z]/u.test(before) && LETTER_SUBJECT.test(after)) || A_LETTER.test(before + after) || (word === 'l' && ((!/[A-Za-z]/u.test(before) && /^\s+(?!(?:or|and)\s)[A-Za-z]/iu.test(after)) || !(VERDICT_BEFORE.test(before) || (/[A-Za-z]{3,}\s+$/u.test(before) && SENTENCE_END.test(after))) || SPACED_OUT.test(before + word + after)));
  },
  // A server, a team: the answer to thanks opens, or ends what is said.
  np: (word, before, after) => /^\s*\?/.test(after) || /(?<!(?<![A-Za-z])(?:go|goes|going|come|hold|carry) )(?<![A-Za-z])on\s+$/iu.test(before) || (word === 'NP' && inSentence(before)) || (/[A-Za-z]\s+$/u.test(before.replace(MENTION, '')) && !SENTENCE_END.test(after) && !/(?<![A-Za-z])(?:yea|yeah|yep|yes|of course|its|it['’]s|oh|ok|okay|lol|thanks|ty|sure|bro|man|no|np)\s+$/iu.test(before)),
  gl: (_, before, after) => /\/$/.test(before) || /^[/;]/.test(after),
  // The name of a game.
  gtfo: (_, before) => /(?<![A-Za-z])play(?:s|ed|ing)?\s+$/iu.test(before),
  // Told as "keep yourself safe", the letters are what the joke is about.
  kys: (_, before, after) => /(?<![A-Za-z])(?:keep|kiss) your/iu.test(before + after),
  // Warsong Gulch.
  wsg: (_, before) => /(?<![A-Za-z])(?:in|into)\s+$/iu.test(before),
  // Miss Fortune.
  mf: (_, before, after) => /(?<![A-Za-z])(?:ap|ad|crit|lethality)\s+$/iu.test(before) || /^\s+(?:[qwer]|ult)(?![A-Za-z])/iu.test(after),
  brb: (_, __, after) => /^\s+(?:screen|scene|music|song|overlay|timer)(?![A-Za-z])/iu.test(after),
  gtg: (_, before) => TO_BE_BEFORE.test(before),
  // A shop for game accounts too.
  g2g: (_, before) => !/(?:^|(?<![A-Za-z])(?:i|sorry|sry|ok|okay|but|and|guys|chat))[^A-Za-z\d]*$/iu.test(before) || TO_BE_BEFORE.test(before),
  // The cash machine is robbed in half the games: "right now" ends what is said.
  atm: (word, before, after) => word === 'ATM' || !RIGHT_NOW_BEFORE.test(before) || !SENTENCE_END.test(after) || !/[A-Za-z]/u.test(before) || /(?<![A-Za-z])(?:an|the|this|that|a|at|to|of|and|rob|robbed|steal|stole|find|hit|use|open|from|in|is|no|any|with|by|robs|robbing|sell|buy|near|nearest|green|bank|or|like|your|every)\s+$/iu.test(before),
  // "You" in Portuguese, the Viet Cong, and Vice City: in capitals it is the city until the line speaks of voices or a team.
  // A line all in capitals is read in small letters.
  vc: (word, before, after) => (word === 'VC' && (A_CITY.test(before + after) || !(VOICE_BEFORE.test(before) || (/(?<![A-Za-z])us(?:e|es|ed|ing)\s+$/iu.test(before) && USED_ALONE.test(after)) || A_VOICE.test(before + after)))) || /(?<![A-Za-z])(?:gta|(?<!out )of|vice city|a|the vietnam|que|se|depois|quando|qnd|como|pra|com|de|e|o|eu|mas|pq|porque|nao|não|só)\s+$/iu.test(before) ||
    /^\s+(?:fica|é|eh|e|vai|vem|tem|ta|tá|está|esta|pode|quer|acha|faz|joga|sabe|viu|foi|era|ja|já|nao|não|que|deve)(?![A-Za-z])/iu.test(after),
  // The part soldered on a board: the insult is told to someone, or said of someone, and ends there.
  smd: (_, before, after) => !/(?:^|(?<![A-Za-z])(?:can|could|should|to|gonna|and|just|please|pls|nah|lol|bro|so|bitch|u|you|yall|up|stfu|off))[^A-Za-z\d]*$/iu.test(before) || !SMD_AFTER.test(after),
  // Letters of a trade or a name, in capitals.
  deadass: (_, before) => /(?<![A-Za-z])look(?:s|ed|ing)?\s+$/iu.test(before),
  atp: (word) => word === 'ATP',
  smt: (word, _, after) => word === 'SMT' || /^\s+(?:references?|games?|fans?|ost)(?![A-Za-z])/iu.test(after),
  // "Sm OMEGALUL ked", "sm ite": a word cut in two. "SM Cath": a name.
  sm: (word, before, after) => (word !== 'sm' && inSentence(before)) || /^\s+omegalul\s+[A-Za-z]/iu.test(after) || /^\s+(?:ite|oked?|oking)(?![A-Za-z])/iu.test(after) || (word === 'SM' && /^\s+\p{Lu}\p{Ll}/u.test(after)),
  // Ong is a name too.
  ong: (_, before) => /(?<![A-Za-z])(?:looks?|looking|sounds?|sounding) like\s+$/iu.test(before),
  // The chat interface of Twitch.
  tmi: (_, before, after) => /(?<![A-Za-z])(?:the|an?|uses?|using)\s+$/iu.test(before) || /^\s+(?:lists?|messages?|msgs?|api|client|library|[A-Za-z]+[^\P{L}e]ed)(?![A-Za-z])/iu.test(after),
  // A video recorder, where a thing is due: "ur nvr wrong" is "never".
  nvr: (_, before, after) => /(?<![A-Za-z])(?:needs?|an?|the|my|your|ur)\s+$/iu.test(before) && (/^\s*(?:$|[^A-Za-z\d\s])|^\s+(?:box|server|system|setup|software|cameras?|footage|record(?:er|ing)s?|storage|drives?|pc)(?![A-Za-z])/iu.test(after) || (/needs?\s+(?:(?:an?|the|my|your|ur)\s+)?$/iu.test(before) && /^\s+for(?![A-Za-z])/iu.test(after))),
  // "You'll" needs a verb.
  ull: (_, __, after) => /^\s+(?:this|that|the|an?|my|of)(?![A-Za-z])/iu.test(after),
  fs: (word, before) => word === 'Fs' && inSentence(before),
  rn: (word, before) => word === 'RN' && /(?<![A-Za-z])(?:an?|as|the)\s+$/iu.test(before),
  jk: (word, before, after) => /(?<![A-Za-z])(?:not|leave|and|with|by)\s+$/iu.test(before) || word === 'JK' && /^\s+\p{Lu}\p{Ll}/u.test(after),
  // "Thnks fr th Mmrs" is "for".
  fr: (word, before, after) => (/(?<![A-Za-z])tha?n?ks\s+$/iu.test(before) && /^\s+the?(?![A-Za-z])/iu.test(after)) || (word === 'Fr' && (inSentence(before) || /^\.\s*[A-Za-z]/u.test(after))) || (word === 'FR' && /[A-Za-z\d]\s*$/u.test(before) && /^\s*\p{Ll}/u.test(after)) || (/\($/.test(before) && /^\)/.test(after)),
  // The animal, unless someone is called one.
  goat: (word, before, after) => word !== 'GOAT' && !((GOAT_BEFORE.test(before) || !/[A-Za-z]/u.test(before) || /^[^A-Za-z\d]*(?:the|da)\s+$/iu.test(before)) && (SENTENCE_END.test(after) || /^ (?:of|at)(?![A-Za-z])/iu.test(after))),
  probs: (_, before, after) => A_PROBLEM.test(before) || (/(?<![A-Za-z])most\s+$/iu.test(before) && /^\s+(?:are|were|come|came|of|with|in|on|can|get|got|have|start)(?![A-Za-z])/iu.test(after)),
  // "From the fk" is a free kick, "what the fk" is not.
  fk: (_, before) => (/(?<![A-Za-z])the\s+$/iu.test(before) && !/(?<![A-Za-z])(?:wh?[au]t|who|how|why|where|when|which|shut|get|as)(?: (?:is|in|are|did|do|does))? the\s+$/iu.test(before)) || /(?<![A-Za-z])(?:a|an|nice|good|great|direct|his|free|messi|ronaldo)\s+$/iu.test(before),
  ded: (_, before) => !/(?<![A-Za-z])(?:im|am|is|are|was|be|so|got|look|looks|almost|he|she|bro|chat|game|stream|['’](?:m|s|re))\s+$/iu.test(before),
  w8: (_, before) => /\d\s*$/.test(before),
  // "Nice gz" is not a nice congratulations.
  gz: (_, before) => /(?<![A-Za-z])(?:nice|big|huge|massive|many)\s+$/iu.test(before),
  // "sus someone" is to suspect them, "sus out" to look into it.
  sus: (_, __, after) => /^\s+(?:someone|somebody|him|her|them|me|out(?! of)|you|u)(?![A-Za-z])/iu.test(after),
  bs: (word, before, after) => (word === 'Bs' && inSentence(before)) || /(?<![A-Za-z])(?:my|his|her|a)\s+$/iu.test(before) || /^\s+degree/iu.test(after),
  blud: (_, before) => /young\s+$/iu.test(before),
  tn: (word, before, after) => (word === 'TN' && /[A-Za-z]/u.test(before + after)) || /(?:nashville|memphis|knoxville|(?<![A-Za-z])from),?\s+$/iu.test(before),
  shi: (word, before, after) => (word === 'Shi' && /[A-Za-z]/u.test(before)) || /^(?:-[A-Za-z]| ?tzu)/iu.test(after),
  shii: (_, __, after) => /^-[A-Za-z]/u.test(after),
  // The college team, and a name: "Unc Knife".
  unc: (word, before, after) => (word === 'Unc' && /^\s+\p{Lu}\p{Ll}/u.test(after)) || (word === 'UNC' && /\p{Ll}/u.test(before + after)) || /^\s+(?:vs|v|basketball|football|duke|won|beat|plays|[-+]\d)(?![A-Za-z])/iu.test(after),
  // Battlecruisers.
  bcs: (word) => word === 'BCs',
};
/** Those that say a whole clause: after "the" or "my", or beside an "=", they are a thing or the letters themselves ("my WSG", "KYS = ..."). */
const CLAUSES: ReadonlySet<string> = new Set(['ngl', 'icl', 'tbh', 'tbf', 'imo', 'nvm', 'wdym', 'istg', 'ong', 'idc', 'idek', 'ikr', 'lmk', 'hbu', 'wyd', 'jk', 'dw', 'iirc', 'idgaf', 'idfk', 'stfu', 'gtfo', 'kys', 'brb', 'gtg', 'ttyl', 'omw', 'hmu', 'wsg', 'wsp', 'hru', 'ffs', 'fml', 'jfc', 'ily', 'ilysm', 'ihy']);
const NAMED_BEFORE = /(?:(?<![A-Za-z])(?:an?|the|my|your|ur|his|their|our|aka)\s+|=\s*)$/iu;
/** "L OMEGALUL L", "W H OMEGALUL": the emote stands for an O. */
const SPELLED_WITH_EMOTE_BEFORE = /(?<![A-Za-z])[A-Za-z]{1,3}\s+omegalul\s+$/iu;
const SPELLED_WITH_EMOTE_AFTER = new RegExp(latin(String.raw`^\s+(?:\p{L}\s+)?${CUT_BY_EMOTE}`), 'iu');
/** In a name, a command, a hashtag, a link or a file: "@ngl", "!np", "example.com/idk", "brb.png", "np++", "fr*nch". Not "nvm.he left" or "idc/idek". */
const HELD_BEFORE = /(?:[@#_=]|[A-Za-z]\*+|[A-Za-z]-|(?<![A-Za-z\d])[!/]|[A-Za-z]\.[A-Za-z]{2,}\/\S*)$/u;
const HELD_AFTER = new RegExp(latin(String.raw`^(?:[_=]|\*+\p{L}|\+\+|[-’]\p{L}|${SITE})`), 'iu');
const EMOTE_BEFORE = /(?:^|\s):$/u;
/** "idts he won" doubts it: "I don't think so he won" would say he did. */
const CLAUSE_AFTER = /^\s+(?:i|u|you|he|she|it|we|they|this|that|the|there|his|her|my|your|their|its|people|anyone)(?![A-Za-z])/iu;

/** Who the slang is about: "he is cooked" is chat, "the chicken is cooked" is dinner. */
const WHO = String.raw`(?:i|he|she|we|you|they|u|bro|bruh|chat|dude|streamer|this guy|my guy|this man)`;
/** The same without "they", which is as often the food or the plates. */
const ONE = WHO.replace('they|', '');
const IS = String.raw`(?:\s+(?:am|is|are|was|were|r|look|looks)|['’](?:m|s|re)|(?<=(?<!\p{L})i)m|(?<=he)s|(?<=they|you)re|(?<=(?<!\p{L})u)r)`;
const VERY = String.raw`(?:\s+(?:so|absolutely|totally|completely|actually|really|just|too|literally|straight|pure|kinda|pretty|fully|all|always))*`;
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
const SAID_PLAINLY = rules([
  [`(got|get|gets|getting) clapped${END}`, '$1 destroyed'],
  [`(^|${ONE}(?:${IS})?${VERY} )(got|get|gets|getting) cooked(?! and)${END}`, '$1$2 destroyed'],
  [`(?<!(?<!\\p{L})(?:that|what|which|things?|food|dinner|meals?|everything) )(${ONE}${IS}${VERY}) cooked(?! and)${END}`, '$1 doomed'],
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
  [`((?:song|beat|track|clip|outfit|fit|intro|game|stream)(?:['’]s| is| was)${VERY}) fire${STOP}`, '$1 amazing'],
  [`((?:this|that|it)(?:['’]?s| is| was) (?:so|straight|pure|absolutely)) fire${STOP}`, '$1 amazing'],
  ['(what|such) a banger (song|track|beat|tune|clip|video|game|remix)', '$1 a great $2'],
  [`(what|such) a banger${END}`, '$1 a great one'],
  [`((?:game|song|stream|show|movie|food|map|skin|update|content)(?:['’]s| is| was)${VERY}|(?:this|that|it)(?:['’]?s| is| was) ${INTENSE}|^(?:so|kinda|pretty|super)) mid${END}`, '$1 mediocre'],
  [`(${ONE}${IS})${VERY} washed(?: up)?${STOP}`, '$1 not as good as before'],
  [`(${ONE}${IS})(?: just| actually| really)? so washed(?: up)?(?! (?:and|now|today|tonight)(?!\\p{L}))${END}`, '$1 not as good as before'],
  [`${NOUN_NEXT}w take${END}`, 'good opinion'],
  [`(?<=^|(?<!\\p{L})(?:is|was|such|that|this|what|['’]s) )an l take${END}`, 'a bad opinion'],
  [`${NOUN_NEXT}l take${END}`, 'bad opinion'],
  [`${NOUN_NEXT}hot take${END}`, 'controversial opinion'],
  ['ate and left no crumbs', 'did it perfectly'],
  [`((?:he|bro)(?:['’]?s| is| thinks he(?:['’]?s| is))) him${END}`, '$1 the best'],
  [`(^|${WHO}${IS}${VERY} )built different${END}`, '$1on another level'],
  ['^(?:lowkey|low-key|lwk|lowk|highkey|high-key)(?= (?:this|that|the|i|my|he|she|we|they|you|it|im|its)(?!\\p{L}))', 'honestly'],
  [String.raw`(?<=^[^\p{L}\p{N}]*)(?:lowkey|low-key|lwk|lowk)(?= (?:need|want|wanna|love|hate|miss|think|feel|wish|hope|like)(?!\p{L}))`, 'I kind of'],
  [String.raw`(?<=^[^\p{L}\p{N}]*)lowk(?= \p{L})`, 'honestly'],
  [String.raw`(?<=^|(?<!\p{L})(?:i|im|i['’]m|he|she|we|they|you|u|bro|is|was|are|am|['’]s|and|but) )(?:lowkey|low-key|lwk|lowk)(?: kinda)?(?= (?!(?:tonight|today|rn|now|lately)(?!\p{L}))\p{L})`, 'kind of'],
  [String.raw`(?<=^|(?<!\p{L})(?:i|im|i['’]m|he|she|we|they|you|u|bro|is|was|are|am|['’]s|and|but) )(?:highkey|high-key)(?= \p{L})`, 'really'],
  [`(${WHO}${IS}${VERY}) tilted${END}`, '$1 angry'],
  // Of oneself it is as often the drug, and so it is beside its name.
  [`(?<!(?<!\\p{L})(?:sh?rooms?|mushrooms?|acid|lsd|drugs?|edibles?)(?!\\p{L}).*)(${WHO.replace('i|', '')}${IS}${VERY}) trippin(?:g|['’])?${END}`, '$1 talking nonsense'],
  [`stop glazing${END}`, 'stop flattering people'],
  [String.raw`(stop|keep|keeps|${WHO}${IS}${VERY}) glazing (him|her|them|me|this guy|bro)`, '$1 flattering $2'],
  // Sugar, on a cake.
  [`(?<!(?<!\\p{L})(?:sticky|donuts?|doughnuts?|cakes?|ham|pottery)(?!\\p{L}).*)(${WHO}${IS}${VERY}) glazing${END}`, '$1 flattering people'],
  // "Lock in Garen" picks a champion, "put the lock in" is a door.
  [`(?<!(?<!\\p{L})(?:which|champs?|pick|click|press|hit|button|panic|insta)(?!\\p{L}).*)(?<!(?<!\\p{L})(?:the|a|this|that|my|your|ur|new|child|air|wheel|put) )lock in${STOP}`, 'stay focused'],
  // "They're locked in" is as often a door.
  [`(${WHO}${IS}(?: (?:so|fully|really|actually|finally))+|(?<!\\p{L})(?:chat|everyone|everybody|unc|bro|team|squad|boys|guys) (?:is|was|are|were)) locked in(?=${STOP}|\\s+(?:rn|now|today|tonight)(?!\\p{L}))`, '$1 focused'],
  [`caught lacking${END}`, 'caught off guard'],
  ['a goated', 'an amazing'],
  ['so goated', 'so good'],
  [`(^|${WHO}${IS} )(?:the )?goated${END}`, '$1the best'],
  ['the goated', 'the best'],
  ['goated', 'amazing'],
  ['(got|get|gets|was|were|been) one[ -]?tapped', '$1 killed in one shot'],
  ['one[ -]?tapped (him|her|them|me|you|us)(?! (?:on|in|with))', 'killed $1 in one shot'],
  [`clutch or kick${STOP}`, 'win it or get kicked'],
  [`fumbled the bag${END}`, 'wasted the chance'],
  [`(?<=(?<!\\p{L})(?:the|an?|that|this|my|your|ur|his|her) (?:girl|guy|woman|baddie|one|wife|bag) (?:that |who )?)(${WHO}) fumbled${END}`, '$1 let slip away'],
  [`(${WHO}(?: really| just)?) fumbled${END}`, '$1 messed up'],
]);

/** Nearly every line holds none of these: one look instead of forty. */
const MAYBE_SLANG =
  /cook|cap|crack|grass|slap|throwing|clapped|fire|banger|mid|wash|take|crumbs|him|built|key|lwk|lowk|tilted|trippin|glazing|lock|lacking|crazy|goated|tapped|clutch|fumbled/i;

function sayPlainly(text: string): string {
  if (!MAYBE_SLANG.test(text)) return text;
  let out = text;
  for (const [re, plain] of SAID_PLAINLY) out = out.replace(re, plain);
  return out;
}

/** "idgaff", "tyyy": the last letter held down. Two letters need it three times: "rnn" and "smm" are words of their own. "Suss", "gaff" and "vcc" are words of their own, "jkkk" laughs in Portuguese, and "WWW" is not one W. */
function tableWord(word: string): string {
  if (SPELLED_OUT.has(word)) return word;
  const once = word.replace(/([A-Za-z])\1+$/u, '$1');
  return once.length > (word.length - once.length > 1 ? 1 : 2) && !/^(?:sus|gaf|vc|jk|tn)$/.test(once) ? once : word;
}

function saysWith(before: string, after: string): boolean {
  return (!VERDICT_BEFORE.test(before) || (/(?<![A-Za-z])(?:is|was|this|chat)\s+$/iu.test(before) && WITH_SOMEONE.test(after)) || /(?<![A-Za-z])(?:im|i['’]m|am|is|are|u|you|we|all) good\s+$/iu.test(before)) && WITH_BEFORE.test(before.replace(MENTION, '')) && WITH_AFTER.test(after) && (!KEY_USED.test(before) || WITH_MINE.test(after));
}

/** After these the word is part of what is said: "what does tbh mean", "be fr". */
const NOT_ASIDE = String.raw`(?<!(?<!\p{L})(?:be|for|is|are|was|and|or|but|so|because|cuz|if|when|that|this|the|an?|my|your|ur|his|her|their|our|aka|young|what|which|of|to|mean|means|say|says|said|saying|word|does|do|not|no|i|he|she|they|we|really|just|some|with|like|hi|hey|yo|still|aint|\p{L}+n['’]t)|(?<!\p{L})(?:is|are|r|was) (?:you|u|bro|chat|he|she|it|this|that)|^(?:you|u)|(?<!\p{L})(?:(?<!(?:got|get|gets|getting|was|were|been|being|be|is|are|am|im) )killed|let)(?=\s+(?:cuh+|gng|vro|blud|bruv)(?!\p{L})))`;
/** What ends a line stands apart from it: "bro cannot calculate smh" came back as "cannot count with disappointments", "you good gng" as "good brother". */
const ASIDE = new RegExp(latin(String.raw`(?<=[\p{L}\p{N}'’)%])${NOT_ASIDE}\s+(?=(?:ngl|icl|tbh|tbf|smf?h|fr|frfr|idc|idgaf|idek|idfk|imo|iirc|istg|ong|fs|atp|cuh+|gng|vro|blud|bruv)(?![\p{L}\p{N}_])${STOP})`), 'giu');
/** Said in passing: "fade tbh u can land it". */
const IN_PASSING = new RegExp(latin(String.raw`(?<=[\p{L}\p{N}'’)%])${NOT_ASIDE}\s+(ngl|tbh)(?=\s+(?!(?:and|but|or|so|bro|chat|fr|lol|lmao)(?!\p{L}))\p{L})`), 'giu');
/** And what opens it: "smh bring back". */
const OPENS = new RegExp(latin(String.raw`(?<=^(?:${MARK_SOURCE}|[^\p{L}\p{N}])*(?<![\p{L}\p{N}@#!/_])(?:ngl|icl|tbh|smf?h))\s+(?=(?!at(?!\p{L}))\p{L})`), 'iu');
/** "The greatest of all time" came back as a size, "the best of all time" does not. "The goat of football" is the best of football. */
const GOAT_OF = /^\s+(?:of|in|at)(?![A-Za-z])/iu;
/** "They pmo", "that would pmo": not "they pisses me off". */
const PLURAL_BEFORE = /(?<![A-Za-z])(?:i|you|u|we|they|yall|y['’]all|people|to|not|do|dont|dnt|don['’]t|will|would|can|could|might|gon|gonna|finna|bouta|[A-Za-z]{2,}(?<!thi|hi|i|s|u)s)\s+$/iu;
/** "My irl friend": "my in real life friend" broke the sentence. */
const REAL_LIFE_AFTER = /^\s+(?:friends?|bf|gf|boyfriend|girlfriend|streams?|streamers?|streaming|missions?|equipment|jobs?|money|content|fights?|girls?|setup)(?![A-Za-z])/iu;

/** "What does ngl mean", "whats tbh", "ngl means not gonna lie": the letters themselves are asked about. In "what does unc mean by that" someone is. */
const ASKED_ABOUT = new RegExp(latin(String.raw`(?<!\p{L})what(?: does|['’]?s| is) (\p{L}[\p{L}\d]+) (?:even |actually )?(?:mean(?:s|ing)?(?!\p{L}|\s+by(?!\p{L}))|stand(?:s|ing)? for(?!\p{L}))|(?:what(?:['’]?s| is)|define) (ngl|icl|tbh|tbf|smf?h|idc|idgaf|idek|idfk|imo|iirc|istg|ong|atp|brb|gtg|kys|wsg|fym|iykyk|pmo|hmu)[\s?!.]*$|^[^\p{L}\p{N}]*(\p{L}[\p{L}\d]+) (?:means|stands for|is short for)(?!\p{L})`), 'iu');

function isAskedAbout(text: string): boolean {
  const asked = ASKED_ABOUT.exec(text);
  return !!asked && SPELLED_OUT.has((asked[1] ?? asked[2] ?? asked[3])!.toLowerCase());
}

export function spellOutAbbreviations(text: string): string {
  // The rules count A to Z as the letters (`latin`): "Léa" would read as an L.
  if (/(?![A-Za-z])\p{L}/u.test(text) || isAskedAbout(text)) return text;
  const plain = sayInContext(sayPlainly(text)).replace(RUN_TOGETHER, ', brb').replace(/(?<![A-Za-z\d])(?:(fr)(?:\s+fr)+|(smh) (?:my )?head)(?![A-Za-z\d])/giu, '$1$2').replace(/(?<![A-Za-z\d])i['’]?m ngl(?=\s+[A-Za-z])/iu, 'ngl').replace(ASIDE, (space, offset: number, text: string) => (inSentence(text.slice(0, offset)) && !text.startsWith('Fr', offset + space.length) ? ', ' : space)).replace(IN_PASSING, ', $1,').replace(OPENS, ', ').replace(/[A-Za-z\d']+/gu, (word, offset: number, text: string) => {
    const key = tableWord(word.toLowerCase());
    const plain = SPELLED_OUT.get(key);
    if (!plain) return word;
    const before = text.slice(0, offset);
    const after = text.slice(offset + word.length);
    if (word === 'w' && saysWith(near(before), after.slice(0, NEAR))) return 'with';
    if ((QUOTED.test(before) && UNQUOTED.test(after)) || (EMOTE_BEFORE.test(before) && after.startsWith(':')) || HELD_BEFORE.test(before) || HELD_AFTER.test(after) || (word.length === 1 && /["“«] $/u.test(before) && /^ ["”»]/u.test(after)) || (word.length === 1 && (SPELLED_WITH_EMOTE_BEFORE.test(before) || SPELLED_WITH_EMOTE_AFTER.test(after))) || (CLAUSES.has(key) && (NAMED_BEFORE.test(before) || /^\s*=/.test(after))) || NOT_THERE[key]?.(word, before, after)) return word;
    // A lone letter against a dot or a slash is an initial or a shorthand:
    // "L.A.", "w/ the boys", "l;ove", ":L". Only a free-standing W or L is the verdict.
    if (word.length === 1 && (/[./&-]/.test((text[offset - 1] ?? '') + (text[offset + 1] ?? '')) || /[:;,~]$/.test(before) || /^[:;,~][A-Za-z\d]/.test(after))) return word;
    if (plain === SPELLED_OUT.get('idts') && CLAUSE_AFTER.test(after)) return "I don't think";
    if (key === 'sm' && /(?<![A-Za-z])or\s+$/iu.test(before) && SENTENCE_END.test(after)) return 'something';
    if (key === 'fr' && /[A-Za-z]\s+$/u.test(before) && /^\s+(?:dinner|lunch|breakfast|supper|dessert)(?![A-Za-z])/iu.test(after)) return 'for';
    if (key === 'goat' && GOAT_OF.test(after)) return 'best';
    if (key === 'goat' && /(?<![A-Za-z])my\s+$/iu.test(before)) return 'idol';
    if (key === 'pmo' && PLURAL_BEFORE.test(before)) return 'piss me off';
    if (key === 'tfw' && /^\s+when(?![A-Za-z])/iu.test(after)) return 'that feeling';
    if (key === 'ull' && /(?<![A-Za-z])(?:you|u)\s+$/iu.test(before)) return 'will';
    if (key === 'nbd' && /^\s+(?:will|can|cares?|knows?|gonn?a?)(?![A-Za-z])/iu.test(after)) return 'nobody';
    if (key === 'irl' && REAL_LIFE_AFTER.test(after)) return 'real-life';
    if (plain === 'gotta go' && GOODBYE_AFTER.test(after)) return 'gotta go,';
    return plain;
  }).replace(/(?<![A-Za-z\d])(a)n (?=loss(?![A-Za-z]))/giu, '$1 ');
  // The worker refuses a longer text: a wall of "no cap" goes as typed rather than not at all.
  return plain.length > MAX_TEXT_LENGTH ? text : plain;
}
