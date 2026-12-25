import { describe, expect, it } from 'vitest';
import { saySlangLine, saySlangWords } from './chatSlang';
import { linkMark } from '~/shared/links';

describe('a line made of one slang expression', () => {
  // Google, before: "oh the cow", "no" (from Maori), "what a wave", "Noisu", "lies", "I'm here" (from Slovak).
  it.each([
    ['oh la vache', 'fr', 'oh mon Dieu'],
    ['vlw', 'pt', 'obrigado'],
    ['no mames?', 'es', 'no lo puedo creer?'],
    ['ないす！', 'ja', 'ナイス！'],
    ['лагает', 'ru', 'есть лаги'],
    ['Boa mano', 'pt', 'muito bem, mano'],
    ["C’est pas terrible...", 'fr', "ce n'est pas très bon..."],
    ['Läuft bei dir', 'de', 'du machst das großartig'],
    ['NOSSAAAA', 'pt', 'meu Deus'],
  ])('%s', (line, language, plain) => {
    expect(saySlangLine(line, [undefined, undefined])).toEqual({ text: plain, language });
  });

  it('is left as typed when the line, or else the channel, is known to be in another language', () => {
    expect(saySlangLine('que onda', ['pt', 'es'])).toBeUndefined();
    expect(saySlangLine('que mito', ['es', undefined])).toBeUndefined();
    expect(saySlangLine('nossa', [undefined, 'it'])).toBeUndefined();
    // What the line says of itself comes before its channel.
    expect(saySlangLine('nossa', ['pt', 'en'])).toEqual({ text: 'meu Deus', language: 'pt' });
    expect(saySlangLine('que mito', [undefined, 'pt-BR'])).toEqual({ text: 'que lenda', language: 'pt' });
  });

  it('waits for the language when another one has the same words', () => {
    for (const line of ['que mito', 'que onda', 'que manco', 'que crack', 'manda salve', 'eita', 'sem som', 'balek', 'digga', 'красава']) expect(saySlangLine(line, [undefined, undefined]), line).toBeUndefined();
  });

  it('waits for the language when it is a word elsewhere', () => {
    for (const line of ['boh', 'nan', 'dale', 'wey', '乙', 'oha', 'jsp', 'tkt', 'flw']) expect(saySlangLine(line, [undefined, 'en']), line).toBeUndefined();
    expect(saySlangLine('boh', ['sk', 'it'])).toBeUndefined();
    expect(saySlangLine('boh', [undefined, 'it'])).toEqual({ text: 'non lo so', language: 'it' });
    expect(saySlangLine('nan', ['fr', undefined])).toEqual({ text: 'non', language: 'fr' });
    expect(saySlangLine('bora', [undefined, 'pt-BR'])).toEqual({ text: 'vamos', language: 'pt' });
  });

  it('leaves alone what is as well said of the thing itself', () => {
    for (const [lang, lines] of Object.entries({
      fr: ['la vache', "n'importe quoi", "c'est mort", 'la folie', 'ça rame', 'mitou', 'mtn', 'NTM', 'tg', 'A plus'],
      es: ['que pedo', 'que mamada', 'buenas'],
      pt: ['foda', 'que foda', 'mitou', 'nossa senhora', 'que isso?', 'é brabo', 'brabo', 'tá voando', 'fala tu', 'jogou muito', 'joga muito', 'tá travando'],
      de: ['hdf', 'hängt'], it: ['che culo', 'scarso', 'magari'], tr: ['yok artık', 'helal', 'efsane'], id: ['mantul'], pl: ['elo'], ja: ['うますぎ', 'えぐい'], zh: ['卡了', '绝了', '牛', '菜'], ar: ['يعلق'],
    })) {
      for (const line of lines) expect(saySlangLine(line, [lang, lang]), line).toBeUndefined();
    }
  });

  it('leaves the same words alone inside a sentence', () => {
    for (const line of ['la vache est dans le pré', 'que onda tan grande', 'il est mort', 'constructor', 'hello', '']) expect(saySlangLine(line, ['fr']), line).toBeUndefined();
  });
});

describe('slang words inside a sentence of a known language', () => {
  it.each([
    ['fr', "tkt je suis la demain", "ne t'inquiète pas je suis la demain"],
    ['fr', 'mais tkt pas', "mais ne t'inquiète pas"],
    ['fr', 'tkt pas, je suis la', "ne t'inquiète pas, je suis la"],
    ['fr', 'tkt pas je gère', "ne t'inquiète pas je gère"],
    ['fr', "tkt pas c'est rien", "ne t'inquiète pas c'est rien"],
    ['fr', 'tkt pas mec', "ne t'inquiète pas mec"],
    ['fr', 'tkt pas besoin de ça', "ne t'inquiète pas, pas besoin de ça"],
    ['fr', 'tkt pas grave', "ne t'inquiète pas, pas grave"],
    ['fr', 'Jpp de ce jeu', "je n'en peux plus de ce jeu"],
    ['pt', 'vlw mano boa noite', 'valeu mano boa noite'],
    ['pt-br', 'não vlw a pena', 'não valeu a pena'],
    ['de', 'das ist iwie komisch', 'das ist irgendwie komisch'],
    ['it', 'nn ci credo', 'non ci credo'],
    ['pl', 'to wgl nie działa', 'to w ogóle nie działa'],
  ])('%s: %s', (language, line, plain) => expect(saySlangWords(line, language)).toBe(plain));

  it('takes "tkt pas" before a name or a link, which travel as marks', () => {
    for (const tail of [` ${linkMark(0)}`, ` ${linkMark(0)} !`, linkMark(0)]) {
      expect(saySlangWords(`c'est pas grave tkt pas${tail}`, 'fr'), tail).toBe(`c'est pas grave ne t'inquiète pas${tail}`);
    }
  });

  it('sends a wall of slang as typed rather than past the size limit', () => {
    const wall = 'tkt '.repeat(190).trim();
    expect(saySlangWords(wall, 'fr')).toBe(wall);
  });

  it('leaves another language, names and longer words alone', () => {
    expect(saySlangWords('tkt je suis la', undefined)).toBe('tkt je suis la');
    expect(saySlangWords('nn ci credo', 'fr')).toBe('nn ci credo');
    for (const [lang, line] of [
      ['de', 'mein handy hat nur 50 KB frei'], ['de', 'der boss hat noch 50 KP'], ['de', 'das neue lied von Digga'], ['fr', 'la page jsp ne charge pas'],
      ['es', 'el servidor NTP no responde'], ['pt', 'a BLZ vai lançar outro jogo'], ['pt', 'tenho dor na TMJ'], ['pt', 'moro na SQN 308'],
      ['pt', 'obrigado pelo flw'], ['pt', 'o MDS cortou o auxílio'], ['fr', 'ne te tkt pas pour moi'], ['fr', "j'en jpp"],
    ] as const) expect(saySlangWords(line, lang)).toBe(line);
    for (const line of ['j ai une box dsl chez moi', 'le forfait MTN', 'merci @frr et #jsp', 'le frr_club', 'jppa']) expect(saySlangWords(line, 'fr')).toBe(line);
  });
});
