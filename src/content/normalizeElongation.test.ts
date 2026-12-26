import { describe, expect, it } from 'vitest';
import { normalizeElongation } from './filters';

/**
 * Flattening is a rescue, not a preprocessing step, and these tests pin the reason.
 *
 * Measured against Google on real chat: it already handles some stretching well.
 * "sooo goood" comes back as "tellement bon", and flattening it first produces
 * "alors mon Dieu". So the pipeline only reaches for this after the engine has
 * returned a line unchanged, where there is nothing left to spoil.
 *
 * The other half is what this function must refuse to touch. An isolated Japanese
 * prolongation carries meaning, and an earlier version of this rule stripped it:
 * it turned コーヒー into コヒ, ラーメン into ラメン and スーパー into スパ. Four real
 * words out of four tested, which is why the rule handles repeats only.
 */
describe('normalizeElongation', () => {
  it('flattens the lines an engine hands straight back', () => {
    expect(normalizeElongation('BINNNNNNNGOOOOOOO')).toBe('BINGO');
    expect(normalizeElongation('muuuuy biennnn')).toBe('muy bien');
    expect(normalizeElongation('ESCAPARE BULDYYYYY')).toBe('ESCAPARE BULDY');
  });

  it('leaves real Japanese words alone', () => {
    // The regression that killed the first version of this rule.
    for (const word of ['コーヒー', 'ラーメン', 'スーパー', 'コーヒーメーカー']) {
      expect(normalizeElongation(word), `${word} must survive untouched`).toBe(word);
    }
  });

  it('collapses only repeated prolongation marks', () => {
    expect(normalizeElongation('おわりーーー')).toBe('おわりー');
  });

  it('leaves legitimate doubled letters alone', () => {
    // Two is a word, three is stretching. The boundary is the whole rule.
    for (const word of ['cool', 'schnell', 'goed', 'meeting']) {
      expect(normalizeElongation(word), `${word} must survive untouched`).toBe(word);
    }
  });

  it('changes nothing when there is nothing stretched', () => {
    // The pipeline compares the result against the input to decide whether a
    // retry is even worth a request. An identity result must mean identity.
    const plain = 'que fue con esos amigos';
    expect(normalizeElongation(plain)).toBe(plain);
  });
});

// The retry asked the engine about text nobody typed: `k mano`, `ㅋ 진짜`,
// `w.youtube.com`. Laughter and links stay whole; the rest still flattens.
describe('normalizeElongation leaves laughter and links whole', () => {
  it('keeps laughter tokens', () => {
    expect(normalizeElongation('kkkkk mano que isso')).toBe('kkkkk mano que isso');
    expect(normalizeElongation('ㅋㅋㅋ 진짜 웃기네')).toBe('ㅋㅋㅋ 진짜 웃기네');
    expect(normalizeElongation('kkkkk! muuuuy bien')).toBe('kkkkk! muy bien');
  });
  it('keeps links with or without a scheme', () => {
    expect(normalizeElongation('www.youtube.com/watch?v=x olhaaaa')).toBe('www.youtube.com/watch?v=x olha');
    expect(normalizeElongation('miraaa kick.com/clips/abc')).toBe('mira kick.com/clips/abc');
  });
});

/**
 * A shouted "no" at the head of a line is not the "not" of the sentence behind it. Flattened,
 * "nooo se me ha cortado el wifi" (no! my wifi went down) became "no se me ha cortado el wifi",
 * my wifi did NOT go down. A line left untranslated costs less than one that says the opposite.
 */
