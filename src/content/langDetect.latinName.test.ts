import { describe, expect, it } from 'vitest';
import { confidentLanguage, detectLanguage } from './langDetect';

// "joaozinho" ends as Portuguese does: the whole line was sent as Portuguese, and came back untranslated.
describe('one Latin word in a Japanese, Korean or Chinese line', () => {
  it.each([
    ['これはリピートです [by joaozinho_] (en > ja)', 'ja'],
    ['空にたくさんジャンプする [by rodriguinho_] (en > ja)', 'ja'],
    ['なぜ飛んでいるのか rodriguinho', 'ja'],
    ['rodriguinho すごい', 'ja'],
    ['ありがとう obrigado', 'ja'],
    ['ナイス （by carvalheiro）', 'ja'],
    ['这个主播是 joaozinho 吗', 'zh'],
    ['主播今天很厉害 rodriguinho', 'zh'],
    ['이거 다시 보여줘요 [by joaozinho_] (en > ko)', 'ko'],
    ['재밌네요 [by obrigadinho_]', 'ko'],
    ['joaozinho 진짜 잘한다', 'ko'],
    ['안녕하세요 obrigado', 'ko'],
    ['오늘도 재밌어요 (marquinhos, joaozinho)', 'ko'],
  ])('%s is %s', (line, lang) => {
    expect(confidentLanguage(line)).toBe(lang);
    expect(detectLanguage(line)).toBe(lang);
  });

  it.each([
    'que saudade do joaozinho ㅋㅋㅋ', 'obrigado ㅋㅋㅋㅋ', 'bom jogo galera ノ', 'obrigado (´・ω・`)', 'saudade ♡ノ',
    // A whole sentence between brackets is not a signature: a Japanese reader needs it translated.
    '[não entendi nada disso] かわいい', '（não entendi nada disso） ありがとう', 'かわいい (que saudade do joaozinho)',
  ])('%s stays Portuguese or unnamed', (line) => expect([undefined, 'pt']).toContain(confidentLanguage(line)));

  // A Spanish or Portuguese sentence around a foreign quote: its reader in Asia needs it translated.
  it.each([
    ['aprendí 中文很难 ayer', 'zh'], ['aprendi 我爱你们哦 hoje', 'zh'], ['jugué 원신입니다 ayer', 'ko'],
    ['extraño さくらちゃん mucho', 'ja'], ['muito 可愛いですね cara', 'ja'], ['valeu どうもありがとう irmão', 'ja'],
  ])('%s is not %s', (line, lang) => {
    expect(confidentLanguage(line)).not.toBe(lang);
    expect(detectLanguage(line)).not.toBe(lang);
  });
});
