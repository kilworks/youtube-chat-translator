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
