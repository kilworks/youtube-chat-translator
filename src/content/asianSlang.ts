/**
 * Chat slang of Japanese, Korean, Chinese, Vietnamese, Thai and Indonesian, said plainly in the same language before
 * the line goes to the engine: Google reads 主播 as "anchor", 방종 as "self-indulgence", 鯖 as "mackerel". Called by
 * chatSlang.ts, which holds the older entries and the whole lines. The message on screen is never touched.
 *
 * Each entry has a page that gives its sense, and was compared before and after on Google, alone or in a sentence. The
 * pages, the numbers and the words left out: docs/chat-abbreviations.md.
 */

type Rule = readonly [said: RegExp, plain: string];

/** Korean is written with spaces: a word starts after one, and its endings follow. Not in a name, a tag or a command. */
const ko = (word: string, plain: string): Rule => [new RegExp(String.raw`(?<![\p{L}\p{N}@#_!])${word}`, 'gu'), plain];
/** The particles after a consonant, and what they are after a vowel. */
const PARTICLES = [['이(?![가-힣])', '가'], ['은(?![가-힣])', '는'], ['을(?![가-힣])', '를'], ['과(?![가-힣])', '와'], ['으로', '로']] as const;
/** A noun that ends in a consonant, said with one that ends in a vowel. */
const koNoun = (word: string, plain: string): Rule[] => [...PARTICLES.map(([typed, fits]) => ko(word + typed, plain + fits)), ko(word, plain)];
/** Consonants alone: no other one touches them, but a laugh may. */
const consonants = (word: string, plain: string): Rule => [new RegExp(String.raw`(?<![\p{L}\p{N}@#_!])${word}(?![ㄱ-ㅊㅌㅍ\p{Script=Latin}\p{N}_])`, 'gu'), plain];
/** Thai has no spaces, and a vowel or a tone mark belongs to the letter before it. */
const th = (word: string, plain: string): Rule => [new RegExp(String.raw`(?<![\p{L}\p{M}\p{N}@#_])${word}(?!\p{M})`, 'gu'), plain];
/** Pinyin initials, against Chinese letters or not: "主播nb". Not inside a longer word, a name or a number. */
const pinyin = (word: string, plain: string): Rule => [new RegExp(String.raw`(?<![a-z0-9@#_!./-])(?:${word})(?![a-z0-9_./-])`, 'giu'), plain];
const anywhere = (word: string, plain: string): Rule => [new RegExp(word, 'gu'), plain];

const HAN = String.raw`\p{Script=Han}`;

