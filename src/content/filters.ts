import { readsAsRomaji } from '~/shared/romaji';
import { COMMAND } from './botCommand';
import { saysChineseWords } from './chineseWords';
import { COMMON_BOTS } from '~/shared/bots';
import { isSupportedLang, normalizeLang } from '~/shared/languages';
import { asRead, foldCase, nameFromAddress, splitWords, withoutAccents } from '~/shared/normalize';
import { NON_LATIN_TARGETS } from '~/shared/languages';
import type { Settings } from '~/shared/settings';
import { familyOf, type Family } from './streamPrior';

/**
 * The settings of the Filters tab that decide whether a line is translated, and what its translation
 * says. Changed, they are asked again about what is on screen. Those that hide a line are apart
 * (`TranslationPipeline.updateSettings`): they need no line read again.
 */
export const FILTER_KEYS = [
  'ignoreEnglish',
  'translateSlang',
  'ignoreBots',
  'extraBots',
  'minTextLength',
  'readLangs',
  'sourceLangAllowlist',
  'whitelistChannels',
  'blacklistChannels',
  'blacklistUsers',
  'glossary',
] as const satisfies readonly (keyof Settings)[];

/** Whether one of `keys` differs. By content: read again from the storage, a list is never the same object. */
export function settingsDiffer(a: Settings, b: Settings, keys: readonly (keyof Settings)[]): boolean {
  return keys.some((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
}

export interface MessageMeta {
  username: string;
  channel: string;
  isBot: boolean;
}

/**
 * One spelling per name. A reader types the name they see or pastes its address, and Kick's address
 * may write its "_" as "-". No name holds a "-" of its own, on Kick or on Twitch, so the two never
 * stand for different people.
 */
const nameKey = (name: string): string => foldCase(nameFromAddress(name)).replaceAll('-', '_');

/** Whether `name` is in a list of names. A line whose author could not be read is in none. */
function isListed(list: string[], name: string): boolean {
  if (list.length === 0) return false;
  const key = nameKey(name);
  return key !== '' && list.some((entry) => nameKey(entry) === key);
}

export function shouldDropByUserOrChannel(meta: MessageMeta, settings: Settings): string | undefined {
  if (
    settings.ignoreBots &&
    (meta.isBot || COMMON_BOTS.has(foldCase(meta.username)) || isListed(settings.extraBots, meta.username))
  ) {
    return 'bot';
  }
  if (isListed(settings.blacklistUsers, meta.username)) return 'user_blacklisted';
  return channelBlockedBy(settings, meta.channel);
}

/** Whether the reader asked to have this user's messages hidden, not only left untranslated. */
export function isHiddenUser(username: string, settings: Settings): boolean {
  return settings.hideBlockedUsers && isListed(settings.blacklistUsers, username);
}

/**
 * Whether a channel list keeps a whole channel from being translated. Shared by
 * the line filter and by the bar and popup, which have to say so: a forgotten
 * allowlist used to leave the bar reading "Translating" over an untouched chat.
 */
export function channelBlockedBy(
  settings: Settings,
  channel: string,
): 'channel_blacklisted' | 'channel_not_whitelisted' | undefined {
  if (isListed(settings.blacklistChannels, channel)) return 'channel_blacklisted';
  if (settings.whitelistChannels.length > 0 && !isListed(settings.whitelistChannels, channel)) {
    return 'channel_not_whitelisted';
  }
  return undefined;
}

// Scripts written without spaces between words: a whole-word rule would never
// match inside a sentence there, so their edges keep the substring match.
const NO_SPACE_SCRIPT = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;
// Marks too: a Devanagari or Arabic word goes on through its vowel signs.
const IN_WORD = /[\p{L}\p{N}\p{M}]/u;
const LETTER = /\p{L}/u;
interface KeywordPattern {
  re: RegExp;
  /** Its words as they were typed, without the joker: the only form taken in a name. */
  exact: string[];
  /** A joker typed after a name, "@viewbot*": it is for names. */
  starredName: boolean;
  /** Which of its words may be found disguised: each must keep a letter, "loss" is not in "1055". */
  disguised: boolean[];
}
const compiled = new WeakMap<string[], KeywordPattern[]>();

/** What spammers type in place of a letter. */
const LOOK_ALIKES: Record<string, string> = { a: '4@', b: '8', e: '3', g: '9', i: '1!|', l: '1', o: '0', s: '5$', t: '7' };
/** From this many letters on, a word is read through its disguises. Shorter, too many real words and scores look like it. */
const DISGUISE_MIN = 4;
/** Letters the starred word needs: "a*" would hide half the chat, and "what the f***" is a sentence with a masked word. */
const STAR_MIN = 3;
/** A sign says more: two in Korean, one where a word without a star is found inside a sentence anyway. */
const starMin = (word: string): number => (NO_SPACE_SCRIPT.test(word) ? 1 : /\p{Script=Hangul}/u.test(word) ? 2 : STAR_MIN);

/** Each plain letter with its accented forms: "o" gives "oòóôõö…". */
const ACCENTED = new Map<string, string>();
for (let c = 0xc0; c < 0x1f00; c++) {
  // Latin letters only: the two Latin blocks, then the additional one.
  if (c === 0x250) c = 0x1e00;
  const ch = String.fromCodePoint(c);
  const base = ch === foldCase(ch) ? (withoutAccents(ch)[0] ?? '') : '';
  // Not ı: an i typed for it makes another Turkish word, often an insult.
  if (/[a-z]/.test(base) && ch !== 'ı') ACCENTED.set(base, (ACCENTED.get(base) ?? base) + ch);
}

/** Bold or wide letters as the plain ones, and an accent typed as a character of its own with its letter. Signs stay: "™" is not "TM", and so do Korean letters typed one by one, which it would join: "ㅋㅠ" is not "큐". */
const plainLetters = (text: string): string => text.normalize('NFC').replace(/(?:(?![\u3131-\u318E])[\p{L}\p{N}])+/gu, (word) => word.normalize('NFKC'));

/** Each "S" of a "SS" in capitals, which is a "ß" or two "s": the pattern of either letter takes it. No line holds one, `plainLetters` makes it an "s". */
const LONG_S = 'ſ';

/**
 * Letters whose capital is the capital of another one: lowercased, "SCHEISSE" is not "scheiße"
 * nor "SIKICI" "sıkıcı". Such a word is looked for a second time, its capitals read as its own.
 * Not in a name after an at sign, which has neither letter.
 */
const CAPITALS: { letter: string; inCapitals: RegExp; small: (text: string) => string }[] = [
  { letter: 'ß', inCapitals: /SS/, small: (text) => text.replace(/@\w+|S{2,}/g, (m) => (m[0] === '@' ? m : LONG_S.repeat(m.length))) },
  { letter: 'ı', inCapitals: /I/, small: (text) => text.replace(/@\w+|I/g, (m) => (m === 'I' ? 'ı' : m)) },
];

const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const lettersIn = (text: string): number => text.match(/\p{L}/gu)?.length ?? 0;
const isLong = (word: string): boolean => lettersIn(word) >= DISGUISE_MIN;

/**
 * The pattern of one blocked word. A letter held three times or more is the same letter ("fiiish"),
 * twice is another word ("baat" is not "bat"), and never fewer than typed ("kkkkk" is not in "kkk"). From DISGUISE_MIN letters on, look-alikes and accents
 * the reader did not type count as the letter.
 */
function wordPattern(word: string): string {
  const disguised = isLong(word);
  const chars = Array.from(word);
  let out = '';
  for (let i = 0; i < chars.length; ) {
    const c = chars[i]!;
    let n = 1;
    while (chars[i + n] === c) n++;
    i += n;
    if (!LETTER.test(c)) {
      out += escaped(c).repeat(n);
      continue;
    }
    if (c === 'ß') {
      out += `(?:(?:ß|${LONG_S}{2}){${n}}|ß{${Math.max(3, n)},})`;
      continue;
    }
    const letter = (disguised ? (ACCENTED.get(c) ?? c) : c) + (c === 's' ? LONG_S : '');
    let alike = disguised ? (LOOK_ALIKES[c] ?? '') : '';
    // "@lex" is someone's name, not "alex", and "!deal" a command, not "ideal".
    if (i === n) alike = alike.replace(/[@!|]/g, '');
    // At the end of a word these two are punctuation: "taxi" is not in "tax!".
    if (i === chars.length) alike = alike.replace(/[!|]/g, '');
    // Look-alikes stay out of the held form: the runs of two neighbours never overlap, so no line is slow to read.
    out += `(?:[${letter}${alike}]{${n}}|[${letter}]{${Math.max(3, n)},})`;
  }
  return out;
}

/** One pattern per blocked word or phrase, several where a comma separates them on one line: whole word where the entry has a letter at its edge. */
function keywordPatterns(list: string[]): KeywordPattern[] {
  let res = compiled.get(list);
  if (res) return res;
  res = [];
  for (const k of list.flatMap(splitWords)) {
    const typed = foldCase(plainLetters(asRead(k)));
    // One star is a joker. Several are a word its reader masked: "bit**" is not in "100 bits".
    const stem = typed.replace(/(?<!\*)\*$/, '');
    const starWord = stem.split(' ').at(-1)!;
    const starred = stem !== typed && lettersIn(starWord) >= starMin(starWord);
    const w = starred ? stem : typed;
    const chars = Array.from(w);
    const first = chars[0];
    const last = chars[chars.length - 1];
    if (first === undefined || last === undefined) continue;
    const edge = (c: string): boolean => IN_WORD.test(c) && !NO_SPACE_SCRIPT.test(c);
    const words = w.split(' ');
    const lead = edge(first) ? '(?<![\\p{L}\\p{N}\\p{M}])' : '';
    // "casino777": digits stuck to the end of a word long enough to be disguised. Not "level10" for "level1".
    const digits = isLong(words[words.length - 1]!) && !/\p{N}/u.test(last) ? '\\d*' : '';
    const trail = edge(last) && !starred ? `${digits}(?![\\p{L}\\p{N}\\p{M}])` : '';
    res.push({ re: new RegExp(lead + words.map(wordPattern).join(' ') + trail, 'gu'), exact: words, starredName: starred && starWord.startsWith('@'), disguised: words.map(isLong) });
  }
  compiled.set(list, res);
  return res;
}

/** A name someone is called by: "@king99". The at sign of "c@sino" or "$@lope" is a letter. */
const NAME = /(?<![\p{L}\p{N}\p{M}_$!|@])@[a-z0-9_]+/gu;

/**
 * Case-insensitive, whole word: `rat` catches `rat!` but not `congrats`, and `!fish` catches
 * `!fish 3`. `fish` also catches `fiiish` and `f1sh`, `viewbot*` all that starts with it.
 * In a name after an at sign, only the exact word, alone: "king" leaves `@king99`.
 * Compiled once per list, not per line.
 */
export function hasBlockedKeyword(text: string, settings: Settings): boolean {
  const patterns = keywordPatterns(settings.blockedKeywords);
  if (patterns.length === 0) return false;
  const plain = plainLetters(text);
  return (
    holdsKeyword(foldCase(plain), patterns) ||
    CAPITALS.some(({ letter, inCapitals, small }) => {
      const those = inCapitals.test(plain) ? patterns.filter((p) => p.exact.some((w) => w.includes(letter))) : [];
      return those.length > 0 && holdsKeyword(foldCase(small(plain)), those);
    })
  );
}

function holdsKeyword(t: string, patterns: KeywordPattern[]): boolean {
  const names = [...t.matchAll(NAME)].map((m) => ({ start: m.index, end: m.index + m[0].length }));
  return patterns.some(({ re, exact, starredName, disguised }) =>
    [...t.matchAll(re)].some((match) => {
      const words = match[0].split(' ');
      let end = match.index - 1;
      return words.every((word, i) => {
        const start = end + 1;
        end = start + word.length;
        const name = names.find((n) => start < n.end && end > n.start);
        if (name && (word !== exact[i] || start > name.start + 1)) return false;
        if (name && end < name.end && !(starredName && i === words.length - 1)) return false;
        return !disguised[i] || LETTER.test(word);
      });
    }),
  );
}

/**
 * What the popup sends the chat tab to ask how many recent lines the language
 * allowlist left; the answer is `{ count: number }`, 0 when none.
 */
export const LANG_BLOCKED_ASK = 'filter.langBlocked';

/** The popup asks the chat tab whether manual start is holding the channel back: `{ waiting: boolean }`. */
export const START_ASK = 'start.state';
/** The popup starts the open channel in that tab, as the bar does. */
export const START_SET = 'start.set';

/**
 * Whether the allowlist leaves a line in this language. A language nobody could name is not
 * outside the list: the line goes to the service, whose answer is asked the same question.
 */
export function shouldDropBySourceLang(detected: string | undefined, settings: Settings): string | undefined {
  if (settings.sourceLangAllowlist.length === 0 || !detected || detected === 'auto') return undefined;
  // By base language: the detector says "pt" and "zh" for lines of every variant.
  const said = baseLang(detected);
  return settings.sourceLangAllowlist.some((code) => baseLang(normalizeLang(code)) === said) ? undefined : 'lang_not_allowed';
}

/**
 * Whether the reader said they already read this language. The detector names one Portuguese for
 * both, so they count together; it tells the two Chinese scripts apart, and so do their readers.
 */
export function isReadLang(lang: string | undefined, settings: Settings): boolean {
  if (!lang) return false;
  const key = (code: string): string => (baseLang(code) === 'pt' ? 'pt' : normalizeLang(code));
  return settings.readLangs.some((code) => key(code) === key(lang));
}

const baseLang = (code: string): string => code.toLowerCase().split(/[-_]/)[0]!;

/**
 * A letter English does not write: an accented Latin letter or any other
 * script. franc calls short lines English often enough that the English skip
 * deleted foreign chat for English readers: on the chat corpora 10 of 1085
 * foreign lines, on Tatoeba 25, Italian "è troppo forte" among them. Half of
 * those carry such a letter (5 and 11), and no English line of either corpus
 * does, so the letter vetoes the skip at no cost to English chat.
 */
export function hasNonEnglishLetter(text: string): boolean {
  return /(?![A-Za-z])\p{L}/u.test(text);
}

/**
 * Same language as the target? Compares base languages so regional variants count
 * as a match (pt ≡ pt-BR, zh ≡ zh-TW): no point translating a message that's
 * already in the reader's language.
 */
export function isSameLanguageAsTarget(detected: string | undefined, target: string): boolean {
  if (!detected) return false;
  return baseLang(detected) === baseLang(target);
}

const HAN_LETTER = /[\p{Script=Han}\p{Script=Bopomofo}]/u;
const WRITES_HAN = new Set(['zh', 'yue', 'ja']);
const HAN_LETTERS = new RegExp(HAN_LETTER.source, 'gu');
const OTHER_WORDS = /(?:(?![\p{Script=Han}\p{Script=Bopomofo}\p{Script=Hiragana}\p{Script=Katakana}ー])\p{L})+/gu;

/** Written in Han: more of its characters than words in another script, so a quoted 哈哈 in a French line does not count. */
const writtenInHan = (text: string): boolean => (text.match(HAN_LETTERS)?.length ?? 0) > (text.match(OTHER_WORDS)?.length ?? 0);

/**
 * A verdict that the line contradicts is not evidence. Asked for much short traditional
 * Chinese, the engine names the first language of the browser instead: `en`, or `fr` on a
 * French one, where the line was then dropped as already readable (live, 2026-12-28). A line
 * with a letter English does not write cannot be English, and one written in Han cannot be in
 * a language that does not write Han (Korean does, beside Hangul). Returning undefined lets
 * the caller fall back to `auto`, which only lifts a deletion and never adds one.
 */
export function trustedVerdict(verdict: string | undefined, text: string): string | undefined {
  if (!verdict) return verdict;
  const said = baseLang(verdict);
  if (said === 'en' && hasNonEnglishLetter(text)) return undefined;
  if (writtenInHan(text) && !WRITES_HAN.has(said) && !(said === 'ko' && /\p{Script=Hangul}/u.test(text))) return undefined;
  return verdict;
}

/**
 * A few words in the channel's own alphabet that no detector names, and the engine picks a third
 * language: nearly always chat of the channel misread ("ja" on a German channel as Estonian,
 * "banida" on a Brazilian one as Hausa) and translated into something nobody wrote. Of 129 such
 * lines on French, Spanish, German and Portuguese channels, 8 were really foreign. English
 * channels hold every language: there, only a language outside our list is doubted.
 */
export function isDoubtfulVerdict(verdict: string, text: string, channelLang: string): boolean {
  const said = baseLang(verdict);
  const home = baseLang(channelLang);
  if (said === 'auto' || said === 'en' || said === home || text.trim().split(/\s+/).length > 3) return false;
  // Japanese by its own words: Google was asked in kana, and the channel's language would bring it back as typed.
  if (said === 'ja' && readsAsRomaji(text)) return false;
  if (home === 'en' && isSupportedLang(verdict)) return false;
  if (CYRILLIC.has(home)) return /^(\P{L}|\p{Script=Cyrillic})+$/u.test(text);
  return !NON_LATIN_TARGETS.has(home) && /^(\P{L}|\p{Script=Latin})+$/u.test(text);
}
const CYRILLIC = new Set(['ru', 'uk', 'bg']);

/** Case, accents, narrow or wide letters, spacing and stretched letters aside, the reader would read the same line twice. */
export function readsTheSame(translated: string, original: string): boolean {
  // Signs go first: NFKC would write ™ as the letters TM.
  const bare = (s: string) =>
    withoutAccents(s.replace(/\p{S}/gu, '').normalize('NFKC')).replace(/[^\p{L}\p{M}\p{N}]/gu, '').replace(/(\p{L})\1{2,}/gu, '$1');
  return /^[\s.…]*$/u.test(translated) || translated.trim() === original.trim() || (bare(translated) !== '' && bare(translated) === bare(original));
}

/** Gate 1: a confident local answer naming the reader's language ends the line before any request. */
export function skipOnHint(hint: string | undefined, target: string): boolean {
  return isSameLanguageAsTarget(hint, target);
}

/** Gate 2: the answer the engine sent back names the reader's language (only when the reader skips such lines). */
export function skipOnVerdict(verdict: string | undefined, target: string, ignoreEnglish: boolean): boolean {
  return isSameLanguageAsTarget(verdict, target) && ignoreEnglish;
}

// An emoji is often several characters: a keycap is a digit under a mark (1️⃣), and a joiner, a variation
// selector or invisible tags hold a composed one together (🏳️‍🌈, 🕵️‍♀️, the flag of England). Those left
// over, a line of them read as words: it went through language detection, then to the engine, on the budget.
const EMOJI_OR_SYMBOL =
  /[0-9]\uFE0F?\u20E3|[\p{Emoji_Presentation}\p{Extended_Pictographic}\p{P}\p{S}\s]|\u200D|\uFE0F|[\u{E0020}-\u{E007F}]/gu;

/**
 * Chat "noise" that should never be translated: emoji/symbol-only, laughter spam
 * (wwww, kkkk, jajaja, 草草草, lololol), single repeated character, digits/punct only.
 * Cheap to skip and avoids garbage translations like "WWWW" -> "wwww".
 */
import { isAmount, isLaughter, withoutFaces } from '~/shared/laughter';

/**
 * Une promenade sur une rangee du clavier, pas un mot.
 *
 * Le martelement est frequent et couteux : mesure sur quinze formes attestees,
 * dont le turc `askfhsjkd` et l'espagnol `asdasdasd`, ZERO n'etait ecarte. Les
 * quinze partaient au moteur, et trois en ressortaient avec une langue :
 * `asdasdasd` portugais, `zxcvbnm` espagnol, `hjkhjkhjk` neerlandais. Une langue
 * fausse sur un message qui n'en a aucune.
 *
 * Le critere est la proportion de paires de lettres voisines qui vivent sur la
 * MEME rangee du clavier. Le critere evident, l'absence de voyelles, a ete
 * mesure et jete : le tcheque a de vrais mots sans voyelle, `krk`, `prst`,
 * `smrt`, et un filtre qui les avale ecarte de la parole en silence.
 *
 * Seuils choisis sur mesure, pas au jugement. Contre quinze martelements et
 * quarante mots reels pris dans le pire cas, consonnes alignees des langues
 * slaves comprises : a 0,6 il reste deux faux positifs, `wzglad` et `jugada` ;
 * a partir de 0,65 il n'y en a plus aucun et les quinze sont pris. 0,7 laisse la
 * marge des deux cotes. Sous six lettres le signal ne veut rien dire, au-dessus
 * de sept on commence a rater `zxcvbnm`.
 *
 * Ce que ce critere ne pretend pas etre : universel. Les rangees sont celles de
 * QWERTY. Un martelement tape sur AZERTY tombe en grande partie dans les memes
 * lettres, la rangee du milieu ne differant que par ses extremites, mais ce
 * n'est pas mesure et le filtre ne s'applique qu'a un message d'un seul mot,
 * ou le doute coute le moins.
 */
const RANGEES_CLAVIER = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const MARTELEMENT_LONGUEUR_MIN = 6;
const MARTELEMENT_PROPORTION = 0.7;

export function isKeyboardSmash(text: string): boolean {
  const t = text.trim().toLowerCase();
  // Un seul mot : c'est ainsi que le martelement se tape, et restreindre la
  // regle a ce cas est ce qui garde une phrase reelle hors de portee.
  if (/\s/.test(t)) return false;
  const lettres = t.replace(/[^a-z]/g, '');
  if (lettres.length < MARTELEMENT_LONGUEUR_MIN) return false;
  if (lettres.length !== t.length) return false;

  // Un mot etire n'est pas un martelement, et il en porte pourtant la signature :
  // une lettre tenue vit forcement sur une seule rangee. Mesure : `siiiiiiii` et
  // `NOOOOOO` etaient pris a tort par la seule regle des rangees. Ce qui les
  // separe est le nombre de lettres differentes, six ou plus contre deux ou
  // trois, ou bien un GROUPE de lettres repete plutot qu'une lettre tenue :
  // `asdasdasd` est trois fois "asd", `holaaaaa` est "hola" plus un a tenu.
  // Le rire est teste avant celui-ci dans `isNoise`, donc `jajaja` et `wkwkwk`
  // n'arrivent jamais ici.
  const distinctes = new Set(lettres).size;
  // The middle row alone, Turkish "dksjdksjd": no word has six of its letters and no vowel, and with an a it takes two j and eight letters ("dajjal").
  if (/^[asdfghjkl]+$/.test(lettres)) {
    const count = (c: string): number => lettres.split(c).length - 1;
    if (distinctes >= 3 && count('a') === 0) return true;
    if (lettres.length >= 8 && distinctes >= 4 && count('j') >= 2 && count('a') / lettres.length <= 0.4) return true;
  }
  const groupeRepete = /^(.{2,4})\1{2,}$/.test(lettres);
  if (distinctes < 6 && !groupeRepete) return false;

  let memeRangee = 0;
  let voisines = 0;
  for (let i = 0; i < lettres.length - 1; i++) {
    const a = RANGEES_CLAVIER.findIndex((r) => r.includes(lettres[i]!));
    const b = RANGEES_CLAVIER.findIndex((r) => r.includes(lettres[i + 1]!));
    if (a >= 0 && a === b) {
      memeRangee++;
      const r = RANGEES_CLAVIER[a]!;
      if (Math.abs(r.indexOf(lettres[i]!) - r.indexOf(lettres[i + 1]!)) === 1) voisines++;
    }
  }
  if (memeRangee / (lettres.length - 1) < MARTELEMENT_PROPORTION) return false;

  // La rangee seule ne suffit pas : celle du haut porte e, u, i, o, y, assez
  // pour ecrire des mots. Mesure le 2026-10-17 sur les 27 297 mots Tatoeba du
  // banc (langCorpus.ts) : 62 vrais mots passaient pour du martelement, dont
  // `quiero`, `porque`, `primeiro`, `europa`, `airport`, et sur le vrai chat
  // `portugal`, `inshallah`, `DENTROOOOO`. Un message fait de ce seul mot etait
  // jete comme du bruit.
  //
  // Ce qui les separe, mesure contre 17 martelements attestes et ces 68 mots :
  // un martelement a peu de voyelles (moins d'un quart, allongements aplatis
  // pour que `predictionnnnn` ne soit pas dilue), ou bien en a un peu plus mais
  // repete un groupe de trois lettres (`dksaj...dksaj`), ou bien suit les touches
  // voisines (`qwertyuiop`). 17 sur 17 gardes, 0 mot sur 68 avale. Les mots
  // nordiques a 25 pour cent de voyelles (`skjorter`, `triskart`) ne repetent
  // aucun groupe, c'est ce qui les sauve. Seuils regles sur ces jeux memes :
  // un nouveau faux positif se corrige en l'ajoutant aux temoins du test.
  if (groupeRepete || voisines / (lettres.length - 1) >= 0.8) return true;
  const plat = lettres.replace(/(.)\1+/g, '$1');
  const voyelles = (plat.match(/[aeiou]/g) ?? []).length / plat.length;
  return voyelles < 0.25 || (voyelles < 0.3 && /(...).*\1/.test(lettres));
}

/**
 * A Han character or a Hangul syllable is a word, and a one-word answer is the
 * commonest reply in East Asian chat: 好, 对, 是, 네, 헐, and doubled, 对对对, 好好,
 * 네네, 嗯嗯. The repeated-character rule below took every one of them as noise.
 * Hangul jamo (ㅋ ㅎ ㅠ ㅜ ㅇ) are letters, not syllables, so they stay noise, and so
 * do the few syllables that are laughter on their own.
 */
const SYLLABE_QUI_EST_UN_MOT = /^[\p{Script=Han}가-힣]$/u;
// Laughter and crying written with one syllable: 呜呜呜 slipped through the first
// version of the exemption on a fresh set and is why the crying marks are here.
const SYLLABES_DE_RIRE = new Set(['草', '哈', '呵', '笑', '艹', '呜', '嗚', '嘻', '嘿']);

/**
 * Length as the minimum-length setting means it: a Han, kana or Hangul
 * character counts as two, the width convention for those scripts, so 好
 * passes the default of 2 and a reader who set 5 still skips 你好.
 * shortcut: a width rule, not a measured one; revisit with a real capture.
 */
export function chatLength(text: string): number {
  // UTF-16 length as before, so an emoji still counts two and is skipped as noise
  // rather than as too short; one more for each Han, kana or Hangul character.
  return text.length + (text.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}가-힣]/gu)?.length ?? 0);
}

