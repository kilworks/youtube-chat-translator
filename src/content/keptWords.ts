import { GLUED, linkMark } from '~/shared/links';

/**
 * Words of the chat that are not to be translated: the name of someone already seen in this
 * chat, typed without its @, and the name of the game being played. They travel as a link
 * does, a mark in the sentence that comes back as typed, so "gg Bob_99" never reaches the
 * reader as somebody else, nor "Among Us" as "Parmi nous".
 *
 * In doubt, the word is translated: a damaged sentence costs more than a name translated. A
 * name is kept only when it cannot be a word (`Bob_99`, `xQc`, `Zer0`, not `3rd` nor `100k`), a game
 * in any case when its title holds such a word (`Counter-Strike 2`), otherwise only typed with its
 * capitals: several words as named ("Among Us", not "among us"; "Don't Starve", not "don't starve"),
 * one word inside its sentence ("I love Rust", not "rust", "Rust is" nor "nice. Rust is"), and never in a line
 * where capitals say nothing (all in capitals, or German, where every noun has one). Glued to Japanese,
 * Chinese, Korean or Thai, the change of script is the edge of the word.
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
  private game: RegExp | undefined;
  /** A game of one plain word: kept only typed with its capital, inside the sentence. */
  private gameWord: string | undefined;

  /** The chat changed: the names seen in the last one, and its game, are not this one's. */
  private on(chat: string): void {
    if (chat === this.chat) return;
    this.chat = chat;
    this.authors.clear();
    this.game = undefined;
    this.gameWord = undefined;
  }

  /** Someone wrote in `chat`. The chat rows give the name in small letters: its shape is judged as typed in a line. */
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
    this.game = undefined;
    this.gameWord = undefined;
    const typed = name?.trim().replace(/\s+/g, ' ') ?? '';
    if (!typed || NOT_GAMES.has(typed.toLowerCase())) return;
    const words = typed.split(' ');
    if (words.length === 1 && !looksLikeName(typed) && !/[^\p{L}]/u.test(typed)) {
      if (/^\p{Lu}/u.test(typed) && typed.length >= 3) this.gameWord = typed;
      return;
    }
    // A title of ordinary words is kept only with its capitals: "there is a traitor among us", "don't starve
    // yourself" and "he has 7 days to die" are sentences. In any case only with a word that is none (Counter-Strike, CS2).
    const named = words.some((w) => looksLikeName(w.replace(/[^\p{L}\p{N}_]+/gu, '')) || /\p{L}[^\p{L}\p{N}'’\s]+\p{L}/u.test(w));
    // Its edges: a letter beside it joins it, unless one of them is of a script written without spaces.
    const lead = GLUED_ONE.test(typed) ? String.raw`[\p{L}\p{N}_]` : JOINS;
    const trail = GLUED_ONE.test([...typed].pop()!) ? String.raw`[\p{L}\p{N}_]` : JOINS;
    this.game = new RegExp(String.raw`(?<!${lead}|\uE000)${words.map(escape).join(String.raw`\s+`)}(?!${trail})`, named ? 'giu' : 'gu');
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
    let out = this.game ? text.replace(this.game, (m) => mark(m)) : text;
    if (this.authors.size === 0 && !this.gameWord) return { text: out, links: all };
    // Capitals say nothing in a line of capitals, nor where other words of the sentence have theirs (German).
    const plainGame = this.gameWord !== undefined && /\p{Ll}/u.test(out) && !this.capitalsElsewhere(out);
    out = out.replace(WORD, (word, at: number, whole: string) => {
      // The letters of a mark, and a word glued to a mark, are not words of the sentence.
      if (/[\uE000\uE001]/.test(whole[at - 1] ?? '') || whole[at + word.length] === '\uE001') return word;
      // As typed it must not be a word either: "xqc" in small letters may be anything.
      if (this.authors.has(word.toLowerCase()) && looksLikeName(word)) return mark(word);
      if (plainGame && word === this.gameWord && inSentence(whole.slice(0, at))) return mark(word);
      return word;
    });
    return { text: out, links: all };
  }

  /** Whether a word of `text` other than the game, inside its sentence, starts with a capital and goes on in small letters. */
  private capitalsElsewhere(text: string): boolean {
    for (const m of text.matchAll(WORD)) {
      const word = m[0];
      if (word === this.gameWord || !/^\p{Lu}\p{Ll}/u.test(word)) continue;
      if (this.authors.has(word.toLowerCase()) && looksLikeName(word)) continue;
      if (/[\uE000\uE001]/.test(text[m.index - 1] ?? '')) continue;
      if (inSentence(text.slice(0, m.index))) return true;
    }
    return false;
  }
}
