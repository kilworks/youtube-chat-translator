/**
 * The emoji flood both levels of the performance test replay: exact counters in
 * `src/content/emojiFlood.test.ts`, the built extension in `test/e2e/emoji-flood.mjs`.
 *
 * One seed, one chat: line `i` of a case is the same on every machine and every run, so two
 * builds read the same lines. No syntax here that Node cannot strip, the harness imports this file.
 */

export type FloodCase = 'A' | 'B' | 'C' | 'D' | 'E';

export type FloodPart = { text: string } | { emote: string };

export interface FloodLine {
  user: string;
  parts: FloodPart[];
  /** The words of a real sentence, which has to be translated; absent on spam. */
  sentence?: string;
  /** Emotes that another extension draws a moment later: until then the page shows their names. */
  late: boolean;
}

export const FLOOD_CASES: Record<FloodCase, string> = {
  A: 'emotes only, 1 to 50 images a line',
  B: 'Unicode emoji only, 1 to 400 characters',
  C: '80 % spam, 20 % real sentences in 5 languages',
  D: 'emotes drawn over their names after the line is shown',
  E: 'real sentences only (the reference)',
};

/** mulberry32. */
function random(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const EMOTES = ['KEKW', 'OMEGALUL', 'monkaW', 'peepoClap', 'catJAM', 'Sadge', 'PepeLaugh', 'widepeepoHappy', 'PogU', 'Clap'];

/** Every way an emoji is built: alone, with a variation selector, a skin tone, a joiner, a pair of letters, tags, a keycap. */
export const EMOJI = [
  '😂', '🔥', '💀', '😭', '❤️', '☠️', '👍🏽', '🙏🏿', '🇫🇷', '🇧🇷', '👨‍👩‍👧', '👩🏽‍💻', '❤️‍🔥', '🏳️‍🌈', '🏴‍☠️', '🤷🏻‍♂️', '🕵️‍♀️',
  '🏴\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F}', '1️⃣',
];

const WORDS: readonly (readonly [readonly string[], readonly string[], readonly string[]])[] = [
  [['mi hermano', 'el equipo', 'la gente', 'nuestro amigo', 'ese jugador'], ['quiere ganar', 'está buscando', 'nunca entiende', 'siempre pierde', 'acaba de ver'], ['la partida de mañana', 'una respuesta mejor', 'el mapa nuevo', 'su propia estrategia', 'todo lo que pasa aquí']],
  [['meu irmão', 'o time', 'a galera', 'nosso amigo', 'esse jogador'], ['quer ganhar', 'não entende', 'sempre perde', 'está procurando', 'acabou de ver'], ['a partida de amanhã', 'uma resposta melhor', 'o mapa novo', 'a própria estratégia', 'tudo o que acontece aqui']],
  [['mon frère', 'cette équipe', 'le voisin', 'notre ami', 'ce joueur'], ['veut gagner', 'cherche encore', 'ne comprend pas', 'perd toujours', 'vient de voir'], ['la partie de demain', 'une meilleure réponse', 'la nouvelle carte', 'sa propre stratégie', 'tout ce qui se passe ici']],
  [['mein Bruder', 'die Mannschaft', 'der Nachbar', 'unser Freund', 'dieser Spieler'], ['möchte gewinnen', 'sucht noch', 'versteht nicht', 'verliert immer', 'braucht jetzt'], ['das Spiel von morgen', 'eine bessere Antwort', 'die neue Karte', 'seine eigene Strategie', 'alles was hier passiert']],
  [['мой брат', 'эта команда', 'наш сосед', 'этот игрок', 'его друг'], ['хочет выиграть', 'всё ещё ищет', 'не понимает', 'всегда теряет', 'только что увидел'], ['завтрашнюю игру', 'лучший ответ', 'новую карту', 'свою стратегию', 'всё что здесь происходит']],
];

/** `n` lines of one case. */
export function flood(kind: FloodCase, n: number, seed = 20261224): FloodLine[] {
  const next = random(seed + kind.charCodeAt(0));
  const pick = <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)]!;
  const upTo = (max: number): number => 1 + Math.floor(next() * max);

  const sentence = (i: number): string => {
    const [who, does, what] = WORDS[i % WORDS.length]!;
    return `${pick(who)} ${pick(does)} ${pick(what)} ${100 + Math.floor(next() * 1e6)}`;
  };
  const emotes = (max: number): FloodPart[] => {
    // A spammer repeats one emote, or cycles through a few.
    const few = [pick(EMOTES), pick(EMOTES), pick(EMOTES)];
    return Array.from({ length: upTo(max) }, () => ({ emote: pick(few) }));
  };
  const emoji = (): FloodPart[] => {
    const few = [pick(EMOJI), pick(EMOJI), pick(EMOJI)];
    const length = upTo(400);
    let text = pick(few);
    for (let more = pick(few); text.length + more.length <= length; more = pick(few)) text += more;
    return [{ text }];
  };

  return Array.from({ length: n }, (_, i): FloodLine => {
    const user = `viewer_${Math.floor(next() * 400)}`;
    const said = (extra: FloodPart[] = [], late = false): FloodLine => {
      const words = sentence(i);
      return { user, parts: [{ text: words }, ...extra], sentence: words, late };
    };
    const spam = (parts: FloodPart[], late = false): FloodLine => ({ user, parts, late });
    if (kind === 'A') return spam(emotes(50));
    if (kind === 'B') return spam(emoji());
    if (kind === 'E') return said();
    if (kind === 'D') return i % 5 === 0 ? said(emotes(5), true) : spam(emotes(50), true);
    return i % 5 === 0 ? said() : spam(next() < 0.5 ? emotes(50) : emoji());
  });
}