/** Korean tears, and faces drawn with three letters: ㅇㅅㅇ, ㅠㅁㅠ. */
const JAMO_FACE = /^(?:[ㅠㅜ]+|([ㅇㅎㅍㅠㅜㅡ])[ㅅㅁㅂㅗㅡ]\1)$/;

/** A number with its sign or its unit, read the same in every language: x2, 1.5x, 200k, 1080p60, +100, $20. */
const AMOUNT = /^[+~≈x×$€£]?\s?\d[\d\s.,]*(?:[kx×%$€£+]|p\d*)?[\s!?.]*$/iu;

export function isNoise(text: string): boolean {
  const t = withoutFaces(text).trim();
  if (!t) return true;

  // strip emoji/symbols/punct/space: if nothing meaningful remains, it's noise
  const stripped = t.replace(EMOJI_OR_SYMBOL, '');
  if (stripped.length === 0) return true;

  const lower = stripped.toLowerCase();
  // single character repeated (wwww, ーーー, 草草草, !!!), unless that character
  // is a word on its own
  const first = [...lower][0] ?? '';
  const isWord = SYLLABE_QUI_EST_UN_MOT.test(first) && !SYLLABES_DE_RIRE.has(first);
  if (/^(.)\1*$/u.test(lower) && !isWord) return true;
  // Le rire vit dans `~/shared/laughter`, une table par langue avec ses
  // sources, plutot qu'une alternation grossie a la main ici. Elle sert deux
  // fois : reconnaitre un message qui n'est que du rire, et dire de quelle
  // langue une forme releve quand elle en marque une.
  if (isLaughter(lower, lower !== t.toLowerCase()) || JAMO_FACE.test(lower)) return true;
  // Two kinds side by side, "mdr xd": the test above reads the line without its spaces.
  // A hyphen or a smile inside a laugh does not cut it: "хе-хе", "ахаха)0".
  if (t.replace(/(?<=\S)[-)]+(?=\S)/g, '').replace(EMOJI_OR_SYMBOL, ' ').trim().split(/\s+/).every((w) => isLaughter(w))) return true;
  // Sur le texte ORIGINAL, pas sur `lower` : le filtrage ci-dessus retire les
  // espaces, et le martelement se reconnait a ce qu'il est d'un seul mot. Passe
  // la version sans espaces, "hahaha ha que risa" devient un mot de quinze
  // lettres majoritairement sur la rangee du milieu, donc du martelement.
  if (isKeyboardSmash(t)) return true;
  // digits / punctuation only, scores and ratings included (3:1, 8/10)
  if (/^[\d\s.,:/!?'"()-]+$/u.test(t)) return true;
  if (AMOUNT.test(t)) return true;
  // the o7 salute and match formats (1v5, 2v2), alone or repeated
  if (/^(?:o7|\d+v\d+)(?:\s+(?:o7|\d+v\d+))*$/iu.test(t)) return true;

  return false;
}

/** A link a chatter typed, with or without a scheme: never a word to flatten. */
const LIEN = /^(?:https?:\/\/|www\.)|\.[a-z]{2,}(?:\/|$)/i;

/**
 * "No", as people shout it in the languages the extension reads. In Spanish, Portuguese, Polish or
 * Romanian it is also the "not" of a sentence. Spelled as flattening leaves it: "neeee" gives "ne".
 * One list for every language, since nobody can name the language of most short lines. "nuuuu" is also
 * the Swedish "now": such a line is not asked again, which costs less than an answer that says the opposite.
 */
const NEGATIONS = new Set(
  (
    'no non nan não nao nu nein nee ne nö nej nei ei nie nē nem hayır hayir yok ' +
    'tidak nggak enggak gak ga jangan hindi huwag wag không khong nahi nahin ' +
    'не нет ні όχι οχι μη لا نه לא 노'
  ).split(' '),
);
/** Small cries that come before a shouted "no" and leave it at the head of the line. */
const CRIES = new Set('omg oh o ah a ay uh ugh uf ufa ai ой о а آه اوه'.split(' '));
/** English set phrases, where the "no" is part of what is said: "nooo way", "nooo problem". */
const AFTER_NO = new Set(['way', 'problem', 'idea', 'doubt', 'chance', 'thanks']);
/** Punctuation that ends a clause: the "no" before it does not negate what follows. */
const CLAUSE_END = /[.,!?…;:~)。，！？、،؛؟\u2013\u2014-]/;
/**
 * Three or more of the same letter is not a word in any language we target. A Chinese shout is glued
 * to its sentence, and stays: 不不不我断网了 (no! I lost the connection) is not 不我断网了.
 */
