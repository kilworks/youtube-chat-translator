import { describe, expect, it } from 'vitest';
import { linkMark } from '~/shared/links';
import { KeptWords } from './keptWords';

const kept = (setup: (k: KeptWords) => void, text: string, links: string[] = []) => {
  const k = new KeptWords();
  setup(k);
  return k.keep('chat', text, links);
};

describe('the name of someone seen in this chat, without its @', () => {
  it('is kept when it cannot be a word', () => {
    const out = kept((k) => { k.noteAuthor('chat', 'Bob_99'); k.noteAuthor('chat', 'xQc'); }, 'gg bob_99 and xQc, well played');
    expect(out.text).toBe(`gg ${linkMark(0)} and ${linkMark(1)}, well played`);
    expect(out.links).toEqual(['bob_99', 'xQc']);
  });

  it('is translated when it is a word, or typed as one', () => {
    for (const name of ['pepper', 'Gato', 'ok']) expect(kept((k) => k.noteAuthor('chat', name), `i like ${name.toLowerCase()} a lot`).links).toEqual([]);
    expect(kept((k) => k.noteAuthor('chat', 'xQc'), 'xqc is here').links).toEqual([]);
  });

  it('is no word in capitals, which shouted lines are full of', () => {
    expect(kept((k) => k.noteAuthor('chat', 'LMAO'), 'LMAO he fell off the map').links).toEqual([]);
    expect(kept((k) => k.noteAuthor('chat', 'WHAT'), 'WHAT ARE YOU DOING').links).toEqual([]);
    expect(kept((k) => k.noteAuthor('chat', 'KING_99'), 'gg KING_99').links).toEqual(['KING_99']);
  });

  it('is no number with its unit', () => {
    for (const name of ['3rd', '100k', '10min']) expect(kept((k) => k.noteAuthor('chat', name), `the ${name} one`).links, name).toEqual([]);
  });

  it('is remembered whatever the case it was read in, and judged as typed in the line', () => {
    // The chat rows give the author in small letters: the shape is the one typed in the line.
    expect(kept((k) => k.noteAuthor('chat', 'bobthebuilder'), 'gg BobTheBuilder that was clean').links).toEqual(['BobTheBuilder']);
    expect(kept((k) => k.noteAuthor('chat', 'bobthebuilder'), 'gg bobthebuilder that was clean').links).toEqual([]);
    for (const name of ['3rd', '100k']) expect(kept((k) => k.noteAuthor('chat', name), `the ${name} one`).links, name).toEqual([]);
  });

  it('is kept glued to Japanese, Chinese, Korean or Thai', () => {
    expect(kept((k) => k.noteAuthor('chat', 'bob_99'), 'bob_99さんこんにちは').links).toEqual(['bob_99']);
    expect(kept((k) => k.noteAuthor('chat', 'bob_99'), '안녕bob_99').links).toEqual(['bob_99']);
  });

  it('is someone of this chat only', () => {
    const k = new KeptWords();
    k.noteAuthor('one', 'Bob_99');
    expect(k.keep('two', 'gg Bob_99', []).links).toEqual([]);
  });

  it('takes the next mark after the links, and the same one twice', () => {
    const out = kept((k) => k.noteAuthor('chat', 'Zer0'), `see ${linkMark(0)} Zer0 zer0`, ['x.com/a']);
    expect(out.text).toBe(`see ${linkMark(0)} ${linkMark(1)} ${linkMark(2)}`);
    expect(out.links).toEqual(['x.com/a', 'Zer0', 'zer0']);
  });

  it('leaves the letters of a mark alone', () => {
    expect(kept((k) => k.noteAuthor('chat', 'KTURLC'), `see ${linkMark(0)}`, ['x.com/a']).text).toBe(`see ${linkMark(0)}`);
  });
});

describe('the name of the game being played', () => {
  it('is kept with its capitals when it has several words, and in any case with a digit or a sign', () => {
    const out = kept((k) => k.setGame('chat', 'Among Us'), 'who wants to play Among Us later');
    expect(out.text).toBe(`who wants to play ${linkMark(0)} later`);
    expect(out.links).toEqual(['Among Us']);
    expect(kept((k) => k.setGame('chat', 'Among Us'), 'there is a traitor among us').links).toEqual([]);
    expect(kept((k) => k.setGame('chat', 'It Takes Two'), 'honestly it takes two hours').links).toEqual([]);
    expect(kept((k) => k.setGame('chat', 'Counter-Strike 2'), 'counter-strike 2 tonight').links).toEqual(['counter-strike 2']);
  });

  it('is a title of ordinary words only with its capitals, an apostrophe or a number notwithstanding', () => {
    expect(kept((k) => k.setGame('chat', "Don't Starve"), "don't starve yourself").links).toEqual([]);
    expect(kept((k) => k.setGame('chat', '7 Days to Die'), 'he has 7 days to die').links).toEqual([]);
    expect(kept((k) => k.setGame('chat', '7 Days to Die'), 'back to 7 Days to Die').links).toEqual(['7 Days to Die']);
  });

  it('is one word kept only inside its sentence, after a full stop or a link too', () => {
    const game = (k: KeptWords) => k.setGame('chat', 'Control');
    expect(kept(game, 'nice. Control the left side').links).toEqual([]);
    expect(kept(game, `${linkMark(0)} Control yourself`, ['x.com/a']).links).toEqual(['x.com/a']);
    expect(kept(game, 'I replay Control every year').links).toEqual(['Control']);
  });

  it('is the game of this chat only', () => {
    const k = new KeptWords();
    k.setGame('one', 'Among Us');
    expect(k.keep('two', 'play Among Us', []).links).toEqual([]);
  });

  it('is kept as one plain word only with its capital, inside the sentence', () => {
    const game = (k: KeptWords) => k.setGame('chat', 'Rust');
    expect(kept(game, 'I love Rust so much').links).toEqual(['Rust']);
    expect(kept(game, 'the rust on my car').links).toEqual([]);
    expect(kept(game, 'Rust is hard').links).toEqual([]);
  });

  it('is kept glued to Japanese, Chinese, Korean or Thai', () => {
    expect(kept((k) => k.setGame('chat', 'Among Us'), '今日はAmong Usをやる').links).toEqual(['Among Us']);
    expect(kept((k) => k.setGame('chat', 'Control'), '今日はControlをやる').links).toEqual(['Control']);
  });

  it('is no plain word in a line of capitals, nor in a line where other nouns have theirs', () => {
    expect(kept((k) => k.setGame('chat', 'UNO'), 'NO ME QUEDA NI UNO').links).toEqual([]);
    expect(kept((k) => k.setGame('chat', 'Control'), 'ich hab heute Control mit Freunden gespielt').links).toEqual([]);
    expect(kept((k) => k.setGame('chat', 'UNO'), 'who wants UNO later').links).toEqual(['UNO']);
  });

  it('is no game for a category of words', () => {
    expect(kept((k) => k.setGame('chat', 'Just Chatting'), 'just chatting today').links).toEqual([]);
    expect(kept((k) => k.setGame('chat', 'DJs'), 'the djs tonight are great').links).toEqual([]);
  });
});