const RULES: Record<string, readonly Rule[]> = {
  ko: [
    // "방종하면 자려고요": the end of the stream, not the vice.
    ...PARTICLES.slice(0, 3).map(([typed, fits]) => ko(`방종${typed}`, `방송 종료${fits}`)),
    ko('방종(?!한(?!다)|과|으로|이라고)', '방송 종료'),
    ko('억까(?=당)', '억울하게 '),
    // "억지해" is no verb: 억지 takes 부리다, whose endings are its own.
    ko('억까해', '억지 부려'),
    ko('억까했', '억지 부렸'),
    ko('억까함', '억지 부림'),
    ko('억까한(?!테)', '억지 부린'),
    ko('억까할', '억지 부릴'),
    ko('억까합', '억지 부립'),
    ko('억까하', '억지 부리'),
    ko('억까(?!지)', '억지'),
    ...koNoun('빡종', '화나서 종료'),
    ...koNoun('즐찾', '즐겨찾기'),
    ko('국룰(?=\\s*(?:이|임|인|아|$|[!.?ㅋㅎ]))', '당연한 규칙'),
    ko('현타(?=\\s*(?:온|오|왔|와|옴|$))', '허탈감'),
    ...koNoun('텐션', '에너지'),
    ko('찐으로', '진짜로'),
    ko('말넘심(?=[하해했함한할합])', '말이 너무 심'),
    ko('말넘심', '말이 너무 심하다'),
    ko('아\\s?까비(?![가-힣])', '아 아깝다'),
    consonants('ㄲㅂ(?![가-힣])', '아깝다'),
    consonants('ㅇㅈㄹ', '이 지랄'),
  ],
  ja: [
    anywhere('(?<=歌|雑談|朝|昼|夜|コラボ|ゲーム|記念|作業|耐久|次)枠(?![内外組線])', 'のライブ配信'),
    anywhere('次の枠(?![内外組線])', '次のライブ配信'),
    anywhere('スパチャ', 'スーパーチャット'),
    anywhere('同接(?!続)', '同時視聴者数'),
    anywhere('(?<![ァ-ヶー])メン限(?=に)', 'メンバー限定'),
    anywhere('(?<![ァ-ヶー])メン限(?:定)?(?:配信)?', 'メンバー限定配信'),
    anywhere('ワンチャンある', '可能性ある'),
    anywhere('ワンチャン(?!ス|かわい|カワイ|可愛|[がのはをとも]|さん|[ぁ-んァ-ヶー]?$)', 'もしかしたら'),
    anywhere('詰んだ(?!荷|車|箱)', '完全に終わった'),
    anywhere('台パン(?=し|す|さ|は|を|$|[ｗw!！。])', '机叩き'),
    anywhere('萎え(?=た|て)', 'やる気なくなっ'),
    anywhere('萎える', 'やる気なくなる'),
    anywhere('チーター(?=だ|じゃ|に|多|い|おる|死|め|か(?:$|[よな?？!！。])|$|[ｗw!！?？])', '不正プレイヤー'),
    anywhere('垢(?=BAN|バン|消|凍結|停止)', 'アカウント'),
    anywhere('(?<=サブ|メイン|本|別|裏|複)垢(?!抜)', 'アカウント'),
    anywhere('(?<=PC|pc|CS|cs|海外|東京|日本|NA|アジア)鯖', 'サーバー'),
    anywhere('鯖(?=落|が落|が重|重|選|移動|主|が死|死)', 'サーバー'),
    anywhere('リスキル(?=され)', '復活直後に倒'),
    anywhere('オワコン', '時代遅れ'),
    anywhere('ガチャで?爆死', 'ガチャで大失敗'),
    anywhere('(?<=[がはもで])草(?=[ｗw!！。、]*$)', '笑える'),
    anywhere(`(?<!${HAN})草(?=すぎ)`, '笑え'),
    anywhere(`(?<!${HAN}|[のこそ])草なん(?=だ(?!ろ|っけ|と)|よ)`, '笑えるん'),
    anywhere('神回(?!避|復|線|転|答)', '最高の回'),
    anywhere('神ゲー(?![ムマ])', '最高のゲーム'),
  ],
  zh: [
    // The one who streams. On television too, where it stays.
    anywhere('(?<!新[闻聞]|[电電][视視]|央[视視])主播|直播主(?![播要题題页頁持办辦])|[实實][况況]主(?![播要题題页頁持])', 'streamer'),
    anywhere(`(?<!(?![這这那個个位])${HAN})台主(?![机機板要题題])`, 'streamer'),
    // The chat itself, where it thinks or says something.
    anywhere('弹幕(?=里|不|都|到底|说|怎么)', '聊天室'),
    anywhere('弹幕(?!游戏|射击)', '聊天留言'),
    anywhere('彈幕(?!遊戲|射擊)', '聊天留言'),
    anywhere('[不布][响想]丸辣', '不想玩了'),
    anywhere('(?<![鱼魚肉牛虾蝦贡貢药藥吃喝看买買做煮嗦啃])[丸完]辣(?![不椒的条條鸡雞锅鍋酱醬味串])', '完了'),
    anywhere('(?<![进進跑一散脚腳瀑分公])[布步]豪(?![泽澤斯门門大华華])', '不好了'),
    anywhere('蚌埠住', '绷不住'),
    anywhere('红温了', '气急败坏了'),
    anywhere('紅溫了', '氣急敗壞了'),
    anywhere('(?<=[这這][把波下局]|彻底)寄了?(?=$|[\\s\\p{P}\\p{S}])', '完蛋了'),
    anywhere('(?<![突打攻击擊])破防(?![线線御禦守弹彈空盗盜])', '情绪崩溃'),
    anywhere('神金(?=$|[\\s\\p{P}\\p{S}]|啊|吧)', '神经病'),
    anywhere('吃瓜群[众眾]', '看热闹的人'),
    anywhere('前排吃瓜', '前排看热闹'),
    anywhere('[开開]黑(?=吗|嗎|不|啊|吧|$|[\\s\\p{P}])', '一起组队玩'),
    anywhere('[爷爺]青回', '我的青春回来了'),
    anywhere('[爷爺]青[结結]', '我的青春结束了'),
    anywhere('摆烂', '放弃努力'),
    anywhere('擺爛', '放棄努力'),
    anywhere('拉胯', '很差劲'),
    anywhere('沙雕网友', '搞笑网友'),
    anywhere('白嫖', '免费蹭'),
    anywhere('(?<![一线線以])下播(?![放客出报報种種音])', '结束直播'),
    anywhere('舔狗', '卑微的追求者'),
    anywhere('火[钳鉗][刘劉]明', '先留个名'),
    anywhere('開台(?![灣北中南詞燈電機式])', '開直播'),
    anywhere('關台(?![灣北中南燈電])', '結束直播'),
    anywhere('(?<!漏)[斗抖]內', '打賞'),
    anywhere('母湯(?=喔|啦|哦|$|[\\s\\p{P}])', '不行'),
    anywhere('洗版', '一直重複留言'),
    anywhere('(?<=[衝看公工供啥]|什麼|在)三小(?![時时])', '什麼鬼'),
    anywhere('(?<![\\p{N}\\p{Script=Latin}.])484(?=[在要有很不会會該该沒没想被真說说太又都可能喜覺觉你我他她它這这那傻壞坏瘋疯故忘])', '是不是'),
    anywhere('(?<![\\p{N}\\p{Script=Latin}.])94(?=狂|這|愛|要|說|強|猛|想|喜)', '就是'),
    anywhere('(?<=好|很|超|有夠)87(?![\\p{N}\\p{Script=Latin}分%公块塊元个個级級人次天歲岁斤度])', '白痴'),
    pinyin('yyds', '最棒了'),
    pinyin('(?<!balance\\s*)nb(?!a|\\s*\\d|的?鞋)', '牛逼'),
    pinyin('xswl', '笑死我了'),
    pinyin('awsl', '可爱死了'),
    pinyin('dbq', '对不起'),
    pinyin('u1s1|yysy', '说实话'),
    pinyin('xdm', '兄弟们'),
    pinyin('tmd', '他妈的'),
    pinyin('woc', '卧槽'),
    pinyin('tql', '太强了'),
    pinyin('bdjw', '请问'),
    pinyin('gkd', '搞快点'),
    pinyin('nsdd', '你说得对'),
    pinyin('plmm', '漂亮妹妹'),
    pinyin('zqsg', '真情实感'),
    pinyin('srds', '虽然但是'),
    // "我超强（bushi": only where it ends what is said.
    [/[（(]\s*bushi\s*[)）]?/giu, '（开玩笑的）'],
    [/(?<=\p{Script=Han})\s*bushi(?=$|\s)/giu, '（开玩笑的）'],
  ],
  th: [
    anywhere('หัวร้อน', 'โมโห'),
    anywhere('ตัวตึง', 'คนเก่ง'),
    anywhere('ปังปุริเย่', 'สุดยอด'),
    anywhere('โดนแกง(?!ค์|ก์)', 'โดนหลอก'),
    anywhere('อัลไล', 'อะไร'),
    anywhere('เล่นกาก', 'เล่นห่วย'),
    anywhere('ไอ้สัส', 'ไอ้เวร'),
    th('คูม(?=แม่|พี่|พ่อ|ครู|หมอ|น้อง|ลูก)', 'คุณ'),
    th('ขิต', 'ตาย'),
    anywhere('ตุย(?!\\p{M})', 'ตาย'),
    th('มะรุ้?(?!ม)', 'ไม่รู้'),
    [/(?<=\p{L}\p{M}*)(?<!ระ|โดน|มัน|หมา|แมว|ปลา)งับ(?=$|[\s\p{P}\p{S}5])/gu, 'ครับ'],
  ],
};

