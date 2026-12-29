/**
 * Words and characters Chinese chat writes, in Simplified and Traditional alike, that Japanese does not.
 * The character lists of langDetect.ts and hanJaForms.ts tell the scripts apart by their letters, so they
 * say nothing of 加油 or 你好, whose letters are the same everywhere.
 *
 * Each one is absent from the 249,030 Japanese sentences of Tatoeba (CC BY 2.0) and is no word of the IPADIC
 * dictionary. The looks around some words keep out two Japanese words side by side (許可 + 以外). Left out for being one: 支持, 知道, 小心, 無聊, 老公, 多謝, 高手. How it was checked: docs/han-detection.md.
 */
const CHINESE_WORDS =
  /[你您妳她很吧啊啦呢怎咱啥喔]|(?<!添)加油|恭喜|早安(?![全定心])|午安|晚安|早上好|晚上好|大家好|謝謝|可以(?![外上下内前後来降])|不知道|收到|漂亮|好看(?![板護])|好棒|真棒|太[好棒強]了|辛苦了(?!解)|主播(?!磨)|真的假的|吃飯|完蛋/u;

/** True for a line that is Chinese by its words, whatever the stream around it writes. */
export const saysChineseWords = (text: string): boolean => CHINESE_WORDS.test(text);
