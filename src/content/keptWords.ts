import { GLUED, linkMark } from '~/shared/links';

/**
 * Words of the chat that are not to be translated: the name of someone already seen in this
 * chat, typed without its @, and the name of the game being played. They travel as a link
 * does, a mark in the sentence that comes back as typed, so "gg Bob_99" never reaches the
 * reader as somebody else, nor "Among Us" as "Parmi nous".
 *
 * In doubt, the word is translated: a damaged sentence costs more than a name translated. A
 * name is kept only when it cannot be a word (`Bob_99`, `xQc`, `Zer0`, not `3rd`, `100k`, `gr8` nor `7abibi`), a game
 * in any case when its title holds such a word (`Counter-Strike 2`), otherwise only typed with its
 * capitals: several words as named ("Among Us", not "among us"; "Don't Starve", not "don't starve"),
 * one word inside its sentence ("I love Rust", not "rust", "Rust is" nor "nice. Rust is"), and never in a line
 * where capitals say nothing (all in capitals, or German, where every noun has one). Glued to Japanese,
 * Chinese, Korean or Thai, the change of script is the edge of the word.
 *
 * Typed small, what is left is what Google breaks (2026-12-24): "path of exile" came back as "le chemin
 * de l'exil", "bluemoon" as "luna azul", while the same names with their capitals came back whole. So a
 * title that is no sentence ("path of exile"), and a long name in two words (`BlueMoon`) that make no
 * word together, are kept typed small too.
 */

/**
 * Categories that are no game: their words are meant as words. Read in Twitch's 2018 category list (Art, Hobbies
 * & Crafts, Music & Performing Arts, Sports & Fitness, Tabletop RPGs...) and its 2024 DJs category, and on Kick.
 */
const NOT_GAMES = new Set([
  'djs', 'hobbies & crafts', 'music & performing arts', 'sports & fitness', 'tabletop rpgs',
  'just chatting', 'irl', 'music', 'art', 'asmr', 'pools, hot tubs, and beaches', 'pools, hot tubs & bikinis', 'slots', 'slots & casino',
  'talk shows & podcasts', 'special events', 'sports', 'travel & outdoors', 'food & drink', 'science & technology',
  'makers & crafting', 'software and game development', 'politics', 'beauty & body art', 'fitness & health', 'animals, aquariums, and zoos',
  "i'm only sleeping", 'always on', 'co-working & studying', 'miniatures & models', 'games + demos', 'board games', 'virtual casino', 'crypto & trading',
  'other games', 'watch parties', 'video games', 'mobile games', 'card games', 'retro games', 'gambling', 'poker', 'chess', 'retro', 'news',
  'cooking', 'fitness', 'dance', 'anime', 'outdoors', 'movies', 'tv shows', 'podcasts', 'live music', 'arcade games', 'indie games', 'horror games',
]);

/** How many authors are remembered per chat: the busiest chats write a few thousand names an hour. */
const AUTHORS_MAX = 3000;

/**
 * A word that is no word: a digit or an underscore beside letters, or a capital after a small letter
 * or after the first one beside small letters (xQc, DrLupo). Not a word in capitals: shouted lines are full of them.
 */
const looksLikeName = (word: string): boolean =>
  [...word].length >= 3 &&
  /\p{L}/u.test(word) &&
  // "3rd", "100k", "10min": a number and its unit, words of every chat.
  !/^\d+\p{L}{1,3}$/u.test(word) &&
  (/[\d_]/.test(word) || (/^.+\p{Lu}/u.test(word) && /\p{Ll}/u.test(word)));

/**
 * A digit in the place of a letter: texting (`gr8`, `l8r`, `any1`) and Arabic in Latin letters (`7abibi`, `a77a`,
 * arabizi.ts). `Zer0`, `bob99` and `99bob` are none.
 */
const DIGITS_AS_LETTERS = /^(?:\p{L}|(?<!\d)(?:[2-9]|1$)(?!\d)|(?<=\p{L})([2-9])\1+(?=\p{L}))+$/u;