/** One short expression that is the whole line, and nothing else in any other language. */
export const ASIAN_LINES: Record<string, Record<string, string>> = {
  ja: {
    '初見です': '初めて来ました', '初見でーす': '初めて来ました', 'くさ': '笑える', 'せやな': 'そうだね', 'せやね': 'そうだね', 'ノシ': 'またね',
    'あざまる': 'ありがとう', 'あたおか': '頭おかしい', 'オワタ': '終わった', 'おわた': '終わった', 'はよ': '早く', 'はよして': '早くして',
    'あーね': 'なるほどね', 'り': '了解', 'りょー': '了解', 'りょーかい': '了解', 'ないすぅ': 'ナイス', 'ないすう': 'ナイス',
    'つっよ': '強い', 'はっや': '速い', 'うっま': '上手い', 'メンブレ': 'メンタル崩壊', 'ぴえん': '泣きそう', '乙でした': 'お疲れ様でした', '配信乙': '配信お疲れ様',
  },
  ko: { '까비': '아깝다', '찐': '진짜', '혜자네': '가성비 좋네', '창렬이네': '가격에 비해 별로네' },
  zh: {
    // Alone, "streamer" is a paper ribbon: "banderole", "serpentina".
    '主播': 'The Streamer', '台主': 'The Streamer', '直播主': 'The Streamer', '實況主': 'The Streamer', '实况主': 'The Streamer',
    yyds: '最棒了', '寄了': '完蛋了', '开挂': '作弊', '開掛': '作弊', '有挂': '有人作弊', '吃瓜': '看热闹', '奥利给': '加油', '奧利給': '加油', '芜湖起飞': '太棒了',
    '太抽象了': '太离谱了', '母湯': '不行', '水啦': '太棒了', '北七': '白痴', '幹話': '胡說八道', '講幹話': '胡說八道', '红温': '气急败坏', '紅溫': '氣急敗壞',
  },
  th: { 'งับ': 'ครับ', 'กาก': 'ห่วย', 'สัส': 'ไอ้เวร', 'บ้ง': 'แย่', 'นกแล้ว': 'พลาดแล้ว', 'นอยด์': 'น้อยใจ', 'โป๊ะแตก': 'ความลับแตก' },
};