const STRETCHED = /(?!([不别別没沒唔])\1{2,}(?!\1)\p{Script=Han})(\p{L})\2{2,}/gu;

const hasStretch = (tok: string): boolean => /(\p{L})\1{2}/u.test(tok);
const endsClause = (tok: string): boolean => CLAUSE_END.test(/\P{L}*$/u.exec(tok)![0]);
/** The word in a token, flattened, in small letters. Empty for an emoji, a mark or the `⟦1⟧` of a name. */
const flatWord = (tok: string): string =>
  tok.normalize('NFC').replace(STRETCHED, '$2').toLowerCase().replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '');
const isShoutedNo = (tok: string): boolean => hasStretch(tok) && NEGATIONS.has(flatWord(tok));

/** Whether a sentence follows with nothing in between, so that a flat "no" would negate it. */
function runsIntoSentence(shout: string, after: string[]): boolean {
  if (endsClause(shout)) return false;
  const no = flatWord(shout);
  for (const tok of after) {
    const word = flatWord(tok);
    const passes = !word || tok.startsWith('@') || isLaughter(tok) || isShoutedNo(tok);
    // The same "no" typed after the shout already negates the sentence: nothing left to turn around.
    // The same one only: in Portuguese "no" after "nãooo" is "in the".
    if (!passes) return word !== no && !(no === 'no' && AFTER_NO.has(word));
    if (endsClause(tok)) return false;
  }
  return false;
}