/**
 * A name with its number, that its owner and the line both write with a capital: `Shadow7`. Not "season2" nor "raye7",
 * words typed so, that open a sentence as "Season2".
 */
const NUMBERED_NAME = /^\p{Lu}\p{Ll}{3,}\d$/u;

/** Whether the name of an author, as typed, is no word: read without the digits that stand for letters. `shown` is as they write it. */
const looksLikeAuthor = (word: string, shown: string): boolean => {
  if (/^\dv\d$/i.test(word)) return false;
  if (NUMBERED_NAME.test(word) && NUMBERED_NAME.test(shown)) return true;
  return looksLikeName(DIGITS_AS_LETTERS.test(word) ? word.replace(/\d/g, '') : word);
};

/** English words made of two: what NightMare or HeadShot wrote with a capital inside, typed small, is the word. */
const COMPOUND_WORDS = new Set(
  (
    'adulthood afterlife aftermath afternoon afterward airplane alongside antibodies antibody antitrust anything anywhere archbishop autograph automobile ' +
    'backbone backdrop background backgrounds backpack backstage backward backyard ballpark ballroom bandwidth barefoot baseball baseline basketball ' +
    'bathroom bathrooms battlefield beforehand benchmark bestseller billboard billboards birthday birthdays birthplace blackberry blackjack blacklist ' +
    'blackmail blackout blackpool blackwell bloodshed blueberry blueprint bluetooth bodyguard bookstore borderline boyfriend breakdown breakfast ' +
    'breakthrough broadband broadcast brokerage brotherhood bulldogs bullshit buttercup butterflies butterfly buzzfeed campbell campfire campuses cardboard ' +
    'careless cartridge casualties ceasefire cellphone checklist checkout checkpoint cheerleader cheeseburger cheesecake childbirth childcare childhood ' +
    'chinatown christmas classroom classrooms clubhouse clueless coastline cocktail comeback comedies commonplace cookbook cooldown copyright cornerstone ' +
    'corporal countdown counterpart counterparts countless countryside courthouse courtroom courtyard crackdown crossbow crosshair crossover crossroads ' +
    'daredevil darkness dashboard database databases daydream daylight deadline deadlines demographic developmental disclose discover dishwasher doorbell ' +
    'doorstep downfall downgrade downhill download downloaded downloads downright downside downstairs downstream downtown downward dragonfly earthquake ' +
    'eastwood electoral elsewhere evergreen everybody everyone everything everytime everywhere extraordinary facebook fairfield farewell farmhouse farmland ' +
    'fearless feedback filmmaker fingerprint fingerprints firearms firefighter fireplace firewall firework fireworks flashback flashbacks flashlight ' +
    'football footprint footprints footstep footsteps footwear fortnight fourteen framework frameworks freelance freestyle freshwater friedrich friendship ' +
    'frontline furthermore gameplay gentleman girlfriend girlfriends giveaway goalkeeper goodnight goodwill grandchildren granddaughter grandfather ' +
    'grandmother grandparents grassroots graveyard greenhouse greenwood groundwater guidelines hairstyle halftime hallmark handbook handheld handmade ' +
    'handshake handsome handwritten hangover happiness hardcore hardcover hardware hardwood harmless headache headlights headline headlines headphone ' +
    'headphones headshot healthcare heartbeat heartbreak heartbroken heartfelt heartless heavyweight helpless highland highlands highlight highlights ' +
    'highschool highways hillside homecoming homeland homeless homemade homepage hometown homework honeymoon hopeless horseback horsepower hostages ' +
    'household households housekeeper housewife housewives interchange intercourse interface interfaces international internet interpersonal interview ' +
    'interviewed interviews junkyard keyboard keystone knockout landfill landlord landlords landmark landmarks landscape landslide leaderboard leaflets ' +
    'leftover lifelong lifespan lifestyle lifestyles lifetime lighthouse lightning lightweight likewise livestock livestream lockdown longtime lunchtime ' +
    'magician mainland mainstream makeover marketplace massacre mastermind masterpiece meaningless meantime meanwhile meltdown messages microphone ' +
    'microscope microwave midnight milestone milestones moonlight moonshine moreover motherhood motorcycle motorcycles mousepad multicultural multimedia ' +
    'multinational multiplayer mushroom nationwide needless neighborhood newsletter newspaper nickname nicknamed nightclub nightfall nightmare nightmares ' +
    'nineteen nonsense northeast northeastern northwest northwestern notebook noteworthy nutshell otherwise outbreak overboard overcome overdose overflow ' +
    'overhead overheard overload overlook overlooked overnight overrated override overseas oversees oversight overtake overthrow overtime overturned ' +
    'overview overwatch overweight packaged packages pancakes paperback paperwork paramount parenthood passages passport passports password passwords ' +
    'pastoral pathways percentages phillies photograph photographic pineapple pipeline pipelines playback playbook playground playlist playwright pleasure ' +
    'pointless portrays postcard postseason powerhouse powerless priceless priesthood properties quarterback railroad railroads railways raincoat rainfall ' +
    'rainforest raspberry rattlesnake rebellion regardless restless restroom riverside roadside rockstar roommate roundabout royalties ruthless safeguard ' +
    'safeguards sandstone sandstorm sandwich scarecrow screenplay screenshot screenshots selfless semifinals senseless seventeen shameless shareholder ' +
    'shoreline shortages showcase showdown showtime shutdown sideline sidelines sidewalk sidewalks sideways silverware sincerely skateboard skincare ' +
    'skyscraper smartphone smartphones snapshot snowball snowboard snowfall snowflake softball software somebody something sometime sometimes somewhat ' +
    'somewhere songwriter soulmate soundtrack southeast southeastern southwestern spacecraft spaceship specialties speedrun spotlight spreadsheet ' +
    'standalone standpoint starfish starlight statewide stopwatch storyline straightforward strawberry streamer stronghold submarine suitcase sunflower ' +
    'sunglasses sunlight sunshine superhero superheroes superman supermarket supermarkets supernatural superstar superstars sweetheart takeaway takeover ' +
    'teammate teammates teamwork textbook textbooks thereafter thousand threesome thunderstorm thunderstorms timeless timeline tomorrow toothbrush ' +
    'touchdown touchdowns trademark trademarks transform transformed transformer transforms transparent transplant transport transports trashcan ' +
    'troublesome trustworthy turnaround turnbull turnover typewriter ultrasound uncertainties undercover underdog undergone underground undermine ' +
    'underrated understand understands understood undertake undertaken undertaker undertook underwater underwear underwent underworld username videogame ' +
    'viewpoint voicemail volleyball wakefield wallpaper wastewater waterfall waterfront watermelon waterproof watershed waterways wavelength weekends ' +
    'werewolf westward westwood whatever wheelchair whenever whichever whitehall wholesale wholesome widespread wildcats wildfire wildlife windmill ' +
    'windshield wireless witchcraft withdraw withdrawn withdrew withheld withstand wonderland woodland workforce workload workplace workshop workshops ' +
    'worldwide worthless worthwhile yearbook yourself'
  ).split(' '),
);

