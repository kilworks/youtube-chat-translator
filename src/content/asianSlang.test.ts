import { describe, expect, it } from 'vitest';
import { saySlangLine, saySlangWords } from './chatSlang';
import { HAN_ONLY } from './filters';
import { confidentLanguage } from './langDetect';

/** Every line is made up. As the pipeline sends it: the whole line first, then its words, in the language the line itself shows. */
const sent = (line: string, channel?: string): string => {
  const hint = confidentLanguage(line);
  return saySlangLine(line, [hint, channel])?.text ?? saySlangWords(line, hint);
};

describe('Asian chat slang, said plainly', () => {
  it.each([
    // Korean. Google: "self-indulgent", "enjoyed it", "soup rules", "Hyeonta is coming", "ㅇㅈㄹ".
    ['방종하면 자려고요', '방송 종료하면 자려고요'],
    ['계속 억까당했어', '계속 억울하게 당했어'],
    ['와 억까하네', '와 억지 부리네'],
    ...([['해', '려'], ['해서', '려서'], ['했어', '렸어'], ['함', '림'], ['한다', '린다'], ['할래', '릴래'], ['합니다', '립니다'], ['하지 마', '리지 마']] as const)
      .map(([typed, plain]) => [`진짜 억까${typed}`, `진짜 억지 부${plain}`]),
    ['그건 말넘심해', '그건 말이 너무 심해'],
    ['그건 말넘심했어', '그건 말이 너무 심했어'],
    ['그건 말넘심함', '그건 말이 너무 심함'],
    ['그건 말넘심하다', '그건 말이 너무 심하다'],
    ['또 저러네 ㅇㅈㄹ해', '또 저러네 이 지랄해'],
    ['져서 빡종했어', '져서 화나서 종료했어'],
    ['진짜 ㄲㅂ해', '진짜 ㄲㅂ해'],
    ['져서 빡종한 거야', '져서 화나서 종료한 거야'],
    ['즐찾 해놨어요', '즐겨찾기 해놨어요'],
    ['치킨에 콜라는 국룰임', '치킨에 콜라는 당연한 규칙임'],
    ['갑자기 현타 온다', '갑자기 허탈감 온다'],
    ['오늘 텐션이 너무 높다', '오늘 에너지가 너무 높다'], ['형 텐션을 올려', '형 에너지를 올려'], ['방종은 언제 해요', '방송 종료는 언제 해요'], ['즐찾을 해놨어요', '즐겨찾기를 해놨어요'],
    ['형 텐션 올려', '형 에너지 올려'],
    ['찐으로 웃기네', '진짜로 웃기네'],
    ['또 저러네 ㅇㅈㄹㅋㅋ', '또 저러네 이 지랄ㅋㅋ'],
    ['까비', '아깝다'],
    // Japanese: "next slot", "limited to men", "mackerel", "cheetah", "clogged".
    ['次の枠いつですか', '次のライブ配信いつですか'],
    ['今日は歌枠ですか', '今日は歌のライブ配信ですか'],
    ['スパチャありがとう', 'スーパーチャットありがとう'],
    ['同接すごいね', '同時視聴者数すごいね'],
    ['今日メン限ある？', '今日メンバー限定配信ある？'],
    ['コメ欄メン限にして', 'コメ欄メンバー限定にして'],
    ['ワンチャン勝てるかも', 'もしかしたら勝てるかも'],
    ['こいつチーターだろ', 'こいつ不正プレイヤーだろ'],
    ['鯖落ちた？', 'サーバー落ちた？'],
    ['サブ垢でやってるの', 'サブアカウントでやってるの'],
    ['もう詰んだわ', 'もう完全に終わったわ'],
    ['リスキルされてて可哀想', '復活直後に倒されてて可哀想'],
    ['負けすぎて萎えた', '負けすぎてやる気なくなった'],
    ['初見です！', '初めて来ました！'],
    ['せやなｗ', 'そうだねｗ'],
    // Chinese: "anchor", "barrage", "spicy pills", "live in Bengbu", "red temperature", "mother soup".
    ['主播今天几点下播', 'streamer今天几点结束直播'],
    ['弹幕好快', '聊天留言好快'],
    ['这下丸辣', '这下完了'],
    ['我不响丸辣', '我不想玩了'],
    ['布豪！他来了', '不好了！他来了'],
    ['主播红温了', 'streamer气急败坏了'],
    ['这把寄了', '这把完蛋了'],
    ['主播破防了', 'streamer情绪崩溃了'],
    ['他真的nb', '他真的牛逼'],
    ['bdjw 这是什么游戏', '请问 这是什么游戏'],
    ['我超强（bushi', '我超强（开玩笑的）'],
    ['yyds!', '最棒了!'],
    ['今天幾點開台', '今天幾點開直播'],
    ['感謝斗內', '感謝打賞'],
    ['你484傻', '你是不是傻'],
    ['母湯喔', '不行喔'],
    // Vietnamese: "nma is very difficult", "lose r", "play vs t".
    ['thua r buồn quá', 'thua rồi buồn quá'],
    ['chơi vs t đi mà', 'chơi với tôi đi mà'],
    ['ae ơi vào đây xem nè', 'anh em ơi vào đây xem nè'],
    ['nma khó lắm', 'nhưng mà khó lắm'],
    ['ngta nói rồi mà', 'người ta nói rồi mà'],
    ['đ hiểu sao thua', 'đéo hiểu sao thua'],
    ['k bt chơi luôn á', 'k biết chơi luôn á'],
    ['toang rồi', 'hỏng hết rồi'],
    // Thai: "my head is hot", "got curry", "Snap!".
    ['หัวร้อนแล้วพี่', 'โมโหแล้วพี่'],
    ['โดนแกงอีกแล้ว', 'โดนหลอกอีกแล้ว'],
    ['ขอบคุณงับ', 'ขอบคุณครับ'],
    ['ขิตแล้วทีมเรา', 'ตายแล้วทีมเรา'],
    ['กาก', 'ห่วย'],
    // Indonesian, named or not by the line: "confused", "death leak", "Njir is really good".
    ['ayo mabar bang', 'ayo main bareng bang'],
    ['lagi gabut nih bang', 'lagi bosan nih bang'],
    ['njir jago banget', 'astaga jago banget'],
    ['dasar bocil', 'dasar anak kecil'],
  ])('%s', (typed, plain) => expect(sent(typed)).toBe(plain));

  it.each([
    // Words the same letters are a part of, or their ordinary sense.
    '도방종료', '억까지 갔어', '아까비싸게 샀어', '국룰루랄라',
    '枠内に入れて', '枠を超えて', '窓枠が壊れた', 'ワンチャンスだ', '鯖缶おいしい', 'チーターは足が速い', '神回避だった', '萎む花', '庭の草',
    '新闻主播很专业', '我在弹幕游戏里', '漏斗內的水', '開台灣玩笑', '484元', '94年的老番', '考了87分', '包裹寄了吗', '他带来了bushido', '我买了tmdb会员', '完全不辣',
    // Longer words, a counter, a brand.
    '我看三小時了', '在三小时后', '这台主机多少钱', '那台主機很貴', '今天直播主要玩什么', '直播主题是什么', '点一下播放', '突破防线了', '打破防御塔', '鱼丸辣吗', '牛肉丸辣不辣',
    '我體重超87公斤', '难度进步豪大', '進步豪門', '我买了nb的鞋', 'nb 990 好看', 'ラーメン限定メニュー', 'イケメン限定です', 'あの神ゲーマーすごい', 'この草なんだろう', '仕草なんだよ可愛い', '煙草なんだよ', '仕草すぎて', '家の庭の草なんだよ',
    'บัญชีถูกระงับ', 'โดนระงับแล้ว', 'หมางับมือ',
    'ลิขิตชีวิต', 'ต้มมะรุมกิน', 'แกงเขียวหวาน', 'ห้องกากบาท',
    // A key, a unit, two teams, a transfer, a year of birth.
    'bấm r đi anh ơi', 'ping 200 ms rồi', 't1 vs geng hay quá', 'ck tiền cho em nhé', 'cô ấy sn 99 đó', 'mất 50 đ rồi',
    'đánh 1 v 1 đi anh', 'bảng b khó quá anh ơi', 'nặng 5 t rồi', 'áo size xl còn không', 'xem ck chưa anh em', 'tối nay ck t1 gặp geng hả anh',
  ])('%s stays as typed', (line) => {
    const plain = sent(line);
    for (const word of ['メンバー', '什麼鬼', '结束直播', '情绪', '不好了', '牛逼', 'ครับ', 'vậy', 'bạn', 'tôi', 'xin lỗi', '방송 종료', '억지', '아깝다', '당연한', 'ライブ配信', 'もしかしたら', 'サーバー', '不正', '最高', 'やる気', '笑え', 'streamer', '聊天', '打賞', '開直播', '是不是', '就是', '白痴', '完蛋', '玩笑的', '他妈', '完了', 'ตาย', 'ไม่รู้', 'หลอก', 'ห่วย', 'rồi đi', 'mới', 'với', 'chồng', 'sinh nhật', 'đéo']) {
      expect(plain, line).not.toContain(word);
    }
  });

  it('keeps a Chinese line one of Chinese characters, for the verdict of a Cantonese stream', () => {
    expect(HAN_ONLY.test(sent('主播好勁'))).toBe(true);
    for (const line of ['streamer', 'streamers rock', 'streamer好 bro']) expect(HAN_ONLY.test(line), line).toBe(false);
  });

  it('reads a hostile line of streamers at once', () => {
    const line = `好${'streamer好'.repeat(24)}a`;
    const start = performance.now();
    expect(HAN_ONLY.test(line)).toBe(false);
    expect(performance.now() - start).toBeLessThan(100);
    expect(HAN_ONLY.test('123 !')).toBe(true);
  });

  it('keeps the language of a line that is only the one who streams', () => {
    for (const word of ['主播', '台主', '直播主', '實況主', '实况主']) expect(saySlangLine(word, [undefined, undefined]), word).toEqual({ text: 'The Streamer', language: 'zh' });
    expect(saySlangWords('主播主播', undefined)).toBe('主播主播');
  });

  it.each([
    ['zh', '我抽到484號'], ['zh', '484號選手好強'], ['zh', '抽到484名'], ['zh', '吃完辣条再来'], ['zh', '吃完辣鍋'], ['zh', '今晚在线下播出'], ['zh', '以下播出的內容'],
    ['ja', 'チーターかわいい'], ['ja', 'チーターかっこいいね'], ['ja', 'ワンチャンかわいいね'], ['ja', 'ワンチャンが寝てる'],
    ['vi', 'mua 100k đ thôi anh ơi'], ['vi', 't1 v geng hay quá anh ơi'], ['vi', 'xem dragon ball z đi anh em'], ['vi', 'nrg v fnatic căng quá'],
    [undefined, 'anjir pishdi'],
  ])('an ordinary sentence (%s): %s', (lang, line) => {
    expect(saySlangWords(line, lang)).toBe(line);
  });

  it.each([
    ['zh', '你484在開玩笑', '你是不是在開玩笑'], ['zh', '這局完辣', '這局完了'], ['zh', '主播要下播了', 'streamer要结束直播了'],
    ['ja', 'これチーターか？', 'これ不正プレイヤーか？'], ['ja', 'ワンチャン勝てる', 'もしかしたら勝てる'],
    ['vi', 'sao v ạ', 'sao vậy ạ'], ['vi', 'đẹp z ta', 'đẹp vậy ta'], ['vi', 'sao lại thế z?', 'sao lại thế vậy?'],
  ])('and the slang beside it (%s): %s', (lang, line, plain) => {
    expect(saySlangWords(line, lang)).toBe(plain);
  });

  it('waits for the channel where the letters mean something elsewhere', () => {
    for (const [line, lang, plain] of [['nb', 'zh', '牛逼'], ['寄', 'zh', '完蛋了'], ['初見', 'ja', '初めて来ました'], ['vl', 'vi', 'vãi lồn'], ['kuy', 'id', 'ayo'], ['484', 'zh-tw', '是不是']] as const) {
      expect(sent(line), line).toBe(line);
      expect(sent(line, lang), line).toBe(plain);
      expect(sent(line, 'en'), line).toBe(line);
    }
  });

  it('is read in its own language only', () => {
    for (const lang of ['en', 'ja', 'ko', 'th', 'vi']) expect(saySlangWords('主播nb', lang), lang).toBe('主播nb');
    for (const lang of ['en', 'zh', 'ko']) expect(saySlangWords('鯖落ちた', lang), lang).toBe('鯖落ちた');
    for (const lang of ['en', 'ms', 'tl']) expect(saySlangWords('lagi gabut nih', lang), lang).toBe('lagi gabut nih');
    for (const name of ['@mabar_id halo', '#gabut', 'njir_99 datang']) expect(saySlangWords(name, undefined), name).toBe(name);
  });
});