/** The places of the shouted "no"s, at the head of a line or a clause, that flattening would make a negation. */
function shoutsToKeep(toks: string[]): Set<number> {
  const keep = new Set<number>();
  let head = true;
  toks.forEach((tok, i) => {
    if (head && isShoutedNo(tok) && runsIntoSentence(tok, toks.slice(i + 1))) keep.add(i);
    const word = flatWord(tok);
    const silent = !word || tok.startsWith('@') || isLaughter(tok) || hasStretch(tok) || NEGATIONS.has(word) || CRIES.has(word);
    head = endsClause(tok) || (head && silent);
  });
  return keep;
}

/**
 * Flatten stretched characters, for a second attempt at a line the engine refused.
 *
 * NOT used as a preprocessing step, and that is the whole point. Measured against
 * Google on real chat: it already handles some stretching well, "sooo goood" comes
 * back as "tellement bon", and flattening first turns that into "alors mon Dieu".
 * Normalising every line trades one failure for another.
 *
 * What it does rescue is the lines the engine hands straight back untranslated:
 * "BINNNNNNNGOOOOOOO" and "muuuuy biennnn" return unchanged, and flattened they
 * become "BINGO" and "très bien". So this runs only after that has happened, where
 * it cannot make anything worse than the nothing already obtained.
 *
 * Repeats only. An isolated Japanese prolongation is deliberately left alone: it
 * carries meaning, and stripping it turns コーヒー into コヒ, ラーメン into ラメン and
 * スーパー into スパ. Elongation of the おーわーりー kind is therefore not handled,
 * because no rule tested here separates it from a real word without a dictionary.
 *
 * Laughter and links are left whole. Flattened, `kkkkk mano` became `k mano`,
 * `ㅋㅋㅋ 진짜` became `ㅋ 진짜` and `www.youtube.com` became `w.youtube.com`: the
 * retry asked the engine about text nobody typed.
 *
 * So is a "no" shouted at the head of a sentence. "nooo se me ha cortado el wifi" says the wifi went
 * down, "no se me ha cortado el wifi" that it did not. The other words of the line still flatten, and
 * when there are none the line is not asked again.
 */