/** Halves that make everyday words with nearly any other one. Not those people take for a name (`Fire`, `Moon`, `Storm`, `Hunter`). */
const FIRST_HALF = new RegExp(
  '^(?:after|anti|auto|back|bene|cardio|comm|comp|cons|counter|cross|deter|down|every|foot|fore|grand|hair|hand|hard|head|here|home|hyper|hypo|inter|kilo|main|mega|' +
    'meta|micro|mono|motor|multi|news|over|para|peri|photo|poly|post|rein|school|semi|shoe|short|side|some|step|stock|super|table|there|tooth|' +
    'trans|tres|turn|ultra|under|where|with|work)$',
  'i',
);
/** The same at the end, in the singular or the plural. */
const LAST_HALF = new RegExp(
  '^(?:ache|age|back|backed|bag|ball|band|belt|bird|board|boat|book|bound|box|bread|break|brush|burger|cake|card|case|cast|cloth|coat|comb|craft|down|' +
    'fall|field|fight|fish|fold|front|fucker|gate|gram|graph|ground|hand|handed|head|headed|hearted|hip|hold|holder|hole|hood|house|keeper|lace|land|less|life|' +
    'light|like|line|list|load|lock|maid|maker|mark|master|mate|member|meter|metre|nail|neck|note|out|over|owner|pack|paper|person|piece|pipe|place|play|player|point|' +
    'port|post|pot|print|proof|room|school|self|selves|sheet|shield|ship|shop|shot|side|some|stand|stick|stone|storm|stream|style|sucker|suit|thing|tick|time|tone|top|town|' +
    'track|trip|type|walk|walker|ward|ware|watch|water|wave|way|wear|weight|where|wind|wise|wood|word|work|worker|works|worm|writer|yard)(?:e?s)?$',
  'i',
);
/**
 * A second half with the ending of a verb, an adverb, an adjective or an abstract noun: `MatchMaking`, `GateKeeping`,
 * `HopeFully`, `KindNess`. Any first half takes one, so no list of words holds them.
 */
