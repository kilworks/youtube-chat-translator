import { EXT_NAME } from '~/shared/constants';
import { MARK_SOURCE } from '~/shared/links';

/**
 * English chat words that are something else elsewhere, said plainly only where the words around them settle it.
 *
 * Two kinds. Shorthand with a second meaning: `alr` is "alright" or "already", `mb` "my bad" or a megabyte, `rq`
 * "real quick" or a rage quit. And the words of a live stream, which Google takes for the ordinary ones: "thanks for
 * the sub" came back as "merci pour le sous" and as a submarine, "ty for the 5 gifted" as five gifted children, "he got
 * timed out" as "il a expiré", "are drops on" as drops of water, "mod me" as "modif moi".
 *
 * Each wording on the right was compared on Google with the word as typed, in French, Spanish, German and Polish
 * (2026-12-28). Left as typed because Google says them right: `raid` in a game, `ban him from top lane`, `unban`,
 * `follow me`, `emote`, `overlay`, `alert`, `stream`, `mods` in a sentence. Reasons and sources: docs/chat-abbreviations.md.
 */

/** The sentence stops here, or goes on with a chat tail: "he is cooked fr", never "he got cooked food". */
export const END = String.raw`(?=\s*(?:$|(?![-'’]\p{L})[^\p{L}\p{N}\s]|(?:fr|frfr|bro|bruh|man|dude|chat|guys|lol|lmao|ngl|tbh|rn|now|today|tonight|again|already|and|but|because|cuz|if|when|after|though|tho)(?![\p{L}\p{N}])))`;
/** The line stops here, at most after a "bro", a name or a link: their marks hold letters. */
export const STOP = String.raw`(?=(?:\s*(?<![\p{L}\p{N}])(?:fr|frfr|bro|bruh|man|dude|chat|guys|lol|lmao|ngl|pls|please)(?![\p{L}\p{N}])|[^\p{L}\p{N}\uE000]*${MARK_SOURCE})*[^\p{L}\p{N}]*$)`;

/** "!clip it", "@sub", "#lfg", "/ban him". */
const HELD = '@#!/_';
/** "example.com", "ngl.example.com", "brb.png". */
export const SITE = String.raw`(?:\.[\p{L}\p{N}-]+)*\.(?:com|net|org|tv|gg|io|co|zip|rar|png|jpe?g|gif|webp|mp[34]|exe|txt)(?![\p{L}\p{N}])`;
/** What does "goated" mean, and the emote :goated: */
const QUOTED_OR_EMOTE = String.raw`[":”»](?<=(?:^|\s)[":“«][^\s":]{1,30}[":”»])`;

export type Rule = [RegExp, string];
/**
 * The same expression with A to Z for "any letter". These rules only see lines without another letter
 * (`hasNonEnglishLetter`), and each "any letter" is some 600 ranges: three hundred rules full of them held 40 MB.
 */
export const latin = (source: string): string =>
  source.replace(/\\p\{[LN]\}|\\.|\[(?:\\.|[^\]\\])*\]/gu, (part) =>
    part[0] === '[' ? part.replace('^\\P{L}e', 'a-df-z').replaceAll('\\p{L}', 'A-Za-z').replaceAll('\\p{N}', '\\d') : part === '\\p{L}' ? '[A-Za-z]' : part === '\\p{N}' ? '\\d' : part);
/** Whole words only, in any case ("sub-Saharan" is one word, and so is "God's"), never in a name, a command, a site or an emote. */
export function rules(list: [string, string][]): Rule[] {
  return list.map(([re, plain]) => [new RegExp(latin(String.raw`(?<![\p{L}\p{N}${HELD}]|\p{L}-)(?:${re})(?![\p{L}\p{N}_]|[-'’]\p{L}|${SITE}|${QUOTED_OR_EMOTE})`), 'giu'), plain]);
}
/** Nothing said before, or only the name or the link the line starts with: "@name bet". */
const START = String.raw`(?<=^(?:${MARK_SOURCE}|[^\p{L}\p{N}])*)`;
/** What someone says before the word that matters: "oh mb", "yeah alr". */
const OPENING = String.raw`(?<=^(?:${MARK_SOURCE}|[^\p{L}\p{N}])*(?:(?:oh+|ah+|yeah|yea|yh|nah|naw|no|ok|okay|lol|damn|nvm|sry|sorry|yo|hey|bro|well)[^\p{L}\p{N}]+)*)`;
/** "is that ure dog", never "the problem is that ure cooked". */
const ASKED = String.raw`(?<=${OPENING}(?:wait\s+)?(?:is|was) (?:that|this|it)\s+)`;
const after = (words: string): string => String.raw`(?<=(?<!\p{L})(?:${words})\s+)`;
const notAfter = (words: string): string => String.raw`(?<!(?<!\p{L})(?:${words})\s+)`;
const next = (words: string): string => String.raw`(?=\s+(?:${words})(?!\p{L}))`;
/** A game or a connection that times out or crashes: nobody was banned, nobody is upset. */
const NOT_A_THING = String.raw`(?<!(?<!\p{L})(?:it|game|stream|servers?|connection|internet|wifi|pc|computer|laptop|phone|discord|session|page|site|website|request|queue|lobby|login|app|browser|bot|kick|twitch)(?:['’]?s)?(?:\s+(?:just|is|was|got|gets?|getting|has|have|keeps?|kept|always|being|been|be|are|were|probably|also))*\s+)`;
/** What a verb follows, with or without the one who does it between: "should we now chat". */
const MAY = String.raw`(?:(?:can|could|will|would|shall|should|may|might|must)(?:n['’]?t|not)?|cant|can['’]t|wont|won['’]t|to|let|lets|let['’]s|gonna|wanna)`;
const SOMEONE = '(?:i|you|u|he|she|we|they|us|me|him|her|them|yall|everyone|people)';
const WORD_NEXT = String.raw`(?=\s+\p{L})`;
const MINE = 'my|your|ur|his|her|their';
const HIM = '(him|her|them|me|us|u|you|this guy|that guy|this dude|that dude|bro)';
/** No animal in the line. */
const NO_DOG = String.raw`(?=yap)(?<!(?<!\p{L})(?:dogs?|dog['’]s|pup(?:py|pies)?|fox(?:es)?|mutts?|chihuahuas?|terriers?)(?!\p{L}).*)(?!.*(?<!\p{L})(?:dogs?|pup(?:py|pies)?|fox(?:es)?|mutts?|chihuahuas?|terriers?)(?!\p{L}))`;
const BE = String.raw`(?:am|im|i['’]m|is|are|r|was|were|be|been|its|it['’]s|thats|that['’]s|hes|he['’]s|shes|she['’]s|ur|youre|you['’]re)`;

/** What "af" follows: "hard af", never "the af button". */
const FELT = 'funny|dumb|dum|hard|fast|good|cool|weird|fun|annoying|slow|boring|ugly|high|loud|hot|sick|lame|cringe|bad|fat|fake|old|stupid|easy|cute|weak|mad|drunk|scary|rich|clean|strong|broke|big|long|nasty|blind|dirty|crazy|expensive|cold|tired|sad|thick|scared|hungry|sexy|creepy|toxic|late|lazy|quick|messy|corny|wild|young|smart|short|dark|rude|cheap|gross|tall|low|cozy|random|lucky|nice|tight|chill|sweaty|deep|poor|close|heavy|happy|bored|early|overrated|smooth|horny|small|soft|lost|goofy|tasty|jealous|greedy|useless|thirsty|confused|childish|broken';

/** Takes in the "so" already said, and refuses what is denied or measured: "not funny af", "that funny af". */
const NOT_SO = String.raw`(?<!(?<!\p{L})(?:too|not|never|that|\p{L}+n['’]t|isnt|aint|wasnt|arent|dont|so|as|just|pretty|very|really|damn|fuckin|fucking)\s+)(?:(?:so|as|just|pretty|very|really|damn|fuckin|fucking) )*`;