export function normalizeElongation(text: string): string {
  const parts = text.trim().split(/(\s+)/);
  const keep = shoutsToKeep(parts.filter((_, i) => i % 2 === 0));
  return parts
    .map((tok, i) =>
      isLaughter(tok) || LIEN.test(tok) || (i % 2 === 0 && keep.has(i / 2))
        ? tok
        : tok
            .replace(STRETCHED, '$2')
            // Repeated prolongation marks; a single one is left in place.
            .replace(/ー{2,}/gu, 'ー')
            .replace(/([!?！？])\1{2,}/gu, '$1$1'),
    )
    .join('')
    .trim();
}

// ── What is worth paying to translate inside a line ─────────────────────────
//
// Measured on 15,155 live Kick lines in 31 languages (test/e2e/capture-chat.mjs),
// after every filter above had run: a phrase pasted over and over in one message
// was 4.3 percent of all the characters sent to the engine, laughter or emoji at
// either end of a real sentence 1.7, bare bot commands 0.5, emoji runs 0.2. The
// original line stays on screen untouched; only what goes to the engine shrinks.

const EMO = String.raw`\p{Extended_Pictographic}(?:\p{Emoji_Modifier}|\uFE0F|\u200D\p{Extended_Pictographic})*`;
const EMOJI_RUN = new RegExp(String.raw`(${EMO})(?:\s*${EMO})+`, 'gu');
const EMOJI_ONLY = new RegExp(`^(?:${EMO})+$`, 'u');
const EMOJI_EDGE = new RegExp(String.raw`^(?:${EMO}|\s)+|(?:${EMO}|\s)+$`, 'gu');

