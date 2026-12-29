import { describe, expect, it } from 'vitest';
import { isBareCommand } from './botCommand';

describe('bare bot commands', () => {
  it.each(['!points', '!slots 332', '!gamble all', '!watchtime', '!zar', '/me', '!sr 夜に駆ける', '!แต้ม', '!เช็คแต้ม', '!ဂိမ်းကစား', '!sr 残酷な天使のテーゼ', '!sr never gonna give you up', '!hug บอดี้สแลม', '!hug พี่หมู'])('%s is skipped', (t) => {
    expect(isBareCommand(t)).toBe(true);
  });

  it.each(['!jacinta eso te pasa por bocon', '!tts 今日はとてもいい天気ですね', '!tts 今天天气真的很好', '!tts วันนี้อากาศดีมาก', 'no vas a jugar?', '!!! wow que golazo', 'hola !points'])(
    '%s is not a bare command',
    (t) => expect(isBareCommand(t)).toBe(false),
  );
});

// Three words make a sentence: two letters count as one where no space separates them, four in Thai.
describe('the length that makes a command carry a sentence', () => {
  it('is six Chinese or Japanese letters', () => {
    expect([isBareCommand('!tts 今日はいい'), isBareCommand('!tts 今日はいいね')]).toEqual([true, false]);
  });

  it('is twelve Thai letters, marks left out', () => {
    expect([isBareCommand('!tts กกกกกกกกกกก'), isBareCommand('!tts กกกกกกกกกกกก')]).toEqual([true, false]);
  });
});