const SHORTHAND = rules([
  [`${NOT_SO}wild (?:af|asf|as (?:fuck|fk|fck|fuk))${END}`, 'so damn crazy'],
  // "Hard as fuck" came back as "dur comme de la merde", and "hard af" without its force.
  [`${NOT_SO}(${FELT}) (?:af|asf|as (?:fuck|fk|fck|fuk))${END}`, 'so damn $1'],
  // "Fat ass fuck" is an insult, "long ass fuck" is "long as fuck".
  [`${NOT_SO}(long|loud|hot|cold|slow|fast|hard|high|late|good) ass fuck${END}`, 'so damn $1'],
  [`(how|what|why|where|who) in (?:the )?tf`, '$1 the fuck'],
  [`${notAfter('or|x|and|the')}y (?:r|are) (?:u|you)`, 'why are you'],
  [`${START}((?:yo|bro) )?y (?:u|you)(?=\\s+(?:so|always|not|angry|mad|sad|here|crying|hating|playing|doing|in|on)(?!\\p{L}))`, '$1why are you'],
  [`(?<=^(?:${MARK_SOURCE}|[^\\p{L}\\p{N}])*(?:(?:yeah|yea|yh|but|and|cuz|bc|bro|fr|nah|lol|omg|omfg|ok|oh)[^\\p{L}\\p{N}]+)*)ik(?=${STOP}|\\s+(?:he|she|it|its|this|that|thats|u|you|ur|youre|they|we|im|i|hes|shes|his|her|my|the|what|why|how|who|but|right|lol)(?!\\p{L}))`, 'I know'],
  [`${after('i|u|you|he|she|we|they|people|always|bro|chat|gotta|could|would')}js(?=\\s+(?!(?:code|coding|files?|scripts?|frameworks?|developers?|devs?|librar(?:y|ies)|and|or|is|are|vs|than|better|worse|with|for|from|in|on|to|react|node|python|ts|html|css)(?!\\p{L}))\\p{L})`, 'just'],
  [`${START}js(?=\\s+(?:do|go|get|say|make|like|one|use|got|saw|want|let|stop|explain|check|watch|play|give|ask|put|tell|wait|ban)(?!\\p{L}))`, 'just'],
  // "Suspicious" said of someone came back as "mistrustful" in French and in German; of a thing it is right.
  [`(${after('i|you|u|he|she|they|we|guy|dude|man|bro|kid|chat|streamer')}(?:am|is|are|r|was|were|be|looks?|seems?|sounds?|acting)|i['’]?m|you['’]?re|ur|he['’]?s|she['’]?s|they['’]?re)((?: (?:so|kinda|really|very|pretty|acting|looking|being|just))*) sus${END}`, '$1$2 shady'],
  [`(what|such|(?:he|she|you|u|bro) (?:is|are|r|was)(?: such)?|he['’]?s|she['’]?s|you['’]?re|ur) a goat${STOP}`, '$1 a legend'],
  // "My greatest of all time" is nobody. "He gets my goat" is another matter, and so is the one on a farm.
  [`(?:${START}|${after("yo|hey|hi|hello|thanks|thank you|ty|love you|love u|ur|youre|you['’]re|hes|he['’]s|he is|you are")})my goat${STOP}`, 'my idol'],
  // Already, before what is done; alright, everywhere else.
  [`${OPENING}alr(?!\\s+(?:done|did|seen|saw|ate|eaten|gone|know|knew|had|been|was|were|broke|left|took|gave|died|paid|bought|beat|said|told|spoke|forgot|knowing|lost|won|made|have(?! (?:an? )?(?:good|nice|great) (?:day|night|one|evening|time|stream|week|weekend|rest)(?!\\p{L}))|has|\\p{L}+ed)(?!\\p{L}))`, 'alright'],
  [`${after(`${BE}|an|feel|looks?|doing|but`)}alr${END}`, 'alright'],
  [`${after('an')}alr`, 'alright'],
  // Before a goodbye or thanks, whatever stands in front.
  [`${notAfter('i|you|u|he|she|it|we|they|ive|have|has|had|people|who')}alr${next('thank|thanks|thx|ty|tysm|ttyl|bye|gn|goodnight|good night|cya|see (?:you|u|ya)')}`, 'alright'],
  [`${notAfter('an')}alr`, 'already'],
  [`${OPENING}mb(?!/)${END}`, 'my mistake'],
  [String.raw`${OPENING}mb(?=\s+(?:i|for|on)(?!\p{L}))`, 'my mistake,'],
  [`${after(String.raw`(?:was|does|wrong|thats|that['’]s|its|it['’]s)`)}mb${STOP}`, 'my mistake'],
  [`${notAfter('he|she|they|bro|u|you|dont|don[\'’]t|did|didnt|just|gonna|will|to|the|a|an|another|always|almost|instant|that|this|my|your|ur|his|her|own|good|nice|classic|next|for|from|of|can|cant|can[\'’]t|could|would|should|wont|won[\'’]t|even|spam|someone')}(?<!(?<!\\p{L})(?:made|makes?|making) (?:him|her|them|me|us|you|u|bro|someone|people)\\s+)rq(?=${END}|\\s+(?:pls|please|i|so|then|for|to|before)(?!\\p{L}))`, 'real quick'],
  [`${START}nt(?!/| (?:authority|account|server|kernel))`, 'nice try'],
  [String.raw`(?<=[\p{L}\p{N}]\s+)${notAfter('my|the|a|old|new|do|did|does|is|are|was|were|ca|wo|could|would|should|have|has|had')}nt${STOP}`, 'nice try'],
  [`${START}l8r${STOP}`, 'see you later'],
  [`${START}gm${STOP}`, 'good morning'],
  [`${START}gm${next(String.raw`chat|everyone|everybody|all|guys|bro|man|lads|boys|yall|y['’]all|gamers|friends|frens|team|mate|sir|streamer`)}`, 'good morning,'],
  // "Sup pls" asks for a support.
  [`${START}((?:yo|ay|hey|oh) )?sup(?!\\s+(?:pls|please)(?!\\p{L}))${STOP}`, "$1what's up"],
  [String.raw`${START}((?:yo|ay|hey) )?sup(?=\s+(?!sup|pls|please|up|gap|diff|game|main|player|item|champ|role)\p{L}+(?:[^\p{L}]*$|\s+(?:how|hows|did|do|are|what|u|you)(?!\p{L})))`, "$1what's up"],
  [`${notAfter('in|on|through|via|from|using|use|your|ur|the|my|an?|retail|won|find|found')}lfg${STOP}`, "let's fucking go"],
  [`${notAfter('can|be|the|good|big|to|at|on|from|bishop|knight|queen|king|rook|pawn')}b4(?=\\s+(?!(?:atm|rn|is|was|check|takes?|and|or|then|wins?|loses?|square|pawn|opening)(?!\\p{L}))\\p{L})`, 'before'],
  [`${after('ever|that|this|it|us|me|him|here|seen|you|day|week|night|stream|game|never')}b4${END}`, 'before'],
  [`${notAfter('the|my|your|his|her|is|are|probably')}no1${next('is|are|was|else|can|cant|could|cares?|knows?|asked|wants?|does|did|has|had|likes?|plays?|gives?|gave|will|would|even|gonna|believes?|watches|killed|said|says|saying|needs?|gets?')}`, 'no one'],
  [`${after('cares|care|theres|there is|there|with|for')}no1${END}`, 'no one'],
  [`${after('or')}sum${END}`, 'something'],
  [`${after('or')}sum${STOP}`, 'some'],
  [`${notAfter('the|a|to')}sum${next(`like|about|else|wrong|to do|going|(?:new|crazy)${END}`)}`, 'something'],
  [`${after('do|doing|did|say|said|saying|eat|need|want|got|get|see|hear|know|him|me|us|u|you')}sum${END}`, 'something'],
  [`${after('got|get|want|need|eat|buy|me|us|him|for|throw|least|have|had|make|makes|made|smoke|take|dew|play|done')}sum(?=\\s+(?!(?:up|of)(?!\\p{L}))\\p{L})`, 'some'],
  // "This sum is wrong" is a sum.
  [`${after('this')}sum(?=\\s+(?!(?:up|of|is|was|for|in|on|to|that|from)(?!\\p{L}))\\p{L})`, 'some'],
  [`(?<=^(?:${MARK_SOURCE}|[^\\p{L}\\p{N}])*|(?<!\\p{L})(?:but|and|cuz|because|so|bro|nah|naw|no|lol|fr|yeah|btw|me|if|that|what|gang|chat)[^\\p{L}\\p{N}]+)ion${next('(?:even |really |ever |be )?(?:know|care|wanna|want|like|think|feel|see|get|need|have|got|give|trust|believe|understand|mind|play|watch|fw|do|gaf|remember|blame|mess|hate|love|eat|drink|mean|gotta|speak)')}`, "I don't"],
  [`${notAfter(String.raw`the|my|his|her|your|ur|our|their|a|whole|entire|and|with|big|for|see|hi|hello|hey|morning|u|love`)}fam${STOP}`, 'bro'],
  [String.raw`${after('do|say|get|got|or|doing|see|eat|saying|need|want')}stg`, 'something'],
  ['i stg', 'I swear'],
  [`${OPENING}stg(?=${STOP}|\\s+(?:i|u|you|he|she|it|we|they|this|that|my|if|bro|chat|every|these|ts|im|its|hes|shes)(?!\\p{L}))`, 'I swear'],
  [`(?<=\\p{L}{2,}\\s+)${notAfter('on|the|in|to|a|at|from|of|with|my|and|for')}stg${STOP}`, 'I swear'],
  [`make ure${next('your|ur|you|u|youre|you[\'’]re|that|it|its|the|they|he|she|we|i|to|this|everyone')}`, 'make sure'],
  // Written for "you're" four times in five, and for "your" after a preposition.
  [`(?<!-)ure(?=\\s+(?:(?!king|thing|ring|wing|string|morning|evening)\\p{L}+ing|an?|the|so|not|just|too|very|really|right|wrong|good|bad|mad|crazy|funny|cute|slow|fast|late|\\d+k?|such|way|never|always|jsut|on|in|at|gonna|welcome|all|still|already|like|like(?:ly)?|doing|done|kidding)(?!\\p{L}))`, "you're"],
  [`${after('with|of|for|in|on|to|from|thru|through|about|at|by|is|are|was|make|love|like|tell|give|fix|change|nice|get|got|do|whats|what[\'’]s|wheres|hows|show|use|check|watch|see|that[\'’]?s|its|it[\'’]s')}ure${WORD_NEXT}|${ASKED}ure${WORD_NEXT}|ure(?= (?:mom|mum|mother|dad|father|sister|brother|wife|gf|bf|friends?|hair|face|voice|name|stream|chat|team|game|mic|cam|title)(?!\\p{L})| \\p{L}+ (?:is|are|was|were|looks|has)(?!\\p{L}))`, 'your'],
  [`(?<!-)ure${WORD_NEXT}`, "you're"],
  [`${START}((?:yo|bro|nah|and|but|chat|wait) )?tf${next('is|are|was|were|am|do|does|did|u|you|y|r|happened|he|she|they|we|this|that')}`, '$1what the fuck'],
  [`${notAfter('who|what|whats|where|why|how|when|the|a|y|were|this')}tf(?! (?:is|are|was|were) not(?!\\p{L}))${next('is|are|was|were|do|does|did')}`, 'what the fuck'],
  [`${notAfter('who|what|whats|where|why|how|when|the')}wtf${next('is|are|was|were|am|do|does|did|happened|r|u|you')}`, 'what the fuck'],
  // "miles to kms": only after what someone is about to do, never beside a distance.
  [`(?<!(?<!\\p{L})(?:miles?|mph|convert\\p{L}*|\\d+)(?!\\p{L}).*)${after("(?:want|need|have|going|about|got|ready|trying|tempted) to|gonna|will|would|wouldve|ill|i['’]ll|id|i['’]d|imma|ima|might|gotta|should|wanna|boutta|finna|rather")}kms${END}`, 'kill myself'],
  [`${notAfter('no|o|teu|seu|meu')}cu${next('later|l8r|soon|tomorrow|tmr|tmrw|tonight|all|guys|then|there|next|in|everyone|around')}`, 'see you'],
  [String.raw`${after('my|ur|your|his|her|their|our|an?|the|new|main|alt|other|another|troll|smurf|fake|bank|steam|twitch|kick|which|whose|old|second|2nd|burner|savings|on')}acc(?!\s+(?:is|was)(?: (?:so|too|really|very|pretty|just))*\s+(?:insane|crazy|good|bad|trash|low|high|terrible|garbage|great|better|worse|nuts|mid|ass|on point|\d+)(?!\p{L}))`, 'account'],
  [`${after(`${BE}|i|he|she|they|we|u|you|it|can|did|do|not|lowkey|who|and`)}acc(?=\\s+(?!is|was|got|has)\\p{L})`, 'actually'],
  [`(?:im|i['’]m|i) ((?:really |just |so |honestly )?)cba with`, "I $1can't deal with"],
  [`(?:im|i['’]m|i) ((?:really |just |so |honestly )?)cba(?: to(?= \\p{L}))`, "I'm $1too lazy to"],
  [`(?:im|i['’]m|i) ((?:really |just |so |honestly )?)cba(?= \\p{L}+ing(?!\\p{L}))`, "I'm $1too lazy for"],
  [`(?:im|i['’]m|i) ((?:really |just |so |honestly )?)cba${END}`, "I'm $1too lazy"],
  [`${START}cba(?: anymore)?${END}`, 'too lazy'],
  [`${START}cba(?= fuck(?!\\p{L}))`, 'too lazy,'],
  [`${START}cba(?: to)?(?= \\p{L})`, 'too lazy to'],
  // "I fw this" likes it, "I'm not fw it" is not into it, "can't fw you" is no match for you.
  [`((?:${BE}|wasnt|wasn['’]t|isnt|isn['’]t|aint|ain['’]t)(?: not| really)*) fw${WORD_NEXT}`, '$1 into'],
  [`${after('i|u|you|they|we|he|she|it|dont|don[\'’]t|doesnt|doesn[\'’]t|didnt|didn[\'’]t|not|do|does|did|still|really|who|would|to|lowkey|lowk|heavily|you[\'’]d|guys|gonna')}fw(?: with)?${WORD_NEXT}`, 'like'],
  [`${START}ts ass${STOP}`, 'this is terrible'],
  [`${START}((?:and|but|cuz|bro|nah|yo|chat|why|when|if) )?ts (so|too)`, '$1this is $2'],
  [`${START}((?:and|but|cuz|bro|nah|yo|chat|why|when|if|is|does) )?ts(?!\\s+(?:files?|code|projects?|compiler|config|errors?|types?|typed|servers?|versions?|scripts?|packages?|modules?|syntax|classes|interfaces?|react|node|dev|developers?|is an?)(?!\\p{L}))${WORD_NEXT}`, '$1this'],
  [`${after('hate|love|do|doing|did|play|playing|watch|watching|want|need|about|for|of|on|like|at|with|stop|see|seen|believe|got|get|eat|say|said|made|is')}ts${END}`, 'this'],
  [String.raw`${after(`${BE}|really|actually|just|so|always|keeps?|stop|start|starts|started|starting|for|about`)}pmo`, 'pissing me off'],
  [`tuff(?=\\s+(?:guys?|luck|crowd|love|calls?|loss|days?|times?|matchups?|opponents?|to|on)(?!\\p{L}))`, 'tough'],
  [`(?<!\\p{L})a tuff(?= \\p{L})`, 'an awesome'],
  [`${notAfter('volcanic|the|of')}tuff(?!\\s+(?:is|was|rocks?|stones?|formations?|quarry)(?!\\p{L}))`, 'awesome'],
  [`((?:im|i['’]m|i am|he is|hes|he['’]s|she is|shes|she['’]s|they are|they['’]re|you are|youre|you['’]re|u are|ur|bro is|bros)(?: so| lowkey| lowk| really| actually)*) chopped${END}`, '$1 ugly'],
  [`${START}type shi+t?${STOP}`, 'exactly'],
  // "Monty python type shit" goes as typed: that one is a kind.
  [`(?<=[\\p{L}\\p{N}'’]\\s+)${notAfter('that|this|some|what|same|on|those|these|can|cant|can[\'’]t|to|dont|don[\'’]t')}type shi+${STOP}`, 'or something like that'],
  // Said for the sound: "goofy ahh" is goofy.
  // "Dumb" that ends a line is "mute" elsewhere.
  [`(${MINE}|(?<=\\p{L}\\s+)yo) ((?:(?:dumb|little|lil|old|big|fat|ugly|bald|goofy|broke|stupid) )?)ahh(?:${END}|(?=\\s+(?:out|off|up|down|back)(?!\\p{L})))`, '$1 $2ass'],
  [`dumb ahh${END}`, 'stupid'],
  [`(?<!(?<!\\p{L})(?:my|your|ur|his|her|their|our|yo|a big)(?: \\p{L}+)?\\s)(?!smart|bad|hard)(${FELT}|goofy|bitch|bum|trash|bald|crusty|musty|fried|grown|raggedy) ass(?=\\s+(?!\\p{L}+ ass(?!\\p{L}))(?!(?:is|was|are|were|and|or|but|on|in|at|to|off|out|up|down|for|from|with|when|like|if|because|cuz|that|looks?|got|has|had|hurts?|kicked|than|then|hole|cheeks|not|just|so|too|back|again|bro|fr|lol|lmao|rn|tho|today|now|before|after|farted|dropped|climbed)(?!\\p{L}))\\p{L}{3,})`, '$1'],
  ['(goofy|long|lil|little|big|ugly|freaky|lame|old|broke|corny|weird|sorry|dumb|stupid|boring|trash|bum|crusty|bald|fat|confusing|greedy|musty|random|loud|slow|fake|dry|basic|nerdy|childish) ahh', '$1'],
  [`${START}wb${STOP}`, 'welcome back'],
  [String.raw`${START}wb(?=\s+\p{L}+[^\p{L}]*$)`, 'welcome back'],
  [`${notAfter('why|how|who|where|when|why the|how the|who the|does|did|is|like|as')}(?:(?:what )?the |what )?(?:tf (?:do )?(?:(?:u|you) )?|fuck (?:do )?(?:u|you) |(?<=what the )fuck )mean(?! by|t)`, 'what the fuck do you mean'],
  [`${notAfter('why|how|who|where|when|why the|how the|who the|does|did|is|like|as')}(?:(?:what )?the |what )?hell (?:(?:do )?(?:u|you) |(?<=what the hell ))mean(?! by|t)`, 'what the hell do you mean'],
  [`((?:\\p{L}+[^\\p{L}\\p{N},]*?))\\s+wtf${STOP}`, '$1, what the fuck'],
  ['ngas', 'dudes'],
  // Tagalog says "nga" in every other sentence: "oo nga pala".
  [`${after('this|that|dis|ts|these|my|the|lame|what|bro|yo')}nga`, 'dude'],
  ['niggas', 'dudes'],
  ['nigga', 'dude'],
  [`${notAfter("to|dont|don['’]t|just|not|gonna|will|you|u|he|they|she|we|i|the|a")}dis(?=\\s+(?!tracks?|that|respect|em|him|her|them|me|you)\\p{L})`, 'this'],
  [`${after("i|im|i['’]m|you|u|ur|he|hes|she|it|its|we|they|bro|chat|aint|ain['’]t|is|are|am|was|not|who|what|that|this|never|always|just|really")}gon${WORD_NEXT}`, 'going to'],
  [`${notAfter('the|a|this|that|last|next|first|title|boxing|sparring|each|every')}bout to(?= \\p{L})`, 'about to'],
  [`${START}((?:hey|hi|yo|thanks|ty|sup|hello) )goat${STOP}`, '$1legend'],
  // "Yo mama" is hers. "Yo" came back as the Spanish "I", or went as typed.
  [`${START}yo(?=\\s+(?!(?:yo|ur|mamas?|momma|mom|moms|dad|ass|dick|girl|face|shit|head|house|hair|bitch|life|own|phone|voice|sister|wife|mind|bro['’]?s|soy|no|que|te|me|la|el|si)(?!\\p{L}))\\p{L})`, 'hey,'],
  // The ones who watch, called at the end of the line: "what the hell chat" came back as "what the hell to chat".
  // Not in "let me chat", where it is what they ask to do.
  [`(?<!(?<!\\p{L})(?:let|lets|letting)\\s+)(?<!(?<!\\p{L})(?:make|makes|made|making)\\s+(?=(?:me|him) chat))(?<!(?<!\\p{L})(?:${MAY}(?:\\s+${SOMEONE})?|(?:do|does|did|didnt|didn['’]t) ${SOMEONE})\\s+(?=now chat)(?<!(?:what|how|when|where|why|who) (?:do|does|did) \\p{L}+ (?:do )?))(?<!(?<!(?<!\\p{L})${BE}\\s+)(?<!\\p{L})(?:i|we|they)\\s+(?=now chat))(?<!(?<!\\p{L})(?:a|an|the|this|that|my|your|ur|our|his|her|late|such|every|of|in)\\s+(?:\\p{L}+\\s+)?)(hi+|hey+|hello|morning|afternoon|evening|night|gn|gm|bye|later|sorry|thanks|thank you|ty|tysm|love you|love u|ily|see you|cya|what the (?:hell|fuck)|wth|wtf|lol|lmao|ok|okay|yes|yeah|yup|nah|nope|please|pls|relax|chill|calm down|wait|damn|bruh|welcome|welcome back|wassup|what['’]?s up|sup|how are you|stay focused|lock in|let['’]?s go|now|him|me|it|happened|happening|tonight|today|tomorrow|gg|congrats|real|serious|crazy|cooked|doomed|again),? chat(?=[^\\p{L}\\p{N}\\uE000-]*$)`, '$1, everyone'],
  [`(?<=^[^\\p{L}]*(?:hi+|hey+|hello|yo|ayy+)(?:\\s+\\p{L}+)?[^\\p{L}]+)wb${STOP}`, 'welcome back'],
]);

const MAYBE_SHORTHAND =
  /(?<![A-Za-z\d])(?:goat|yo|chat|mean|ngas?|niggas?|dis|gon|bout|ass|as?f|asf|as fu?c?k|tf|y|ik|js|sus|alr|mb|rq|nt|gm|sup|lfg|l8r|b4|ure|no1|sum|ion|fam|stg|w?tf|kms|cu|acc|cba|fw|ts|pmo|tuff|chopped|shi+t?|ahh|wb)(?![A-Za-z\d])/iu;

/** Subtitles, a sandwich, a submarine, a teacher: nobody paid for that one. */
const OTHER_SUB =
  /(?<![A-Za-z])(?:dub|dubs|dubbed|subtitles?|subway|sandwich|footlong|mayo|cheese|bread|bun|rosa|submarine|anime|crunchyroll|(?:eng|english|spanish|french|arabic|jp|japanese|korean|kr|chinese|cn|russian|german|hard|soft|closed|read(?:ing)?(?: the)?|super|impact|bench|foot(?:er)?) subs?|(?<!(?<![A-Za-z])(?:thank|thx|ty|gift|prime|twitch|kick|tier).*)subs? (?:today |yesterday )?(?:at|in) (?:school|class)|(?:sub|substitute) teachers?)(?![A-Za-z])/iu;
/** A sub is paid for on Kick, Twitch and SOOP. On YouTube it is someone who follows the channel. */
const COUNTED_SUBS = EXT_NAME.includes('YouTube') ? 'subscribers' : 'subscriptions';
/** KICKS and Bits are the money of Kick and of Twitch. Elsewhere kicks are kicks. */
const HAS_CURRENCY = /^(?:Kick|Twitch) /.test(EXT_NAME);
/** "sub in", "subbed off", "sub him out" is a player; "sub 50" is under fifty. */
const NOT_PLAYER = String.raw`(?!\s+(?:in|out|off|on|for (?:him|her|them)|him|her|them|\d))`;

const SUBSCRIPTION = rules([
  [`(?:w+|awesome) subs${END}`, 'awesome subscriptions'],
  [`w+ gifted(?: subs?)?${END}`, 'awesome gift subscriptions'],
  [`w+ (\\d+) gifted(?: subs?)?${END}`, 'awesome, $1 gifted subscriptions'],
  [`(\\d+|for the|(?:\\d+|some|few|drop|want|need|get|gimme) more|those|these|another|all the) gifted${END}`, '$1 gifted subscriptions'],
  [String.raw`((?:got|have|has|had|hit|hits|reach|reached|at|over|almost|gained|lost) (?:\d+(?:[.,]\d+)?k|\d{4,})) subs(?!\s+(?:in|out|off|on|from|gifted)(?!\p{L}))`, '$1 subscribers'],
  ['sub ?goal', 'subscription goal'],
  ['sub ?goals', 'subscription goals'],
  [`${notAfter('gifted|gift|prime|free|t[123]|kick|twitch')}subs? counts?(?! as| for| toward)`, 'subscriber count'],
  [`${notAfter(MINE)}subs?[ -]only(?: mode| chat|${END})`, 'subscribers-only mode'],
  [`${notAfter(MINE)}subs?[ -]only`, 'subscribers-only'],
  ['sub badge(s?)', 'subscriber badge$1'],
  ['sub emote(s?)', 'subscriber emote$1'],
  ['sub train', 'subscription train'],
  ['sub bomb', 'shower of gift subscriptions'],
  [`${after("i|we|you|u|(?:want|need|have|how|going|able|like|used|forgot) to|can|cant|can['’]t|will|would|please|pls")}prime sub`, 'subscribe with Prime'],
  ['(?:twitch )?prime sub', 'Prime subscription'],
  // The one who pays, not what is paid.
  [String.raw`((?:im|i['’]m|i am|(?:he|she|you|u|we|they) (?:is|are|r|was|were)|hes|he['’]s|shes|she['’]s|ur(?= (?:not|an?|new) )|youre|you['’]re|theyre|they['’]re) (?:not )?(?:an? )?(?:new |tier (?:\d|one|two|three) |t[123] |(?:\d+ )?month |monthly |yearly |kick |twitch )+)sub${NOT_PLAYER}`, '$1subscriber'],
  [`(used?|using|have|got) (${MINE}) (?:free |twitch )?prime(?: sub)?${END}`, '$1 $2 Prime subscription'],
  // The one who writes: "new sub love the videos".
  ['new sub(?= (?:love|loving|loved|enjoying)(?!\\p{L}))', 'new subscriber'],
  [`((?:${BE}|aint|ain['’]t|${START}) ?not) sub(?=${END}|\\s+(?:to|yet)(?!\\p{L}))`, '$1 subscribed'],
  [String.raw`(gifted|gift|free|tier (?:\d|one|two|three)|t[123]|month|new|kick|twitch|monthly|yearly) sub${NOT_PLAYER}`, '$1 subscription'],
  [String.raw`(gifted|gift|free|tier (?:\d|one|two|three)|t[123]|new|prime|kick|twitch) subs`, '$1 subscriptions'],
  [String.raw`((?:for|get|gets|got|getting|want|wants|gift|gifts|gifted|gifting|buy|bought|win|won|give|gives|gave|cancel(?:l?ing|l?ed)?|lose|lost|renew|extend|enjoy|keep|have|donate|send|hook me up with)(?: me| him| her| us| them| u| you| someone| chat)?(?: the| a| that| my| your| ur| his| her| this| another| one)) sub${NOT_PLAYER}`, '$1 subscription'],
  [String.raw`((?:get|gets|got|getting|want|need|win|won|farm|farms|farming) \d+k?) subs(?!\s+(?:in|out|off|on|from|gifted)(?!\p{L}))`, `$1 ${COUNTED_SUBS}`],
  [String.raw`((?:for|get|gets|got|getting|want|gift|gifts|gifted|gifting|buy|bought|win|won|give|gives|gave|donate|drop|dropped|farm|farms|farming|beg for|need)(?: me| him| her| us| them| u| you| chat)?(?: the| those| these| some| all the| all those| more| so many| \d+k?)?) subs(?!\s+(?:in|out|off|on|from))`, '$1 subscriptions'],
  [String.raw`(${MINE}) sub${next(String.raw`expires?|expired|expiring|ends?|ended|ran out|runs? out|is (?:over|up|about|gone|expiring)|renews?|renewed|streak|anniversary`)}`, '$1 subscription'],
  [String.raw`(${MINE}) subs${END}`, '$1 subscribers'],
  [String.raw`(\d+) subs (?=gifted(?!\p{L}))`, '$1 subscriptions '],
  [String.raw`(\d+(?:[.,]\d+)?k|\d{4,}|\d+[.,]\d{3}) subs`, '$1 subscribers'],
  [String.raw`(\d{1,3}) subs(?!\s+(?:in|out|off|on|from|at))`, `$1 ${COUNTED_SUBS}`],
  [String.raw`((?:to|gonna|wanna|will|ill|i['’]ll|gotta|just|please|pls|cant|can['’]t|not|never|dont|don['’]t|i|you should|u should)) sub(?=${END}|\s+(?:to|with)(?!\p{L}))`, '$1 subscribe'],
  [String.raw`((?:im|i['’]m|are u|are you|r u|ur|youre|you['’]re|not|aint|ain['’]t|already|been|still|just|jus|have|havent|haven['’]t|finally|i|was|even|everyone|hes|he['’]s|shes|is he)) subbed(?=${END}|\s+(?:to|with|since|too|yet|anymore|for \d|so|here)(?!\p{L}))`, '$1 subscribed'],
  [String.raw`((?:im|i['’]m|am|are|is|not|just|for|from|start|started|stop|worth|and)) subbing(?=${END}|\s+(?:to|with|rn|now|too|for)(?!\p{L}))`, '$1 subscribing'],
  [String.raw`((?:to|and|gonna|wanna|will|ill|i['’]ll|just|i|please|pls|gotta|cant|can['’]t)) resub${END}`, '$1 resubscribe'],
  ['resubbed', 'resubscribed'],
  ['resubbing', 'resubscribing'],
]);

const LIVE = rules([
  [String.raw`(?:drop|leave|give) a follow to(?=\s+(?!get|stay|keep|support|help|see|be|know|receive|join|show|make|catch|not)\p{L})`, 'follow'],
  [`(?:drop|leave|give|hit) ${HIM.replace('|bro', '')} a follow(?!\\s+(?:up|through))`, 'follow $1'],
  [String.raw`(?:drop|leave|give|hit)(?: the (?:channel|stream|streamer))? a follow(?!\s+(?:up|through))`, 'follow the channel'],
  [String.raw`((?:thanks|thank you|thank u|ty|tysm|thx|tyvm)(?: so much| all)?) for the follow`, '$1 for following'],
  [String.raw`((?:thanks|thank you|thank u|ty|tysm|thx|tyvm)(?: so much| all)?) for the host`, '$1 for hosting my stream'],
  // Capitals keep them the names they are: "a raid" is a police raid in Spanish, kicks are kicks, bits are pieces.
  [String.raw`((?:thanks|thank you|thank u|ty|tysm|thx|tyvm|w)(?: so much| sm| all)? for the) raid`, '$1 RAID'],
  ...(HAS_CURRENCY ? ([
    [String.raw`((?:for the|gifted|sent|send|gave|donated|donate|cheered)(?: \d+)?) kicks`, '$1 KICKS'],
    [String.raw`(for the|gave) bits`, '$1 Bits'],
  ] as [string, string][]) : []),
  [`(someone|somebody|anyone|mods?|chat|can u|can you|did u|did you|please|pls|to|gotta|and) clip (it|that|this)${END}`, '$1 make a clip of $2'],
  [`${START}clip (it|that|this)${END}`, 'make a clip of $1'],
  [`(i|we|someone|somebody|who|u|you|he|she|they|chat|anyone|already|just|one)( just| already)? clipped (it|that|this)${END}`, '$1$2 made a clip of $3'],
  [`${START}clipped${STOP}`, 'saved as a clip'],
  [`${notAfter('nice|best|which|a|an|the|good|your|that|this|his|her|new|great|my|only|every|other|real|top|worst|bad|one|game')}mod ${HIM.replace('|bro', '')}(?=${END}|\\s+(?:pls|please|already))`, 'make $1 a moderator'],
  [`modded ${HIM}${END}`, 'made $1 a moderator'],
  [`awesome mods${STOP}`, 'awesome moderators'],
  [`${START}mods(?:[^\\p{L}\\p{N}]+mods)*${STOP}`, 'moderators'],
  [`${START}((?:(?:mods?|please|pls|just|omg|lol) )*)ban ${HIM}${STOP}`, '$1ban $2 from the chat'],
  [`${START}banned${STOP}`, 'banned from the chat'],
  [`timed ${HIM} out`, 'temporarily banned $1'],
  [`(mods? |please |pls |can u |can you |just |to |gonna |will |dont |don['’]t )time ${HIM} out`, '$1temporarily ban $2'],
  [`${after("(?:gets?|getting|got|be|been|being|is|was|were|are|am|im|i['’]m|hes|he['’]s|shes|she['’]s)(?: just)?")}${NOT_A_THING}timed out(?!\\s+(?:perfectly|well|nicely|by the (?:server|game|connection)|because of the (?:server|connection)))`, 'temporarily banned'],
  [`${notAfter('min|mins|minute|with|a|the|got|get')}(mods? |please |pls |just |can u |can you |to |gonna |dont )?timeout ${HIM.replace('|bro', '')}`, '$1temporarily ban $2'],
  // A lurker in a shooter hides, in StarCraft it is a unit; in a chat it watches without a word.
  [`((?:im|i['’]m|i am|i['’]?ve been|i was|ill be|i['’]ll be|just|still|always|mostly|usually|back to|have fun|happy|enjoy)) lurking(?=${STOP}|\\s+(?:while|at work|for|today|tonight|rn|now|and|here)(?!\\p{L}))`, '$1 watching without chatting'],
  [`${START}lurking(?=${STOP}|\\s+(?:while|at work|for|today|tonight|rn|now)(?!\\p{L}))`, 'watching without chatting'],
  [String.raw`((?:i|ill|i['’]ll|imma|ima|gonna|gotta|to|just|only|will|can|should|and)) lurk(?!\s+(?:mid|a|b|at|behind|around|in|near|on)(?!\p{L}))`, '$1 watch without chatting'],
  [`(for|enjoy) (?:the|your|ur) lurk${END}`, '$1 watching without chatting'],
  [`have a (?:good|nice|great) lurk${END}`, 'enjoy watching without chatting'],
  [`((?:${BE}|just|usually|mostly|always|only) an?) lurker${END}`, '$1 silent viewer'],
  [`((?:hi+|hey|hello|ty|thx|thanks|thank you|shoutout|love|fellow|welcome)(?: to| for| the| all| my| you| u)*) lurkers`, '$1 silent viewers'],
  [`(are|is|r)(?: the| there)? drops (?:on|enabled|active)${END}`, '$1 the drops enabled'],
  [String.raw`((?:claim|claimed|twitch|kick|stream|gta|rust)(?: the| my| your| ur)?(?: twitch| kick| stream| gta| rust)?) drops(?=${END}|\s+(?:work|working|broken|on|here|for this|available|enabled|today|yet)(?!\p{L}))`, '$1 DROPS'],
  [String.raw`((?:any|the|get|getting|no|got)) drops(?=\s+(?:work|working|broken|on|available|enabled|today|yet)(?!\p{L}))`, '$1 DROPS'],
]);

const IT_IS = String.raw`(?:that|this|it|shit|song|game|show|movie|stream|food|map|update|he|she|bro)(?:['’]?s| is| was)`;
const GAME = '(?:game|match|round|lead|series|map|set|finals?)';

/** Another key, or what a champion does, in the line: "drop W to reset Q". */
export const OF_A_KIT = String.raw`(?<![\p{L}\p{N}'’&])(?:[qe]|passive(?! income)|procs?|recasts?)(?![\p{L}\p{N}'’&-])`;
/** "W OMEGALUL rth", "L OMEGALUL SER", "W OMEGALUL W": the emote stands for an O. */
export const CUT_BY_EMOTE = String.raw`omegalul\s+(?:\p{L}{1,2}|sers?|r(?:th|ms|ked))(?!\p{L})`;
/** What the key does. */
export const KEY_DOES = String.raw`(?:gives|has|does|doesn['’]?t|makes(?! sense)|heals(?=\s+\p{L})|deals(?=.*(?:damage|dmg))|procs|stuns|lets (?:them|you|u|him|her|me|us|it))`;

/** After the W, what is no verdict on what follows: "W or L", "w key", "W he did it". */
const NO_PRAISE = String.raw`(?!w+(?!\p{L})|l+(?!\p{L})|\p{L}(?![\p{L}\p{N}])|(?:into|then|first(?=\s*$|\s+(?:then|not|pls|please|cuz)))(?!\p{L})|\p{L}+[^\P{L}e]ed(?!\p{L})|${KEY_DOES}(?!\p{L})|(?:or|for|in|and|if|by|from|with|on|at|to|the|that|this|today|again|lol|as|is|was|gifted|take|when|because|vs|should|could|would|wasnt|isnt|arent|didnt|dont|thought|think|only|get(?! (?:the|him|her|them|it|that)(?!\p{L}))|(?:him|her|them)(?=\s+\p{L})|gets|got|dis|dat|wit|word|raid|ass|yapping|mogged|mogging|lock|muted|rizz|best|back|everybody|keys?|keybinds?|button|press|tap|spam|held|holding|down|up|no|but|so|i|he|she|we|they|you|u)(?!\p{L}))`;
const VERDICT_NEXT = String.raw`(?=\s+${NO_PRAISE}\p{L}\S*(?:\s+\S+){0,9}\s*$)`;
const PRAISE = String.raw`${START}(?!w\s.*${OF_A_KIT}|w\s+${CUT_BY_EMOTE})w{1,6}${VERDICT_NEXT}`;
/** "L mods", "LLL ads". A small "l" alone is as often an "I". */
const BLAME = new RegExp(latin(String.raw`${START}(?!l\s+${CUT_BY_EMOTE})l{1,6}(?!\s+(?:bozo|ratio|lawliet|cool j|bean|shape|cancel|train|tier)(?!\p{L}))${VERDICT_NEXT}`), 'iu');
const GOOD_THING = String.raw`(?=\s+${NO_PRAISE}(?!(?:bro|bruh|man|dude|chat|guys|everyone|already|now|though|tho|after|over|lmao|ngl|tbh|my|ur|your|his|our|their|me|her|him|will)(?!\p{L}))\p{L}{3,})`;

/** Words and expressions Google takes for the ordinary ones, where the line shows the chat sense: "I bet 5 bucks" and "piss off the boss" go as typed. */
const SLANG_WORDS = rules([
  // A verdict on what follows: "W stream" came back as "Gagnez le stream". Not "great", which is a size too: "grand accident".
  // A sentence of its own: "WWW love you".
  [`${START}w{1,6}(?=\\s+(?:happy (?:birthday|bday|b-day|new year|holidays|christmas|for|to)|love (?:you|u|this|that|it|the)|thanks?|ty|tysm|congrats|congratulations|finally|alright|not (?:bad|gonna|even)|get (?:the|him|her|them|it|that)|about time|welcome|glad|proud)(?!\\p{L}))`, 'awesome,'],
  [`${START}w{1,6} true${STOP}`, 'so true'],
  [PRAISE, 'awesome'],
  // "That's W stream" came back as "that is to win stream".
  [`(${START}(?:hell |oh )?(?:yeah?|nah|bro|damn|yo)|(?<!\\p{L})(?:that['’]?s|it['’]?s|this is|such)) w${GOOD_THING}`, '$1 awesome'],
  [`((?:such|been|what)) a w${GOOD_THING}`, '$1 an awesome'],
  [`${START}((?:ts|this|that|it)(?: shi+t?)?) (?:peak|lit|gas|fire|goated)${STOP}`, '$1 is amazing'],
  [`${START}holy peak${STOP}`, 'this is amazing'],
  [`${START}holy peak`, 'this is amazing,'],
  [`${START}(?:alr|alright|aight|ight|ok|okay) bet${STOP}`, 'alright, got it'],
  [`${START}((?:yeah|yea|oh|say less) )?bet${STOP}`, '$1got it'],
  [`${START}say less${STOP}`, 'got it'],
  [String.raw`(?<=^(?:${MARK_SOURCE}|[^\p{L}\p{N}])*(?:(?:so|very|actually|holy|w|ww) )*)based${STOP}`, 'well said'],
  // "Based on", "based in": the ordinary word.
  [`${START}based(?=\\s+(?!(?:on|off|in|upon|around|at|and|or|god|of|from|out|only|just|moves?|the (?:true|real) (?:story|events?)|\\p{L}+ly)(?!\\p{L}))\\p{L}+\\s+\\p{L})`, 'respect,'],
  [`(?<!(?<!\\p{L})(?:see|saw|seen) )((?:is|was)(?: so| actually| some)?|are (?:so|actually)) cheeks${STOP}`, '$1 terrible'],
  [`${START}(?:w+ )?facts${STOP}`, 'so true'],
  [`(that['’]?s|its|it['’]s) facts${END}`, '$1 true'],
  [`(?:spitting|spittin|speaking) (?:facts|fax)`, 'telling the truth'],
  [`${START}so real${STOP}`, 'so true'],
  [`${START}no shot(?= (?:at|of) )`, 'no chance'],
  [`${START}no shot(?! (?:on target|on goal|clock|(?:(?:was|were|is|has|had|been) )*(?:fired|taken|landed|heard|blocked))(?!\\p{L}))`, 'no way'],
  [`${OPENING}on god(?=${END}|\\s+(?:i|u|you|he|she|it|we|they|this|that|the|bro|im|its|thats|wtf|no|if)(?!\\p{L}))`, 'I swear'],
  [`((?:cannot|can['’]?t|cant)) be (?:fr|for real)(?: fr)?`, '$1 be serious'],
  [`${OPENING}be (?:fr|for real)`, 'be serious'],
  [`((?:lol|lmao+|lmfao+|haha\\p{L}*|omg)[^\\p{L}]*)i['’]?m dead${STOP}`, "$1I'm dying of laughter"],
  [`${notAfter('think|thinks|thought|says|said|if|when|until|since|because')}i['’]?m dead(?=[^\\p{L}\\p{N}]*(?:lol|lma+o+|lmfa+o+|haha\\p{L}*|[💀😭😂🤣]))`, "I'm dying of laughter"],
  [`((?:that|this|it)(?:['’]?s| is)(?: so| actually| pretty| just| absolutely)*) wild${END}`, '$1 crazy'],
  [`(${OPENING}|(?:just|gotta|to|bro|and|will|ill|i['’]ll|gonna|should|can) )(?:take|hold) (?:the|that|this|your|ur) l${STOP}`, '$1accept defeat'],
  [`took (?:the|that|an|a) l${END}`, 'lost'],
  [String.raw`((?:absolute|complete|pure|straight|actual)) ass${END}`, '$1 garbage'],
  [String.raw`${notAfter('beat|beats|kick|kicks|kicked|whoop|whooped')}(${IT_IS}|are|so|looks?|pure|straight|absolute|actual|gun|car|skin)((?: is)?(?: so| such| pure| straight| actual| absolute| complete| lowkey| kinda)*) ass${END}`, '$1$2 terrible'],
  ['dogwater', 'garbage'],
  [`(is|be|was|looks|look|so|absolutely)((?: so| absolutely| frickin['’g]?| fucking)*) bussin['’g]?${END}`, '$1$2 amazing'],
  [`((?:got|no|your|ur|clean|hard|insane|crazy)) drip${STOP}`, '$1 style'],
  [`((?:has|have|had|got|no|her|his|your|ur|my|got the)) swag(?! and)${END}`, '$1 style'],
  ['rizz up', 'charm'],
  ['rizzing(?: up)?', 'charming'],
  [`rizzed (him|her|them|me|you|us) up`, 'charmed $1'],
  ['rizzed(?: up)?', 'charmed'],
  [`(absolute|actual) peak${END}`, '$1 perfection'],
  [`(so|absolutely|is|was) peak${END}`, '$1 amazing'],
  ['peak (content|cinema|fiction|music|gaming|gameplay|entertainment|comedy|television|tv|stream|streaming|storytelling)', 'amazing $1'],
  [`((?:(?:that|this) )?(?:song|track|beat|food|shit|clip|fit) is(?: so| actually)?|(?:that|this|it)(?:['’]?s| is) (?:so|actually)) gas${STOP}`, '$1 amazing'],
  [`((?:that|this|song|track|beat|it|shit)(?:['’]?s| is)(?: so| actually)?) lit${STOP}`, '$1 amazing'],
  [`((?:this|that|shit|song|track|beat|fit|edit|intro|outro|music|remix|verse|album|clip|stream)(?: shit| song)?) goes (?:so |too |kinda )?hard${STOP}`, '$1 is amazing'],
  [`would go (?:so |kinda |crazy )?hard${STOP}`, 'would be amazing'],
  // The dog yaps too.
  [`${NO_DOG}(?:(?<=^(?:${MARK_SOURCE}|[^\\p{L}\\p{N}])*)|${after(`${BE}|stop|quit|you|u|they|we|keeps?|kept|just|always|still|started?|be|love|loves|yall|bro|all|this|the|and|so|w+`)})yapping(?=${END}|\\s+(?:about|so|too|all|for|like|to|in (?:the )?chat|on stream|with)(?!\\p{L}))`, 'talking nonstop'],
  [`${NO_DOG}yapped`, 'chattered'],
  [`${NO_DOG}yaps(?=${END}|\\s+(?:about|so|too|all|a lot|like|to)(?!\\p{L}))`, 'chatters'],
  ['yappers', 'chatterboxes'],
  ['yapper', 'chatterbox'],
  [`${NO_DOG}(?:(?<=^(?:${MARK_SOURCE}|[^\\p{L}\\p{N}])*)|${after("to|just|always|u|you|they|we|i|dont|don['’]t|gonna|can|lets|let['’]s|will|the|all|this|and")})yap(?: yap)*(?=${END}|\\s+(?:about|so|too|all|a lot|like|to|session)(?!\\p{L}))`, 'talk'],
  [`((?:gonna|to|will|would|bouta|boutta|about to|might|finna|gon|he['’]?ll|i['’]?ll|ill|you['’]?ll|dont|don['’]t|bro)) crash ?out(?=${END}|\\s+(?:over|because|bc|cuz|soon|any|like|so|on (?:him|her|them|me|us|you|u|chat|stream|everyone))(?!\\p{L}))`, '$1 have a tantrum'],
  // "High and crashing out" falls asleep.
  [`(?<!(?<!\\p{L})(?:high|drunk|tired|sleepy|exhausted) and )${NOT_A_THING}crashing out(?! (?:of(?! nowhere)|from|at the)(?!\\p{L}))`, 'having a tantrum'],
  // Said of people: "they are both crashouts".
  [`${after(`${BE}|both|two|all|they|blown|these|those`)}crash ?outs`, 'hotheads'],
  ['crash ?outs', 'tantrums'],
  [String.raw`(?<!(?:car|plane|race|will|servers?|games?|to)\s+)(?:crashout|crash out(?! (?:there|here|of|on|in)(?!\p{L})))`, 'tantrum'],
  ['aura farming', 'showing off'],
  ['aura farm', 'show off'],
  [`((?:an?|what a|such a|bigger|biggest|huge|no\\.?1|number one|\\p{L}+) )glazer${END}`, '$1flatterer'],
  ['ragebaiting (us|him|her|them|me|u|you|chat|everyone|people|the chat)', 'provoking $1'],
  [`((?:is|was|that['’]?s|its|it['’]s)) (?:ragebait|rage bait)${END}`, '$1 a provocation'],
  [`((?:this|obvious|pure|actual)) (?:ragebait|rage bait)${END}`, '$1 provocation'],
  ['(?<!is |s )(?:ragebait|rage bait) (us|him|her|them|me|chat)', 'provoke $1'],
  [`(?=[\\p{L}'’ ]{1,14} coping)(?<!(?<!\\p{L})how(?!\\p{L}).*)((?:${BE}|just|still|u|you|they|bro)) coping(?: so| this)?(?: hard)?${STOP}`, '$1 in denial'],
  [`((?:this|the|new|pure|massive|huge|insane|that['’]?s|w+|great|so much|hard)) cope${END}`, '$1 denial'],
  ['(stop|stopped|keep|keeps|kept|starts?|started|quit|begin|began) malding', '$1 getting furious'],
  ['malding', 'fuming'],
  [`((?:${BE}|u|you|bro|they|he|she)(?: actually| really| just| fucking)*) tweakin(?:g|['’])?(?! the| my| his| your| it| with)${END}`, '$1 acting crazy'],
  ['no backseat(?:ing(?: gaming)?| gaming| gamers?)', 'no unsolicited advice'],
  ['backseating', 'giving unsolicited advice'],
  ['backseater(s?)', 'know-it-all$1'],
  [`${OPENING}no backseat${STOP}`, 'no unsolicited advice'],
  [`((?:dont|don['’]t|stop|please|pls)) backseat(?! of|s| driv)${END}`, '$1 give unsolicited advice'],
  ['flexing on (him|her|them|me|you|u|us|everyone)', 'showing off to $1'],
  [`((?:${BE}|just|always|stop|keep)) flexing${STOP}`, '$1 showing off'],
  [`((?:trying to|tryna|gonna|dont|don['’]t|just|wanna|had to)) flex${STOP}`, '$1 show off'],
  // In a game it is what the gear looks like.
  ['mogging(?!.*(?<!\\p{L})(?:weapons?|armou?rs?|gear|transmog)(?!\\p{L}))', 'outclassing'],
  ['mogged', 'outclassed'],
  [`${notAfter('the|these|those|my|your|ur|his|her|all|no|some')}mogs(?! (?:are|is|were|was)(?!\\p{L}))`, 'outclasses'],
  [`((?:to|will|would|gonna|can|cant|can['’]t|they|you|u|i)) mog`, '$1 outclass'],
  [`gooning(?=${END}|\\s+(?:to|on|while|all|in chat|session)(?!\\p{L}))|jorking?(?: it(?!['’])| off)?`, 'jerking off'],
  ['jork it', 'jerk off'],
  [`(${OPENING}|(?:lets|let['’]s|gotta|gonna|wanna|we|just|please|pls|can (?:we|you|u)|and|then) )run it back${STOP}`, '$1do it again'],
  ['running it down mid(?: lane)?', 'losing on purpose'],
  ['run it down mid(?: lane)?', 'lose on purpose'],
  [`((?:${BE}|stop|keep|keeps|u|just|considered)) inting(?! (?:sion|elise|support|style))`, '$1 dying on purpose'],
  [`((?:dont|don['’]t|gonna|to|will|always|you|u|they|just)) throw (the|this) (game|match|round)${STOP}`, '$1 lose $2 $3 on purpose'],
  // More often by a mistake than on purpose.
  [`threw (the|this|that|our|my) (${GAME})${END}`, 'lost $1 $2'],
  [String.raw`griefing(?=\s+(?:us|him|them|me|you|u|everyone|(?:your|ur|my|his|her|their|our|the|this) (?:\p{L}+ )?(?:team|teammates?|game|games|lane|jungler?|adc|support|base|lobby|match|run|server))(?!\p{L}))`, 'sabotaging'],
  [`griefing${STOP}`, 'sabotaging the game'],
  ['griefed', 'sabotaged'],
  [`((?:(?:he|she|bro|u|you|i|this guy|that guy) ${BE}|${BE} (?:he|she|bro|u|you|they|this guy|that guy)|im|i['’]m|hes|he['’]s|shes|she['’]s|ur|youre|you['’]re)(?: not| just| probably| clearly| definitely)?) a smurf${END}`, '$1 playing on a low-rank account'],
  [`(on (?:his|my|your|ur|her|a)|his|my|your|ur) smurf(?: acc(?:ount)?)?${END}`, '$1 secondary account'],
  // Said of a game or of how hard, it is playing far above the others.
  [`smurfing(?=\\s+(?:(?:so|really|too) )?hard(?!\\p{L})|\\s+(?:on )?(?:this|that|the|every) (?!accounts?|accs?|is|was|(?:single |whole |entire )?(?:time|day|night|week|month|year|season)(?!\\p{L}))\\p{L})`, 'dominating'],
  ['smurfing', 'playing on a low-rank account'],
  [String.raw`(?=(?:big|ez|easy|huge|another|massive|get|got|take|took|that['’]?s?)(?!\p{L}))(?<!(?<!\p{L})(?:subs?|subbed|dubbed|anime|watch\p{L}*|hate|prefer|like|love|hear|heard|english|voices?|episodes?)(?!\p{L}).*)((?:big|ez|easy|huge|another|massive|(?:get|got|take|took) (?:the|a|that)|that['’]?s a)) dub${END}`, '$1 win'],
  ['((?:(?:my|your|ur|his|this|that|a|the|leg|game|\\d+) ))parlay(s?)(?! with(?!\\p{L}))', '$1combined bet$2'],
  [`((?:he|she|bro|they|i|u|you|chat)(?: just)?) dipped${STOP}`, '$1 left'],
  [`(is|are|been|was|['’]s) popping off${END}`, '$1 doing amazingly well'],
  [`((?:this|it|i|he|she|we|they|u|you|bro|chat|im|i['’]m|hes|he['’]s|shes|she['’]s)(?: is| are| am| about| just| really| finna| bouta)* (?:will|gonna|would|to|bouta)) pop off${END}`, '$1 do amazingly well'],
  [`((?:i|we|they|he|she|you|u|chat|bro|im|i['’]m|hes|he['’]s|shes|she['’]s|theyre|they['’]re|we['’]re|just)(?: ${BE}|just)*(?: just)?) vibing${STOP}`, '$1 having a good time'],
  [`(?:my g${STOP}|(?<=^[^\\p{L}\\p{N}]*(?:yo|hey|hi|sup|hello|thanks|ty|nah|yeah|bro)[^\\p{L}\\p{N}]+)my g(?! ?(?:keys?|spot|string|pro|sync|fuel|wagon|hub|\\d)))`, 'my friend'],
]);

/** Nearly every line holds none of these. */
const MAYBE_SLANG_WORD =
  /(?<![A-Za-z])(?:w{1,6}(?![A-Za-z])|bet|less|based|cheeks|facts|fax|real|shot|god|fr|dead|wild|l(?![A-Za-z])|ass|dogw|buss|drip|swag|rizz|peak|gas|lit|fire|hard|work|mental|yap|crash|aura|glazer|rage|cop[ei]|mald|tweak|backs|flex|mog|goon|jork|back(?![A-Za-z])|down|int|thr[eo]w|sold|grief|clutch|whiff|smurf|smoked|roasted|dub|racks|bands|parlay|bottled|tapped|dipped|salty|pop|vibing|g(?![A-Za-z])|fair|piss|beat)/iu;

const PRAISING = new RegExp(PRAISE, 'iu');
/** The verdict said again: "WW mom WW dad", "WW stream WW". Not "WW craft and WW build". */
const PRAISED_TOO = new RegExp(latin(String.raw`(?<=[^\s,])(?<!(?<!\p{L})(?:[aA]nd|AND|[oO]r|OR|[tT]he|THE|[aA]n?|[iI]s|[tT]o|[fF]or|[bB]ut|[wW]ith|[bB]ig|[pP]ress|[uU]se|[hH]old|[mM]y|[uU]r|[yY]our|[hH]is|[hH]er))\s+(?:[wW]{2,6}|W)(?=\s+(?!(?:OR|AND)(?!\p{L}))${NO_PRAISE}\p{L})`), 'gu');
const PRAISED_AGAIN = new RegExp(latin(String.raw`\s+(?:w{2,6}|l{2,6})(?=(?:${MARK_SOURCE}|[^\p{L}\p{N}])*$)`), 'giu');
/** "W Marcus": a name alone, in capitals, holds better as the subject ("awesome Marcus" came back as a "marco", a frame). */
const PRAISED_NAME = new RegExp(latin(String.raw`^\s+(?!(?:Subs?|Mods?)(?!\p{L}))(\p{Lu}\p{Ll}+(?: \p{Lu}\p{Ll}+)?)(?=(?:${MARK_SOURCE}|[^\p{L}\p{N}])*$)`), 'u');
/** Its two words are common ones, in small letters above all. */
const PRAISED_CITY = new RegExp(latin(String.raw`^\s+vice city(?=(?:${MARK_SOURCE}|[^\p{L}\p{N}])*$)`), 'iu');

const MAYBE_LIVE = /sub|gifted|prime|follow|host|raid|kicks|bits|clip|mod|banned|ban |time|lurk|drops/i;

function say(text: string, list: Rule[]): string {
  let out = text;
  for (const [re, plain] of list) out = out.replace(re, plain);
  return out;
}

/** "That's a W stream", never an emote ("that's a W LULW") nor a reason. */
const A_PRAISED = new RegExp(latin(String.raw`(?<!\p{L})((?:[tT]hat['’]?s|[iI]t['’]?s|[tT]his is|[hH]e['’]?s|[sS]he['’]?s) a) [wW](?!\s+(?:cause|cuz|because|since|wtf|not)(?!\p{L}))(?=\s+[a-z]{3,}(?!\p{L}))${GOOD_THING}`), 'gu');
/** In capitals too, before a word no emote is: "THATS A W STREAM". */
const A_PRAISED_LOUD = new RegExp(latin(String.raw`(?<!\p{L})(that['’]?s|it['’]?s|this is|s?he['’]?s) a w(?=\s+(?:streamer|stream|clip|video|song|game|mod|take|play|move|guy)s?(?!\p{L}))`), 'giu');
/** "w ur mom" is "with"; "W ur mom" praises. */
const WITH_SOMEONES = new RegExp(latin(String.raw`${START}w(?=\s+(?:my|ur|your|his|our|their)\s+\p{L})`), 'u');

function sayPraise(text: string): string {
  const w = PRAISING.exec(text) ?? BLAME.exec(text);
  if (!w || w[0] === 'l') return text;
  const bad = /l/i.test(w[0]);
  const before = text.slice(0, w.index);
  const praised = text.slice(w.index + w[0].length).replace(PRAISED_AGAIN, '').replace(PRAISED_TOO, ', awesome').replace(PRAISED_CITY, ' Vice City');
  return PRAISED_NAME.test(praised) ? before + praised.replace(PRAISED_NAME, bad ? '$1 is terrible' : '$1 is awesome') : before + (bad ? 'terrible' : w[0]) + praised;
}

export function sayInContext(text: string): string {
  let out = sayPraise(text.replace(WITH_SOMEONES, 'with').replace(A_PRAISED, '$1n awesome').replace(A_PRAISED_LOUD, '$1 an awesome'));
  if (MAYBE_SLANG_WORD.test(out)) out = say(out, SLANG_WORDS);
  if (MAYBE_SHORTHAND.test(out)) out = say(out, SHORTHAND);
  if (!MAYBE_LIVE.test(out)) return out;
  if (!OTHER_SUB.test(out)) out = say(out, SUBSCRIPTION);
  return say(out, LIVE);
}