/** "SEM TP SEM TP SEM TP SEM T" -> "SEM TP": three copies or more, a cut-off last one allowed. */
function collapseRepeat(t: string): string {
  // "FUGA FUGA FUGAAAAAA FUGAA FUGA": the stretched copies are not equal, so the
  // pattern below misses them. Same word once flattened, three times or more.
  const toks = t.split(/\s+/);
  const flat = (w: string): string => w.toLowerCase().replace(/(\p{L})\1+/gu, '$1');
  if (toks.length >= 3 && toks[0]!.length >= 3 && toks.every((w) => flat(w) === flat(toks[0]!))) return toks[0]!;
  // The copy has to end on a word boundary, or "Oye hoye hoye hoye" repeats
  // "oye h" and collapses to "Oye h". Scripts written without spaces have no
  // such boundary, so there any character ends a copy.
  const m = t.match(
    /^(.{2,}?(?:(?<=\P{L})|(?=\P{L}|$)|(?<=[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}])))(?:\s*\1){2,}\s*(.*)$/isu,
  );
  // Three characters minimum: "jajaja" -> "ja" would turn laughter into the
  // German for yes, and "lalala" -> "la" into an article.
  if (!m || !/\p{L}/u.test(m[1]!) || m[1]!.trim().length < 3) return t;
  return m[1]!.toLowerCase().startsWith(m[2]!.toLowerCase()) ? m[1]!.trim() : t;
}