describe('normalizeElongation never turns a shout into a negation', () => {
  it.each([
    ['es', 'nooo se me ha cortado el wifi'],
    ['es, capitals', 'NOOOO SE ME HA CORTADO EL WIFI'],
    ['pt', 'nãooo caiu a internet'],
    ['pt, no accent', 'naoooo caiu a internet'],
    ['pt, decomposed accent', 'nãooo caiu a internet'.normalize('NFD')],
    ['pt, "no" is "in the"', 'nãooo no último minuto caiu a internet'],
    ['it', 'nooo ho perso la partita'],
    ['it, "ne" is "of them"', 'nooo ne ho persi due'],
    ['it', 'nonnnn ho perso la partita'],
    ['fr', "nooon j'ai perdu la partie"],
    ['fr', "naaan j'ai perdu la partie"],
    ['de', 'neiiiin ich habe verloren'],
    ['de', 'nööö das Spiel ist weg'],
    ['nl', 'neeee mijn internet ligt eruit'],
    ['sv', 'neeeej jag tappade den'],
    ['no', 'neiiii jeg mistet den'],
    ['fi', 'eiiii netti katkesi'],
    ['pl', 'nieeee spadł mi internet'],
    ['cs', 'neeee spadl mi internet'],
    ['ro', 'nuuuu mi-a picat netul'],
    ['hu', 'neeeem elment a net'],
    ['tr', 'hayıııır internet gitti'],
    ['tr', 'yoooook internet gitti'],
    ['id', 'tidaaaak internetnya mati'],
    ['tl', 'hindiiii naputol ang internet'],
    ['vi', 'khônggggg mất mạng rồi'],
    ['ru', 'неееет интернет упал'],
    ['ru', 'неееее интернет упал'],
    ['uk', 'ніііі інтернет впав'],
    ['el', 'όχιιιι έπεσε το ίντερνετ'],
    ['ar', 'لاااااا انقطع النت'],
    ['fa', 'نهههه اینترنت قطع شد'],
    ['he', 'לאאאא נפל לי האינטרנט'],
    ['zh', '不不不不我断网了'],
  ])('%s: %s', (_lang, line) => expect(normalizeElongation(line)).toBe(line));

  it.each([
    'jajaja nooo se me ha cortado el wifi',
    '😭😭 nooo se me ha cortado el wifi',
    '⟦1⟧ nooo se me ha cortado el wifi',
    '@someone nooo se me ha cortado el wifi',
    'omg nooo se me ha cortado el wifi',
    'nooo nooo se me ha cortado el wifi',
    'no nooo se me ha cortado el wifi',
    'nooo 😭 se me ha cortado el wifi',
    'nooo😭 se me ha cortado el wifi',
    'nooo ⟦1⟧ se me ha cortado el wifi',
    '¡nooo se me ha cortado el wifi',
    'un momento. nooo se me ha cortado el wifi',
  ])('sees the shout behind or before what is no word: %s', (line) => expect(normalizeElongation(line)).toBe(line));

  // The price, taken on purpose: nothing tells these from a shout, so they are not asked again.
  it.each(['nooo me gusta', 'nuuuu kommer han'])('leaves a line it cannot tell from a shout: %s', (line) =>
    expect(normalizeElongation(line)).toBe(line));

  it('still flattens the other words of the line', () => {
    expect(normalizeElongation('nooo se me ha cortado el wifiiii')).toBe('nooo se me ha cortado el wifi');
  });
});

describe('normalizeElongation still flattens a "no" that cannot change the meaning', () => {
  it.each([
    ['alone', 'nooooo', 'no'],
    ['repeated', 'nooo nooo nooo', 'no no no'],
    ['before laughter', 'nooo jajaja', 'no jajaja'],
    ['before an emoji', 'nooo 😭', 'no 😭'],
    ['before a name', 'nooo ⟦1⟧', 'no ⟦1⟧'],
    ['cut off by a comma', 'nooo, se me ha cortado', 'no, se me ha cortado'],
    ['cut off by a shout mark', '¡nooo! se me ha cortado', '¡no! se me ha cortado'],
    ['cut off by a mark on its own', 'nooo !! se me ha cortado', 'no !! se me ha cortado'],
    ['before a typed negation', 'nooo no puedo mirar', 'no no puedo mirar'],
    ['an English set phrase', 'nooo way bro', 'no way bro'],
    ['a yes in Polish', 'taaaak wygral mecz', 'tak wygral mecz'],
    ['inside the sentence', 'eso nooo me gusta', 'eso no me gusta'],
    ['at the end', 'dime que nooo', 'dime que no'],
    ['Chinese, alone', '不不不不', '不'],
    ['another word', 'muuuuy biennnn', 'muy bien'],
  ])('%s', (_what, line, flat) => expect(normalizeElongation(line)).toBe(flat));
});