const WORD_ENDING = /(?:ings?|ally|fully|ness|able|ability|ations?|ated|ment|mental|ical|^ants?|^ties)$/i;
/** A first half that ends as `Blue`, `Fire` or `Pirate`, not as the verbs of "speaking" or "viewing". */
const SILENT_E = '(?:ue|[aeiou][^aeiou]e)';
/**
 * Whole nouns that only look like such an ending, where the letters before them make no verb: `DarkKing`, `LionKing`,
 * `SilverKing` and `DarkNation`, not `ThinKing`, `NetworKing` nor `DestiNation`.
 */
const NOUN_LIKE_ENDING = new RegExp(
  '(?:[^aeiouclnrs](?:King|Sting|String)|' +
    `(?:${SILENT_E}|[aeiou]{2}[lnrs]|[aeiouy][^aeiouy]+(?:e|er|en|on|[aeiouy][^aeiouycnr]+))King|` +
    `[^aeiours]Ring|(?:[^aeiou]|${SILENT_E})Wing|Viking|Spring|(?:[^aeiougmr]|${SILENT_E})Nation|[^aeiou]Station|[^aeiours]Sally|Wally)s?$`,
);
const makesWords = (shown: string): boolean => {
  const [first = '', last = ''] = shown.split(/(?<=[a-z])(?=[A-Z])/);
  return FIRST_HALF.test(first) || LAST_HALF.test(last) || (WORD_ENDING.test(last) && !NOUN_LIKE_ENDING.test(shown));
};

/**
 * A name typed without its capitals that still cannot be a word: "bluemoon" for `BlueMoon`, not "nightmare" for
 * `NightMare`, nor "xqc". Two halves of four letters at least: `NoThing`, `HowEver` and `BonJour` are words cut anywhere.
 * Nor one whose half makes everyday words, more than a list can hold: `WildCard`, `HoneyComb`, `MatchMaking`, `OverPower`.
 */
const isNameTypedSmall = (word: string, shown: string): boolean =>
  /^[a-z]+$/.test(word) &&
  /^[A-Z]?[a-z]{3,}[A-Z][a-z]{3,}$/.test(shown) &&
  shown.length >= 8 &&
  !COMPOUND_WORDS.has(word) &&
  !COMPOUND_WORDS.has(word.replace(/s$/, '')) &&
  !makesWords(shown);

/** Words that make a title a sentence of its own: "it takes two", "among us", "7 days to die". */
const SENTENCE_WORD =
  /^(?:i|you|he|she|it|we|they|me|us|him|them|my|your|his|our|their|this|that|these|those|is|are|was|were|am|be|do|does|did|can|will|would|to|not|no|how|what|who|when|where|why|or|lets?|.+['’](?:t|re|m|ll|ve)|(?:let|that|it|what|he|she|here|there|who)['’]s)$/i;