/** Laughs that are names too: League of Legends, the BoardGameGeek site, a brand of drinks. At the edge of a sentence they stay. */
const LAUGH_AND_NAME = /^(?:лол|бгг|вахаха|哇哈哈)$/i;

/**
 * Laughter, keyboard smash or emoji at either end of a line with real words in
 * it. Punctuation stays (`????` and `))` carry meaning), so do digits (`10 ضغط`),
 * and so does a line that is nothing but noise: isNoise owns that one.
 */
function trimEdgeNoise(t: string, keepJaja: boolean): string {
  const toks = t.split(/\s+/);
  const noise = (w: string): boolean => {
    const core = w.replace(/^\p{P}+|\p{P}+$/gu, '');
    // No isKeyboardSmash here: it calls "equipo" a smash (every letter on the
    // top row), and at the edge of a sentence that deletes a real word.
    return core.length >= 2 && ((isLaughter(core) && !isAmount(core, t) && !(keepJaja && /^jaja$/i.test(core)) && !LAUGH_AND_NAME.test(core)) || EMOJI_ONLY.test(core));
  };
  let a = 0;
  let b = toks.length - 1;
  while (a <= b && noise(toks[a]!)) a++;
  while (b >= a && noise(toks[b]!)) b--;
  if (a > b) return t;
  // Rejoined only when something was cut: a clean line keeps its own spaces,
  // the French no-break space before "?" and the ideographic one included.
  const words = a === 0 && b === toks.length - 1 ? t : toks.slice(a, b + 1).join(' ');
  // Emoji glued to a word ("GATA ONLY🔥") is not a token of its own.
  const kept = words.replace(EMOJI_EDGE, '');
  return /\p{L}/u.test(kept) ? kept : words;
}

/**
 * A long line that is mostly the same few words over again, copies that are
 * not equal: "yo quiero remiix yo quiero yo quiero remiix...", "CON TOS
 * VOY CONTOSVOY CON TOSVOY...". It goes out as its distinct words, in order.
 *
 * Only when two words in three or more are repeats, over eight words or more.
 * Measured: at that floor the 8 lines touched in the 15,155-line capture are all
 * spam (0.34 percent of the characters sent), and no Tatoeba sentence is. At
 * half instead of a third it starts dropping the second "nie" of a Polish
 * sentence, which turns its meaning around.
 */
function dedupeWords(t: string): string {
  const toks = t.split(/\s+/).filter(Boolean);
  if (toks.length < 8) return t;
  const seen = new Set<string>();
  const keep: string[] = [];
  for (const w of toks) {
    const k = w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '').replace(/(.)\1+/gu, '$1');
    if (!k || seen.has(k)) continue;
    seen.add(k);
    keep.push(w);
  }
  return keep.length / toks.length <= 0.35 ? keep.join(' ') : t;
}