/** The same, where the letters are a word or an abbreviation elsewhere: the line or the channel has to be in that language. */
export const ASIAN_LINES_AT_HOME: Record<string, Record<string, string>> = {
  ja: { '初見': '初めて来ました', kwsk: '詳しく', ktkr: '来た', '爆死': '大失敗' },
  zh: {
    nb: '牛逼', woc: '卧槽', tql: '太强了', dbq: '对不起', gkd: '搞快点', nsdd: '你说得对', awsl: '可爱死了',
    '寄': '完蛋了', '抽象': '太离谱了', '三小': '什麼鬼', '484': '是不是',
  },
  vi: {
    toang: 'hỏng hết rồi', 'toang rồi': 'hỏng hết rồi', 'ét o ét': 'cứu với', 'u là trời': 'ôi trời', 'gà quá': 'chơi dở quá', 'gà thế': 'chơi dở thế',
    'khô máu': 'đánh hết mình', 'tạch rồi': 'thua rồi', clgt: 'cái lồn gì thế', vcl: 'vãi lồn', vl: 'vãi lồn',
  },
  id: { kuy: 'ayo', skuy: 'ayo', gws: 'cepat sembuh', sabi: 'bisa', halu: 'berkhayal', bsk: 'besok' },
};

/** Chinese that nothing names: its characters, and no kana. The words above are written in no other language. */
const LOOKS_CHINESE = /^(?=[^]*\p{Script=Han})(?![^]*[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}])/u;

/** The slang of `language` said plainly. Without a language, only Chinese is known by its letters. */
export function sayAsianSlang(text: string, language: string): string {
  const rules = RULES[language || (LOOKS_CHINESE.test(text) ? 'zh' : '')];
  const plainly = rules ? rules.reduce((line, [said, plain]) => line.replace(said, plain), text) : text;
  // "主播主播" would leave as English words, taken for a line already read.
  return /\p{Script=Han}/u.test(text) && !/\P{ASCII}/u.test(plainly) ? text : plainly;
}