const SMALL_WORD = /^(?:an?|the|of|and|in|on|at|by|for|from|with|&|\d+|[ivx]+)$/i;
/** Titles that chat also writes as plain words. */
const PHRASES = new Set([
  'content warning', 'party animals', 'days gone', 'dead space', 'dead island', 'heavy rain', 'house party', 'good company', 'black out', 'night shift',
  'fast food', 'dead line', 'last stop', 'high on life', 'back in time', 'risk of rain', 'state of decay', 'road trip', 'just dance', 'second life',
  'escape room', 'good job', 'sleeping dogs', 'ghost town', 'free fire', 'card games', 'first person', 'point of view', 'lost in random', 'fall flat',
  'medal of honor', 'world war 3', 'gone home', 'a way out', 'hello neighbor', 'chained together', 'alone in the dark', 'watch dogs', 'moving out',
  'only up!', 'big ambitions', 'out of sight', 'above and beyond', 'friday the 13th', 'a short hike', 'until dawn', 'home sweet home', 'world at war',
  'state of emergency', 'point blank', 'heads up', 'sudden attack',
]);

/** Whether a title typed small can hardly be anything else: two words of its own at least, and no sentence. */
function isTitleTypedSmall(title: string): boolean {
  const words = title.split(/[\s-]+/);
  // "The Long Drive", "The Forest": any noun of the sentence.
  if (/^the\s/i.test(title) && words.length < 4) return false;
  if (/^\d/.test(title) || PHRASES.has(title.toLowerCase()) || words.some((w) => SENTENCE_WORD.test(w))) return false;
  return words.filter((w) => !SMALL_WORD.test(w) && w.length >= 3).length >= 2;
}

/** The title, then what chat shortens it to: without its number, and each side of its colon. */
function shortTitles(title: string): string[] {
  const unnumbered = (t: string): string => t.replace(/\s+(?:\d{1,4}|[IVX]+)$/, '');
  const sides = title.split(/:\s+/);
  const short = (sides.length > 1 ? [title, ...sides] : [title]).filter((t) => !/\b(?:edition|collection|remastered)$/i.test(t)).map(unnumbered);
  return [...new Set([title, ...short])];
}

/** The marks of links and kept words, which say nothing about where a sentence starts. */
const MARKS = /\uE000KTURL[CFGHMNPQ]+\uE001/giu;
/** Whether `before`, the text ahead of a word, holds a word of the same sentence: "nice. Control" starts one. */
const inSentence = (before: string): boolean => /[\p{L}\p{N}][^.!?。！？]*$/u.test(before.replace(MARKS, ' '));

/** A word of the line: a run of one of the scripts written without spaces, or a run of the others. */
const WORD = new RegExp(String.raw`[${GLUED}]+|(?:(?![${GLUED}])[\p{L}\p{M}\p{N}_])+`, 'gu');
/** A letter or digit that joins a word: not one of a script written without spaces, which is an edge. */
const JOINS = String.raw`(?![${GLUED}])[\p{L}\p{N}_]`;
const GLUED_ONE = new RegExp(String.raw`^[${GLUED}]`, 'u');