const BYPASS_SUFFIX = new RegExp(String.raw`^(.*\p{L}.*?(?:${EMO}))\s+(\p{L}+)$`, 'u');
const HAS_EMOJI = /\p{Extended_Pictographic}/u;
/** A word where one sign is a syllable or an idea: 네 (yes), 神, はいはい. Not one kana, nor the same sign three times. */
const SYLLABLE_WORD = /^(?!(.)\1{2,}$)(?:[\p{Script=Han}\uAC00-\uD7A3]+|[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]{2,})$/u;

/**
 * "fala pro salve kosky krlh 👺 qqqq", then "👺 q", "👺 qaqa", "👺 aaaa": the
 * same line resent with junk after an emoji to get past Kick's duplicate check.
 * Every variant is a different text, so each one missed the cache and was paid
 * for: 14 of 148 lines sent on a live Brazilian channel (2026-10-17).
 *
 * Only the last word after the last emoji, and only junk: at most two different
 * letters, one letter or three and more. Two-letter words ("no", "si", "ok")
 * and real words ("te amo ❤️ mucho") stay, and so does a word of one or two syllables ("진짜? 😂 네").
 */
function trimBypassSuffix(t: string): string {
  // The pattern backtracks quadratically on a long line without an emoji, and
  // needs one to match at all.
  if (!HAS_EMOJI.test(t)) return t;
  const m = t.match(BYPASS_SUFFIX);
  if (!m) return t;
  const junk = m[2]!;
  const ok = new Set(junk.toLowerCase()).size <= 2 && (junk.length === 1 || junk.length >= 3) && !SYLLABLE_WORD.test(junk);
  return ok ? m[1]!.trim() : t;
}

/** Where "jaja" is a word: Polish "ale jaja" (how funny), German and Dutch "jaja" (yeah yeah). A laugh in Spanish. */
export const JAJA_IS_A_WORD = new Set(['pl', 'de', 'nl']);

/** The part of a chat line sent to the engine. Bare commands are the caller's to skip. The language is read without its "jaja". */
export function trimForEngine(text: string, keepJaja = false): string {
  // A line that is all noise is isNoise's to skip whole; trimming it first could
  // leave a fragment that no longer looks like noise.
  if (isNoise(text)) return text.trim();
  let t = withoutFaces(text.trim().replace(COMMAND, '').trim());
  t = t.replace(EMOJI_RUN, '$1');
  t = dedupeWords(collapseRepeat(trimBypassSuffix(t)));
  return trimEdgeNoise(t, keepJaja);
}

/** Chinese characters and nothing a detector can go by: the stream alone suggests a language (sourceHintForStream). */
export const HAN_ONLY = /^(?=[^]*\p{Script=Han}|[^s]*$)(?:[\p{Script=Han}\s0-9\p{P}]|streamer)+$/u;

/**
 * `skipOnVerdict`, with the stream deciding what the line alone cannot. A Han-only line that no character
 * rule named has nothing but the engine's verdict to go on, and the engine mixes Japanese and Chinese up
 * on such lines, so the verdict skips it only when its family is the family of the stream. Every other
 * line is decided exactly as before.
 */
export function skipOnVerdictForStream(
  verdict: string | undefined,
  target: string,
  ignoreEnglish: boolean,
  text: string,
  hint: string | undefined,
  prior: Family | undefined,
  cantonese = false,
): boolean {
  if (!skipOnVerdict(verdict, target, ignoreEnglish)) return false;
  if (hint !== undefined || !HAN_ONLY.test(text)) return true;
  // A Cantonese stream: a Han-only line the engine calls Chinese is probably Cantonese, so it is not the reader's own.
  if (cantonese && familyOf(verdict) === 'zh') return false;
  const family = familyOf(verdict);
  return family !== undefined && family === prior;
}

/**
 * `skipOnHint`, with one veto from the stream. A Han-only line that the character lists name Chinese, in a
 * channel whose prior is Japanese, is most often a Japanese line sharing the lists' characters (1.3 percent of
 * the Han-only Japanese lines), so it is not skipped as already in the reader's language: it goes to the
 * service. The other direction (a line named Japanese in a Chinese channel) is not vetoed: replayed on
 * collected chat the prior was missing for most of those lines, so the veto did not hold.
 */
export function skipOnHintForStream(
  hint: string | undefined,
  target: string,
  text: string,
  prior: Family | undefined,
  cantonese = false,
): boolean {
  if (!skipOnHint(hint, target)) return false;
  // A Cantonese stream: a Han-only line named Traditional is probably written Cantonese, which a Traditional reader still needs.
  if (cantonese && hint === 'zh-tw' && HAN_ONLY.test(text)) return false;
  if (prior === 'ja' && familyOf(hint) === 'zh' && HAN_ONLY.test(text)) return false;
  return true;
}

/**
 * The source language to send for a line. A sure answer wins. A Han-only line that no rule named has only the
 * service's own detection otherwise, and it mixes Japanese and Chinese up; the family of the stream is the better
 * guess (right for 93 to 100 percent of the lines checked by hand), so it is sent as the source when it exists.
 */
export function sourceHintForStream(
  hint: string | undefined,
  text: string,
  prior: Family | undefined,
  cantonese = false,
): string | undefined {
  if (cantonese && hint === 'zh-tw' && HAN_ONLY.test(text)) return 'yue';
  if (hint !== undefined) return hint;
  if (prior === undefined || !HAN_ONLY.test(text)) return undefined;
  // A Chinese visitor of a Japanese stream: asked as Japanese, 加油 was "Added oil", or handed back as typed.
  return prior === 'ja' && saysChineseWords(text) ? 'zh' : prior;
}

