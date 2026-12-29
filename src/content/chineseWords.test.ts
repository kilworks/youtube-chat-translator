import { describe, expect, it } from 'vitest';
import { saysChineseWords } from './chineseWords';

describe('words Chinese chat writes and Japanese does not', () => {
  it.each(['加油', '主播加油!', '恭喜恭喜', '你好', '晚安', '早安', '大家好', '可以', '不可以', '太好了', '太強了', '好看', '辛苦了', '我不知道'])('finds one in %s', (line) => {
    expect(saysChineseWords(line)).toBe(true);
  });

  // Two Japanese words side by side can spell a Chinese one across them.
  it.each([
    '許可以外禁止', '認可以上', '不可以外', '最早安全', '早安定', '地上班', '陸上班', '地下班', '添加油', '極太棒', '藩主播磨守',
    '好看板', '辛苦了解', '喇嘛教', '哪吒強', '吟哦', '最高', '優勝', '大丈夫', '支持', '感謝', '無聊', '応援',
  ])('leaves %s to the stream', (line) => {
    expect(saysChineseWords(line)).toBe(false);
  });
});