const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export class KeptWords {
  private chat = '';
  private readonly authors = new Map<string, string>();
  /** The ways this chat writes the game, longest first. */
  private game: RegExp[] = [];
  /** The game in one plain word: kept only typed with its capital, inside the sentence. */
  private readonly gameWords = new Set<string>();

  /** The chat changed: the names seen in the last one, and its game, are not this one's. */
  private on(chat: string): void {
    if (chat === this.chat) return;
    this.chat = chat;
    this.authors.clear();
    this.game = [];
    this.gameWords.clear();
  }

  /**
   * Someone wrote in `chat`: `name` with its capitals, which a login has lost. Typed with capitals in a line, its
   * shape is judged there; typed small, on `name`.
   */
  noteAuthor(chat: string, name: string): void {
    this.on(chat);
    const key = name.toLowerCase();
    if (!/\p{L}/u.test(key)) return;
    this.authors.delete(key);
    this.authors.set(key, name);
    if (this.authors.size > AUTHORS_MAX) this.authors.delete(this.authors.keys().next().value!);
  }

  /** The game played on `chat`, or nothing. */
  setGame(chat: string, name: string | undefined): void {
    this.on(chat);
    this.game = [];
    this.gameWords.clear();
    const typed = name?.trim().replace(/\s+/g, ' ') ?? '';
    if (!typed || NOT_GAMES.has(typed.toLowerCase())) return;
    for (const title of shortTitles(typed).sort((a, b) => b.length - a.length)) this.addTitle(title, typed);
  }

  private addTitle(title: string, typed: string): void {
    const words = title.split(' ');
    if (words.length === 1 && !looksLikeName(title) && !/[^\p{L}]/u.test(title)) {
      if (/^\p{Lu}/u.test(title) && title.length >= 3) this.gameWords.add(title);
      return;
    }
    // A title of ordinary words is kept only with its capitals: "there is a traitor among us", "don't starve
    // yourself" and "he has 7 days to die" are sentences. In any case only with a word that is none (Counter-Strike, CS2),
    // or as a title that is no sentence ("path of exile"). Two words left of a longer title are any two words
    // ("true colors", "football manager" of Football Manager 2024).
    const named = words.some((w) => looksLikeName(w.replace(/[^\p{L}\p{N}_]+/gu, '')) || /\p{L}[^\p{L}\p{N}'’\s]+\p{L}/u.test(w));
    const anyCase = (title === typed && named) || (isTitleTypedSmall(title) && (title === typed || words.length !== 2));
    // Its edges: a letter beside it joins it, unless one of them is of a script written without spaces.
    const lead = GLUED_ONE.test(title) ? String.raw`[\p{L}\p{N}_]` : JOINS;
    const trail = GLUED_ONE.test([...title].pop()!) ? String.raw`[\p{L}\p{N}_]` : JOINS;
    this.game.push(new RegExp(String.raw`(?<!${lead}|\uE000)${words.map(escape).join(String.raw`\s+`)}(?!${trail})`, anyCase ? 'giu' : 'gu'));
  }

  /**
   * `text` with each kept word swapped for a mark, numbered after `links`, and the links with the
   * words as typed after them. The same word twice takes the same mark.
   */
  keep(chat: string, text: string, links: readonly string[]): { text: string; links: string[] } {
    this.on(chat);
    const all = [...links];
    const mark = (typed: string): string => {
      const at = all.indexOf(typed);
      return linkMark(at >= 0 ? at : all.push(typed) - 1);
    };
    let out = text;
    for (const title of this.game) out = out.replace(title, (m) => mark(m));
    if (this.authors.size === 0 && this.gameWords.size === 0) return { text: out, links: all };
    // Capitals say nothing in a line of capitals, nor where other words of the sentence have theirs (German).
    const plainGame = this.gameWords.size > 0 && /\p{Ll}/u.test(out) && !this.capitalsElsewhere(out);
    out = out.replace(WORD, (word, at: number, whole: string) => {
      // The letters of a mark, and a word glued to a mark, are not words of the sentence.
      if (/[\uE000\uE001]/.test(whole[at - 1] ?? '') || whole[at + word.length] === '\uE001') return word;
      // As typed it must not be a word either: "xqc" in small letters may be anything.
      const shown = this.authors.get(word.toLowerCase());
      if (shown !== undefined && (looksLikeAuthor(word, shown) || isNameTypedSmall(word, shown))) return mark(word);
      if (plainGame && this.gameWords.has(word) && inSentence(whole.slice(0, at))) return mark(word);
      return word;
    });
    return { text: out, links: all };
  }

  /** Whether a word of `text` other than the game, inside its sentence, starts with a capital and goes on in small letters. */
  private capitalsElsewhere(text: string): boolean {
    for (const m of text.matchAll(WORD)) {
      const word = m[0];
      if (this.gameWords.has(word) || !/^\p{Lu}\p{Ll}/u.test(word)) continue;
      const shown = this.authors.get(word.toLowerCase());
      // `Leo7` is too short to be kept, yet its capital is its owner's, not the sentence's.
      if (shown !== undefined && (looksLikeAuthor(word, shown) || (/^\p{Lu}\p{Ll}/u.test(shown) && looksLikeName(word)))) continue;
      if (/[\uE000\uE001]/.test(text[m.index - 1] ?? '')) continue;
      if (inSentence(text.slice(0, m.index))) return true;
    }
    return false;
  }
}
