import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultSettings } from '~/shared/settings';
import { COMPOSE_DEBOUNCE_MS } from './composeLogic';
import type * as Selectors from './selectors';

const ui = vi.hoisted(() => ({
  reads: 0,
  state: 'hidden',
  chip: '',
  inserted: [] as string[],
  onInsert: undefined as (() => void) | undefined,
  mounted: true,
  /** The language button is in the box. */
  chipUp: false,
  /** The write into the editor, when it goes through the worker. */
  write: undefined as Promise<void> | undefined,
  abandoned: 0,
}));
const net = vi.hoisted(() => ({
  asked: [] as string[],
  last: undefined as unknown,
  gate: undefined as Promise<void> | undefined,
  /** The engine hands back what it was asked. */
  echo: false,
  /** The source language given with each request, and what the engine says it read. */
  hints: [] as (string | undefined)[],
  detects: undefined as string | undefined,
  /** The answer to a request that names French, when it is not the usual one. */
  second: undefined as (() => Promise<unknown>) | undefined,
  /** What the engine says to the words it is asked, when a test is about that. */
  answer: undefined as ((asked: string) => string) | undefined,
  provider: 'google',
}));

// The panel and the network are faked; what is under test is when the
// controller decides to insert, and what.
vi.mock('./composeUi', () => ({
  abandonWrite: () => void ui.abandoned++,
  insertIntoComposer: (_el: HTMLElement, text: string) => {
    ui.inserted.push(text);
    return ui.write && { done: ui.write };
  },
  isComposePreviewMounted: () => ui.mounted,
  isComposePreviewVisible: () => ui.state !== 'hidden',
  isSuggestionOpen: () => false,
  mountComposePreview: (_el: HTMLElement, _lang: string, h: { onInsert: () => void }) => {
    ui.onInsert = h.onInsert;
    ui.mounted = true;
  },
  readComposerText: (el: HTMLElement) => (ui.reads++, el.textContent ?? ''),
  setComposeTargetLang: () => undefined,
  setComposeThrottle: () => undefined,
  unmountComposePreview: () => void (ui.state = 'hidden'),
  // As the panel does: a first translation on its way has nothing to show yet.
  updateComposePreview: (s: { kind: string }) => void (ui.state = s.kind === 'loading' && ui.state === 'hidden' ? 'hidden' : s.kind),
  setComposeInsertKey: () => undefined,
  noteComposeInserted: () => undefined,
}));
vi.mock('./langChip', () => ({
  mountLangChip: () => void (ui.chipUp = true),
  unmountLangChip: () => void (ui.chipUp = false),
  updateLangChip: (s: { mode: string }) => void (ui.chip = s.mode),
}));
vi.mock('./usage', () => ({ countUsage: () => undefined }));
vi.mock('./selectors', async (orig) => ({
  ...(await orig<typeof Selectors>()),
  findComposer: () => document.querySelector<HTMLElement>('#composer'),
}));
vi.mock('~/shared/messages', () => ({
  send: async (m: { payload: { text: string; targetLang: string; sourceLangHint?: string } }) => {
    net.asked.push(m.payload.text);
    net.last = m.payload;
    net.hints.push(m.payload.sourceLangHint);
    const lang = m.payload.targetLang.toUpperCase();
    await net.gate;
    if (m.payload.sourceLangHint === 'fr' && net.second) return net.second();
    return {
      type: 'translate.result',
      payload: { ok: true, result: { translatedText: net.answer?.(m.payload.text) ?? (net.echo ? m.payload.text : `${lang}[${m.payload.text}]`), detectedLang: m.payload.sourceLangHint ?? net.detects, provider: net.provider, cached: false } },
    };
  },
}));

const { ComposeController } = await import('./compose');

let controller: InstanceType<typeof ComposeController> | undefined;

function typeInto(el: HTMLElement, text: string): void {
  el.textContent = text;
  el.dispatchEvent(new Event('input'));
}

function pressTab(el: HTMLElement): void {
  el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
}

async function previewFor(el: HTMLElement, text: string): Promise<void> {
  typeInto(el, text);
  await vi.advanceTimersByTimeAsync(COMPOSE_DEBOUNCE_MS + 10);
  expect(ui.state).toBe('ready');
}

beforeEach(() => {
  vi.useFakeTimers();
  ui.state = 'hidden';
  ui.inserted = [];
  ui.write = undefined;
  ui.mounted = true;
  net.asked = [];
  net.gate = undefined;
  net.echo = false;
  net.answer = undefined;
  document.body.innerHTML = '<div id="composer" contenteditable="true"></div>';
  controller = new ComposeController({
    ...defaultSettings(),
    composeEnabled: true,
    composeTargetLang: 'en',
    showComposerChip: false,
  });
  controller.start();
});

afterEach(() => {
  controller?.stop();
  vi.useRealTimers();
});

const composer = (): HTMLElement => document.querySelector<HTMLElement>('#composer')!;

describe('accepting the compose preview', () => {
  // The preview stays on screen through the debounce after a keystroke. Tab in
  // that window used to replace everything typed with the translation of the
  // older text.
  it('never inserts the translation of an older text', async () => {
    const el = composer();
    await previewFor(el, 'hola amigo como estas');
    typeInto(el, 'hola amigo como estas y mañana');
    pressTab(el);
    expect(ui.inserted).toEqual([]);
    await vi.advanceTimersByTimeAsync(0);
    expect(net.asked.at(-1)).toContain('mañana');
  });

  it('the panel button follows the same rule', async () => {
    const el = composer();
    await previewFor(el, 'buenas noches a todos');
    typeInto(el, 'buenas noches a todos los amigos');
    ui.onInsert?.();
    expect(ui.inserted).toEqual([]);
  });

  it('inserts the translation once it matches the text', async () => {
    const el = composer();
    await previewFor(el, 'que tal la partida de hoy');
    pressTab(el);
    expect(ui.inserted).toHaveLength(1);
    expect(ui.inserted[0]).toContain('que tal la partida de hoy');
  });
});

// Going back to a language already in memory asks nothing, so no newer question
// outdates the answer still on its way: it used to land over the right one.
describe('changing the output language while a preview is on its way', () => {
  const into = (lang: string): void =>
    controller!.updateSettings({ ...defaultSettings(), composeEnabled: true, composeTargetLang: lang, showComposerChip: false });

  it('drops the answer in the language left behind', async () => {
    const el = composer();
    await previewFor(el, 'nos vemos esta noche en el directo');
    let answer = (): void => undefined;
    net.gate = new Promise<void>((ok) => (answer = ok));
    into('de');
    await vi.advanceTimersByTimeAsync(0);
    expect(net.asked).toHaveLength(2);
    into('en');
    await vi.advanceTimersByTimeAsync(0);
    answer();
    await vi.advanceTimersByTimeAsync(0);
    pressTab(el);
    expect(ui.inserted).toEqual(['EN[nos vemos esta noche en el directo]']);
  });

  it('asks nothing for the language left while its text was still being read', async () => {
    const el = composer();
    await previewFor(el, 'manana jugamos con los suscriptores');
    into('de');
    into('en');
    await vi.advanceTimersByTimeAsync(0);
    expect(net.asked).toHaveLength(1);
    pressTab(el);
    expect(ui.inserted).toEqual(['EN[manana jugamos con los suscriptores]']);
  });
});

describe('a message box taken away while typing', () => {
  it('takes the preview away with it, and serves the next box', async () => {
    const el = composer();
    await previewFor(el, 'hola amigos');
    el.remove();
    await vi.advanceTimersByTimeAsync(600);
    expect(ui.state).toBe('hidden');

    document.body.innerHTML = '<div id="composer" contenteditable="true"></div>';
    await vi.advanceTimersByTimeAsync(600);
    await previewFor(composer(), 'buenas noches');
  });
});

// The older translation stays up, pulsing, while the one for the newer text is on its way.
describe('a key pressed while the preview is being refreshed', () => {
  const refresh = async (from: string, to: string): Promise<() => Promise<void>> => {
    await previewFor(composer(), from);
    let answer = (): void => undefined;
    net.gate = new Promise<void>((ok) => (answer = ok));
    typeInto(composer(), to);
    await vi.advanceTimersByTimeAsync(COMPOSE_DEBOUNCE_MS + 10);
    expect(ui.state).toBe('loading');
    return async () => {
      answer();
      await vi.advanceTimersByTimeAsync(0);
    };
  };

  it('Escape closes it for good: the answer does not bring it back', async () => {
    const answer = await refresh('gracias a todos por venir', 'gracias a todos por venir hoy');
    composer().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(ui.state).toBe('hidden');
    await answer();
    expect(ui.state).toBe('hidden');
  });

  it('Tab stays in the box, inserts nothing old and asks nothing twice', async () => {
    const answer = await refresh('hoy empezamos un poco tarde', 'hoy empezamos un poco tarde amigos');
    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    composer().dispatchEvent(tab);
    composer().dispatchEvent(new KeyboardEvent('keyup', { key: 'Tab', bubbles: true }));
    await vi.advanceTimersByTimeAsync(COMPOSE_DEBOUNCE_MS + 10);
    expect(tab.defaultPrevented).toBe(true);
    expect(ui.inserted).toEqual([]);
    expect(net.asked).toHaveLength(2);
    await answer();
    pressTab(composer());
    expect(ui.inserted).toEqual(['EN[hoy empezamos un poco tarde amigos]']);
  });

  it('switched off and on again in another language, it asks again and drops the old answer', async () => {
    const answer = await refresh('esta noche jugamos todos juntos', 'esta noche jugamos todos juntos amigos');
    const base = { ...defaultSettings(), showComposerChip: false };
    controller!.updateSettings({ ...base, composeEnabled: false, composeTargetLang: 'en' });
    controller!.updateSettings({ ...base, composeEnabled: false, composeTargetLang: 'fr' });
    controller!.updateSettings({ ...base, composeEnabled: true, composeTargetLang: 'fr' });
    await vi.advanceTimersByTimeAsync(COMPOSE_DEBOUNCE_MS + 10);
    await answer();
    expect(net.asked).toHaveLength(3);
    pressTab(composer());
    expect(ui.inserted).toEqual(['FR[esta noche jugamos todos juntos amigos]']);
  });
});

describe('a chat command in the box', () => {
  it.each(['/w some_user hola amigo como estas', '/ban some_user por decir tonterias', '!sr la cancion'])(
    'is never sent to an engine nor replaced: %s',
    async (command) => {
      const el = composer();
      typeInto(el, command);
      await vi.advanceTimersByTimeAsync(COMPOSE_DEBOUNCE_MS + 10);
      expect(ui.state).toBe('hidden');
      pressTab(el);
      await vi.advanceTimersByTimeAsync(COMPOSE_DEBOUNCE_MS + 10);
      expect(net.asked).toEqual([]);
      expect(ui.inserted).toEqual([]);
    },
  );

  it.each([
    ['/me ', 'saluda a todos los amigos'],
    ['!tts ', 'hola amigo como estas hoy'],
  ])('keeps %s as typed and translates the sentence behind it', async (command, sentence) => {
    const el = composer();
    await previewFor(el, command + sentence);
    expect(net.asked).toEqual([sentence]);
    pressTab(el);
    expect(ui.inserted).toEqual([`${command}EN[${sentence}]`]);
    // The sentence alone is what was remembered: no second question, with or without a command.
    await previewFor(el, sentence);
    pressTab(el);
    await previewFor(el, `!say ${sentence}`);
    pressTab(el);
    expect(net.asked).toEqual([sentence]);
    expect(ui.inserted.slice(1)).toEqual([`EN[${sentence}]`, `!say EN[${sentence}]`]);
  });

  it('shows nothing when the engine hands the sentence back as it was', async () => {
    net.echo = true;
    const el = composer();
    for (let i = 0; i < 2; i++) {
      // The second time around, the answer comes from the memory.
      typeInto(el, '/me saluda a los nuevos amigos');
      await vi.advanceTimersByTimeAsync(COMPOSE_DEBOUNCE_MS + 10);
      expect(ui.state).toBe('hidden');
      typeInto(el, '');
      await vi.advanceTimersByTimeAsync(COMPOSE_DEBOUNCE_MS + 10);
    }
    expect(net.asked).toEqual(['saluda a los nuevos amigos']);
  });

  it('gives the preview back once the command is taken off', async () => {
    const el = composer();
    await previewFor(el, 'buenos dias amigo mio');
    typeInto(el, '/w some_user buenos dias amigo mio');
    await vi.advanceTimersByTimeAsync(COMPOSE_DEBOUNCE_MS + 10);
    expect(ui.state).toBe('hidden');
    await previewFor(el, 'buenos dias amigo mio');
  });

  // The preview of the older text is still up while the command is being typed in front of it.
  it('is not replaced by the preview of the text it was added to', async () => {
    const el = composer();
    await previewFor(el, 'buenas tardes amigo mio');
    net.asked = [];
    typeInto(el, '/w some_user buenas tardes amigo mio');
    pressTab(el);
    await vi.advanceTimersByTimeAsync(COMPOSE_DEBOUNCE_MS + 10);
    expect(ui.inserted).toEqual([]);
    expect(net.asked).toEqual([]);
    expect(ui.state).toBe('hidden');
  });
});

// P24: every click in the window read the composer with innerText, a forced layout.
describe('clicks in the window', () => {
  it('read the composer only when what it holds has changed', async () => {
    const el = document.querySelector<HTMLElement>('#composer')!;
    await previewFor(el, 'hola amigos');
    ui.reads = 0;
    document.body.click();
    document.body.click();
    await vi.advanceTimersByTimeAsync(COMPOSE_DEBOUNCE_MS + 10);
    expect(ui.reads).toBe(0);
    // The emote picker puts something in the box without a key: that click still reads.
    el.textContent = 'hola amigos Kappa';
    document.body.click();
    await vi.advanceTimersByTimeAsync(COMPOSE_DEBOUNCE_MS + 10);
    expect(ui.reads).toBeGreaterThan(0);
  });
});

// A stop that landed on a pending check left its timer set, and the guard then skipped every later one.
describe('a stop while the composer is being looked for', () => {
  it('still binds the next channel composer', async () => {
    document.body.append(document.createElement('i'));
    await Promise.resolve();
    controller!.stop();
    controller!.start();
    document.body.innerHTML = '<div id="composer" contenteditable="true"></div>';
    await vi.advanceTimersByTimeAsync(2_000);
    await previewFor(composer(), 'hola amigo como estas');
  });
});

describe('what an engine must not touch', () => {
  /** What Tab puts in the box for `typed`, `answer` being the engine's to the words it is asked. */
  const inserted = async (typed: string, answer: (asked: string) => string): Promise<string | undefined> => {
    net.answer = answer;
    await previewFor(composer(), typed);
    pressTab(composer());
    return ui.inserted.at(-1);
  };

  it.each([
    ['rejoins discord.gg/abcXYZ pour jouer avec nous', 'join discord.gg/abcXYZ to play with us'],
    ['rejoins https://discord.gg/abcXYZ pour jouer avec nous', 'join https://discord.gg/abcXYZ to play with us'],
  ])('sends the words of "%s" without the link, which stays whole and in place', async (typed, wanted) => {
    expect(await inserted(typed, (asked) => asked.replace('rejoins', 'join').replace('pour jouer avec nous', 'to play with us'))).toBe(wanted);
    expect(net.asked.at(-1)).not.toMatch(/discord|abc|XYZ/);
  });

  // MyMemory, which answers when Google does not, pulls a placeholder apart, drops it or glues it to a word.
  const number = (asked: string): string => /\d+/.exec(asked)![0];
  it.each([
    ['@some_user no vas a ganar hoy', (n: string) => `⟧ you won't win today ⟦${n}`, "@some_user you won't win today"],
    ['@some_user no vas a ganar mañana', () => "you won't win tomorrow", "@some_user you won't win tomorrow"],
    ['mira https://example.com/abc ahora mismo', (n: string) => `look ⟦${n}⟧right now`, 'look https://example.com/abc right now'],
  ])('puts back what the engine did with the place of "%s"', async (typed, answer, wanted) => {
    expect(await inserted(typed, (asked) => answer(number(asked)))).toBe(wanted);
  });

  it('keeps FACEIT, which an engine translates', async () => {
    controller!.updateSettings({ ...defaultSettings(), composeEnabled: true, composeTargetLang: 'pt', showComposerChip: false });
    const engine = (asked: string): string => asked.replace('i hate', 'odeio').replace('so much', 'tanto').replace(/faceit/i, 'encarar');
    expect(await inserted('i hate faceit so much', engine)).toBe('odeio FACEIT tanto');
    expect(net.asked.at(-1)).not.toMatch(/faceit/i);
  });

  it('offers nothing when no word came back, only pieces of a place', async () => {
    net.answer = () => '⟧ ⟦2';
    typeInto(composer(), '@some_user no vas a ganar hoy [emote:1:KEKW]');
    await vi.advanceTimersByTimeAsync(COMPOSE_DEBOUNCE_MS + 10);
    expect(net.asked).toHaveLength(1);
    expect(ui.state).toBe('hidden');
    pressTab(composer());
    expect(ui.inserted).toEqual([]);
  });

  it('adds the link of a line that has brackets of its own, which goes without it', async () => {
    expect(await inserted('mira ⟦esto⟧ https://example.com/abc amigos', (asked) => asked.replace('mira ⟦esto⟧', 'look at ⟦this⟧').replace('amigos', 'friends'))).toBe('look at ⟦this⟧ friends https://example.com/abc');
    expect(net.asked.at(-1)).toMatch(/^mira ⟦esto⟧ +amigos$/);
  });
});

// The worker refuses both cases; asking it anyway would leave a spinner, or send the draft out.
describe('when the preview is off', () => {
  const base = { ...defaultSettings(), composeEnabled: true, composeTargetLang: 'en', showComposerChip: true };
  const off = [
    ['on-device only', { engineMode: 'local-only' }],
    ['a room paused or not started', { enabled: false }],
  ] as const;

  it.each(off)('%s: asks nothing, shows nothing, and the chip says off', async (name, patch) => {
    controller!.updateSettings({ ...base, ...patch });
    // Its own text per case: the tab cache outlives a test and would answer without asking.
    typeInto(composer(), `donde esta la biblioteca ${name}`);
    await vi.advanceTimersByTimeAsync(COMPOSE_DEBOUNCE_MS + 10);
    expect(net.asked).toEqual([]);
    expect(ui.state).toBe('hidden');
    expect(ui.chip).toBe('off');
  });

  it.each(off)('%s: hides the preview on screen, and brings it back after', async (_name, patch) => {
    controller!.updateSettings(base);
    await previewFor(composer(), 'buenas tardes a todos');
    controller!.updateSettings({ ...base, ...patch });
    expect(ui.state).toBe('hidden');
    controller!.updateSettings(base);
    await vi.advanceTimersByTimeAsync(0);
    expect(ui.state).toBe('ready');
  });

  it('drops the answer of a request the pause overtook', async () => {
    controller!.updateSettings(base);
    let answer = (): void => undefined;
    net.gate = new Promise<void>((r) => (answer = r));
    typeInto(composer(), 'nos vemos en la proxima partida');
    await vi.advanceTimersByTimeAsync(COMPOSE_DEBOUNCE_MS + 10);
    // On its way: the panel shows nothing yet for a first translation.
    expect(net.asked).toEqual(['nos vemos en la proxima partida']);
    controller!.updateSettings({ ...base, enabled: false });
    answer();
    await vi.advanceTimersByTimeAsync(0);
    expect(ui.state).toBe('hidden');
  });
});

describe('a message of one character', () => {
  it.each(['好', '对', '네'])('is previewed when it is a word: %s', async (word) => {
    await previewFor(composer(), word);
    pressTab(composer());
    expect(ui.inserted).toEqual([`EN[${word}]`]);
  });

  it.each(['草', '哈', 'a'])('asks nothing for %s', async (sign) => {
    typeInto(composer(), sign);
    await vi.advanceTimersByTimeAsync(COMPOSE_DEBOUNCE_MS + 10);
    expect(ui.state).toBe('hidden');
    expect(net.asked).toEqual([]);
  });
});

// Chrome names the real key while an input method has it, with the code 229: Tab moves through its
// suggestions there, Escape drops them, Enter confirms the word.
describe('a key an input method has', () => {
  const press = (el: HTMLElement, init: KeyboardEventInit): KeyboardEvent => {
    const e = new KeyboardEvent('keydown', { ...init, bubbles: true, cancelable: true });
    el.dispatchEvent(e);
    return e;
  };
  const KEYS = [{ key: 'Tab', own: 9 }, { key: 'Enter', ctrlKey: true, own: 13 }, { key: 'Escape', own: 27 }];

  it.each(KEYS)('leaves $key to it, and keeps it from the site', async ({ own: _, ...init }) => {
    const el = composer();
    await previewFor(el, 'hola amigo como estas');
    let heard = 0;
    el.addEventListener('keydown', () => heard++);
    expect(press(el, { ...init, keyCode: 229, isComposing: true }).defaultPrevented).toBe(false);
    expect(ui.inserted).toEqual([]);
    expect(ui.state).toBe('ready');
    // The site blurs the box on Escape, and Ctrl+Enter sends the line as it is, untranslated.
    expect(heard).toBe(0);
  });

  // macOS binds nothing to Cmd+Enter, so Chrome never sends it a second time.
  it.each(['오늘 방송 정말 재미있어요', 'hôm nay anh chơi hay'])('inserts once on Cmd+Enter, after the open word closed: %s', async (text) => {
    const el = composer();
    await previewFor(el, text);
    expect(press(el, { key: 'Enter', metaKey: true, keyCode: 229, isComposing: true }).defaultPrevented).toBe(true);
    expect(ui.inserted).toEqual([]);
    await vi.advanceTimersByTimeAsync(100);
    expect(ui.inserted).toEqual([`EN[${text}]`]);
  });

  it('leaves a Japanese word still open to its suggestions, and inserts if that press closed it', async () => {
    const el = composer();
    await previewFor(el, '今日は日本');
    const word = (type: string, data: string) => el.dispatchEvent(Object.assign(new Event(type, { bubbles: true }), { data }));
    const held = { key: 'Enter', metaKey: true, keyCode: 229, isComposing: true };
    word('compositionupdate', '日本');
    press(el, held);
    await vi.advanceTimersByTimeAsync(100);
    expect(ui.inserted).toEqual([]);
    press(el, held);
    word('compositionend', '日本');
    await vi.advanceTimersByTimeAsync(100);
    expect(ui.inserted).toEqual(['EN[今日は日本]']);
  });

  // The press reaches us before the word it closes: inserting 60 ms later still landed in an open
  // Korean syllable, a Vietnamese tone or pinyin still in letters.
  const word = (el: HTMLElement, type: string, data: string) => el.dispatchEvent(Object.assign(new Event(type, { bubbles: true }), { data }));
  const held = { key: 'Enter', metaKey: true, keyCode: 229, isComposing: true };
  it.each([
    ['Korean', '오늘 방송 정말 재미있어', '어'],
    ['Vietnamese', 'hôm nay anh chơi hay', 'hay'],
    ['pinyin in letters', '今天 nihao', 'nihao'],
  ])('waits for a word still open in %s to close, then inserts once', async (_, text, open) => {
    const el = composer();
    await previewFor(el, text);
    word(el, 'compositionupdate', open);
    press(el, held);
    await vi.advanceTimersByTimeAsync(500);
    expect(ui.inserted).toEqual([]);
    word(el, 'compositionend', open);
    await vi.advanceTimersByTimeAsync(10);
    expect(ui.inserted).toEqual([`EN[${text}]`]);
    await vi.advanceTimersByTimeAsync(3_000);
    expect(ui.inserted).toHaveLength(1);
  });

  it('gives up on a word that stays open', async () => {
    const el = composer();
    await previewFor(el, '今天 nihao');
    word(el, 'compositionupdate', 'nihao');
    press(el, held);
    await vi.advanceTimersByTimeAsync(3_000);
    word(el, 'compositionend', 'nihao');
    await vi.advanceTimersByTimeAsync(100);
    expect(ui.inserted).toEqual([]);
  });

  it('gives up when typing goes on before the word closes', async () => {
    const el = composer();
    await previewFor(el, '오늘 방송 정말 재미있어');
    word(el, 'compositionupdate', '어');
    press(el, held);
    await vi.advanceTimersByTimeAsync(100);
    press(el, { key: 'ㅇ', keyCode: 229, isComposing: true });
    word(el, 'compositionend', '어');
    await vi.advanceTimersByTimeAsync(100);
    expect(ui.inserted).toEqual([]);
  });

  it('inserts the translation of what the word became, once it is here', async () => {
    const el = composer();
    await previewFor(el, '今天 nihao');
    word(el, 'compositionupdate', 'nihao');
    press(el, held);
    await vi.advanceTimersByTimeAsync(100);
    el.textContent = '今天 你好';
    word(el, 'compositionend', '你好');
    await vi.advanceTimersByTimeAsync(10);
    expect(ui.inserted).toEqual(['EN[今天 你好]']);
  });

  it('gives up when a key comes before the press had time to look', async () => {
    const el = composer();
    await previewFor(el, '오늘 방송 정말 재미있어');
    word(el, 'compositionupdate', '어');
    press(el, held);
    await vi.advanceTimersByTimeAsync(30);
    press(el, { key: 'ㅇ', keyCode: 229, isComposing: true });
    word(el, 'compositionend', '어');
    word(el, 'compositionupdate', 'ㅇ');
    await vi.advanceTimersByTimeAsync(500);
    word(el, 'compositionend', 'ㅇ');
    await vi.advanceTimersByTimeAsync(100);
    expect(ui.inserted).toEqual([]);
  });

  it('pays no attention to a word written in another field', async () => {
    const el = composer();
    await previewFor(el, '오늘 방송 정말 재미있어');
    const other = document.body.appendChild(document.createElement('input'));
    word(el, 'compositionupdate', '어');
    press(el, held);
    await vi.advanceTimersByTimeAsync(100);
    word(other, 'compositionupdate', '검');
    word(other, 'compositionend', '검');
    await vi.advanceTimersByTimeAsync(100);
    expect(ui.inserted).toEqual([]);
    word(el, 'compositionend', '어');
    await vi.advanceTimersByTimeAsync(10);
    expect(ui.inserted).toEqual(['EN[오늘 방송 정말 재미있어]']);
  });

  // The site wipes the panel and leaves the box: rebinding to the same box forgot the word still open in it.
  it('keeps the open word when only the panel was wiped', async () => {
    const el = composer();
    await previewFor(el, '今日は日本');
    word(el, 'compositionupdate', '日本');
    ui.mounted = false;
    document.body.append(document.createElement('i'));
    await vi.advanceTimersByTimeAsync(600);
    expect(ui.mounted).toBe(true);
    expect(ui.state).toBe('ready');
    press(el, held);
    await vi.advanceTimersByTimeAsync(100);
    expect(ui.inserted).toEqual([]);
  });

  it('forgets the open word of a box that was replaced', async () => {
    word(composer(), 'compositionupdate', '日本');
    composer().remove();
    document.body.insertAdjacentHTML('beforeend', '<div id="composer" contenteditable="true"></div>');
    await vi.advanceTimersByTimeAsync(600);
    const el = composer();
    await previewFor(el, '今日は日本');
    press(el, held);
    await vi.advanceTimersByTimeAsync(100);
    expect(ui.inserted).toEqual(['EN[今日は日本]']);
  });

  // Closed before the 60 ms look: the preview is of the letters, and only a translation was asked, never inserted.
  it.each([
    ['at once', 10],
    ['just before the look', 59],
  ])('inserts what the word became when it closed right after the press, %s', async (_, closes) => {
    const el = composer();
    await previewFor(el, '今天 nihao');
    word(el, 'compositionupdate', 'nihao');
    press(el, held);
    await vi.advanceTimersByTimeAsync(closes);
    typeInto(el, '今天 你好');
    word(el, 'compositionend', '你好');
    await vi.advanceTimersByTimeAsync(3_000);
    expect(ui.inserted).toEqual(['EN[今天 你好]']);
  });

  /** A Cmd+Enter that closed pinyin into Han, whose translation is on its way until the returned call. */
  const awaited = async (el: HTMLElement): Promise<() => Promise<void>> => {
    await previewFor(el, '今天 nihao');
    let answer = (): void => undefined;
    net.gate = new Promise<void>((ok) => (answer = ok));
    word(el, 'compositionupdate', 'nihao');
    press(el, held);
    await vi.advanceTimersByTimeAsync(100);
    el.textContent = '今天 你好';
    word(el, 'compositionend', '你好');
    await vi.advanceTimersByTimeAsync(10);
    expect(net.asked.at(-1)).toBe('今天 你好');
    expect(ui.inserted).toEqual([]);
    return async () => {
      answer();
      await vi.advanceTimersByTimeAsync(10);
    };
  };

  it('keeps waiting for the translation when Cmd+Enter is pressed again', async () => {
    const el = composer();
    const answer = await awaited(el);
    expect(press(el, { key: 'Enter', metaKey: true, keyCode: 13 }).defaultPrevented).toBe(true);
    await answer();
    expect(ui.inserted).toEqual(['EN[今天 你好]']);
    await vi.advanceTimersByTimeAsync(3_000);
    expect(ui.inserted).toHaveLength(1);
  });

  it('keeps the press when Cmd+Enter comes again before the first one had time to look', async () => {
    const el = composer();
    await previewFor(el, '今天 nihao');
    word(el, 'compositionupdate', 'nihao');
    press(el, held);
    await vi.advanceTimersByTimeAsync(10);
    typeInto(el, '今天 你好');
    word(el, 'compositionend', '你好');
    press(el, { key: 'Enter', metaKey: true, keyCode: 13 });
    await vi.advanceTimersByTimeAsync(1_000);
    expect(ui.inserted).toEqual(['EN[今天 你好]']);
  });

  // The site can wipe the panel meanwhile: it comes back hidden until the answer, and Ctrl/Cmd+Enter may send the line there.
  it('keeps waiting on a second Cmd+Enter while the panel is hidden, and keeps the key from the site', async () => {
    const el = composer();
    const answer = await awaited(el);
    ui.state = 'hidden';
    expect(press(el, { key: 'Enter', metaKey: true, keyCode: 13 }).defaultPrevented).toBe(true);
    await answer();
    expect(ui.inserted).toEqual(['EN[今天 你好]']);
  });

  it('still gives up on another key while the translation is on its way', async () => {
    const el = composer();
    const answer = await awaited(el);
    press(el, { key: 'a', keyCode: 65 });
    await answer();
    expect(ui.inserted).toEqual([]);
  });

  // Inserting focuses the box: up to 3 s after the press, it took the caret back from the field just clicked.
  it('gives up when the caret leaves the box while the translation is on its way', async () => {
    const el = composer();
    const other = document.body.appendChild(document.createElement('input'));
    el.focus();
    const answer = await awaited(el);
    other.focus();
    await answer();
    expect(ui.inserted).toEqual([]);
  });

  it.each([
    ['before the press had time to look', 10],
    ['while the word is still open', 100],
  ])('gives up when the caret leaves the box %s', async (_, leaves) => {
    const el = composer();
    const other = document.body.appendChild(document.createElement('input'));
    el.focus();
    await previewFor(el, '오늘 방송 정말 재미있어');
    word(el, 'compositionupdate', '어');
    press(el, held);
    await vi.advanceTimersByTimeAsync(leaves);
    // Leaving closes the word first.
    word(el, 'compositionend', '어');
    other.focus();
    await vi.advanceTimersByTimeAsync(500);
    expect(ui.inserted).toEqual([]);
  });

  it('forgets the press once the preview was clicked: the translation is not translated in turn', async () => {
    const el = composer();
    await previewFor(el, '오늘 방송 정말 재미있어');
    word(el, 'compositionupdate', '어');
    press(el, held);
    await vi.advanceTimersByTimeAsync(100);
    ui.onInsert?.();
    typeInto(el, 'nos vemos luego en el directo');
    word(el, 'compositionend', '어');
    await vi.advanceTimersByTimeAsync(3_000);
    expect(ui.inserted).toEqual(['EN[오늘 방송 정말 재미있어]']);
  });

  // No suggestions to walk: the last word stays open until the next key, which the method gives back.
  // On macOS the same press comes twice, held then given back. Inserting on the first one closed the
  // preview, and the second one, a plain Tab, left the box.
  describe.each([
    ['Korean', '오늘 방송 정말 재미있어요 lol'],
    ['Vietnamese', 'hôm nay chơi hay quá'],
    ['Vietnamese, a last word without an accent, after Chinese', '你好 hôm nay anh chơi hay'],
  ])('%s', (_, text) => {
    it.each(KEYS)('acts once on $key, when it is given back', async ({ own, ...init }) => {
      const el = composer();
      await previewFor(el, text);
      press(el, { ...init, keyCode: 229, isComposing: true });
      expect(ui.state).toBe('ready');
      expect(press(el, { ...init, keyCode: own }).defaultPrevented).toBe(true);
      if (init.key === 'Escape') expect(ui.state).toBe('hidden');
      else expect(ui.inserted).toEqual([`EN[${text}]`]);
    });
  });
});

describe('an input method composing', () => {
  it('keeps its Tab', async () => {
    const el = composer();
    await previewFor(el, 'que buena jugada hermano');
    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true, isComposing: true, keyCode: 229 });
    el.dispatchEvent(tab);
    expect(ui.inserted).toEqual([]);
    expect(tab.defaultPrevented).toBe(false);
  });
});

describe('the mouse menu', () => {
  it('previews a text pasted without a key', async () => {
    const el = composer();
    el.dispatchEvent(new Event('paste'));
    el.textContent = 'que tal va la partida amigos';
    await vi.advanceTimersByTimeAsync(COMPOSE_DEBOUNCE_MS + 10);
    expect(ui.state).toBe('ready');
    expect(net.asked).toEqual(['que tal va la partida amigos']);
  });

  it('takes the preview down once the text is cut', async () => {
    const el = composer();
    await previewFor(el, 'nos vemos luego en el directo');
    el.dispatchEvent(new Event('cut'));
    el.textContent = '';
    await vi.advanceTimersByTimeAsync(COMPOSE_DEBOUNCE_MS + 10);
    expect(ui.state).toBe('hidden');
  });
});

describe('the ends of what was typed', () => {
  // The caches of the chat read "hola", "hola!" and "hola 😂" as one line. Reading the chat that costs
  // nothing, but here the answer replaces the words in the box: the emoji added last was lost on Tab.
  it.each(['hola amigo como estas 😂', 'hola amigo como estas...', 'HOLA AMIGO COMO ESTAS'])('inserts the translation of "%s", not of the text before it', async (text) => {
    const el = composer();
    await previewFor(el, 'hola amigo como estas');
    await previewFor(el, text);
    pressTab(el);
    expect(ui.inserted).toEqual([`EN[${text}]`]);
  });

  it('asks the worker for these very words, and keeps the draft out of its cache', async () => {
    await previewFor(composer(), 'que tal la gente');
    expect(net.last).toMatchObject({ noCache: true, skipCacheWrite: true });
  });

  it('does not ask twice for a text typed again', async () => {
    const el = composer();
    await previewFor(el, 'nos vemos luego');
    await previewFor(el, 'nos vemos luego ya');
    await previewFor(el, 'nos vemos luego');
    expect(net.asked).toEqual(['nos vemos luego', 'nos vemos luego ya']);
  });

  // An emoji added, then taken off while its own translation was on the way: the text read as unchanged,
  // that answer was dropped, and the panel stayed on "…" with Tab and Ctrl+Enter back to the site.
  it('gives back the preview of a text come back to before the answer for the next one', async () => {
    const el = composer();
    await previewFor(el, 'hola amigo como estas');
    let answer = (): void => undefined;
    net.gate = new Promise<void>((ok) => (answer = ok));
    typeInto(el, 'hola amigo como estas 😂');
    await vi.advanceTimersByTimeAsync(COMPOSE_DEBOUNCE_MS + 10);
    expect(ui.state).toBe('loading');
    await previewFor(el, 'hola amigo como estas');
    answer();
    await vi.advanceTimersByTimeAsync(0);
    expect(ui.state).toBe('ready');
    pressTab(el);
    expect(ui.inserted).toEqual(['EN[hola amigo como estas]']);
    expect(net.asked).toHaveLength(2);
  });
});

// "bon stream" came back as 본 스트림: with no source named, the engine took it for English and spelled it.
describe('a short line whose language nobody names', () => {
  const start = async (text: string, detects: string, over: Partial<ReturnType<typeof defaultSettings>> = {}) => {
    controller?.stop();
    net.hints = [];
    net.detects = detects;
    const el = composer();
    controller = new ComposeController({ ...defaultSettings(), targetLang: 'fr', composeTargetLang: 'ko', ...over });
    controller.start();
    await previewFor(el, text);
    await vi.advanceTimersByTimeAsync(0);
    return net.hints;
  };
  afterEach(() => {
    net.detects = net.second = undefined;
    net.provider = 'google';
  });
  const said = (translatedText: string) => async () => ({ type: 'translate.result', payload: { ok: true, result: { translatedText, detectedLang: 'fr', provider: 'google' } } });

  it.each([
    ['failed', () => Promise.reject(new Error('gone')), 'ko'],
    ['never came', () => new Promise(() => undefined), 'ko'],
    ['is spelled out itself', said('プチストリーム'), 'ja'],
  ])('keeps the first answer when the second %s', async (_, second, composeTargetLang) => {
    net.second = second;
    controller?.stop();
    net.detects = 'en';
    const el = composer();
    controller = new ComposeController({ ...defaultSettings(), targetLang: 'fr', composeTargetLang });
    controller.start();
    typeInto(el, 'petit stream');
    await vi.advanceTimersByTimeAsync(COMPOSE_DEBOUNCE_MS + 2_000);
    expect(ui.state).toBe('ready');
    pressTab(el);
    expect(ui.inserted).toEqual([`${composeTargetLang.toUpperCase()}[petit stream]`]);
  });

  it('is asked again in the language the user reads', async () => {
    expect(await start('petit stream', 'en')).toEqual([undefined, 'fr']);
    expect(await start('que noob', 'en', { targetLang: 'es' })).toEqual([undefined, 'es']);
  });
  it('is not when the engine named a real language, or the line is sure', async () => {
    expect(await start('que pena', 'es')).toEqual([undefined]);
    expect(await start('good game', 'en')).toEqual(['en']);
    // Written in Latin letters, and rightly named.
    expect(await start('kya haal hai', 'hi')).toHaveLength(1);
  });
  // The second try depends on the language the user reads: a draft kept under another one is not reused.
  it('is asked again once the user reads another language', async () => {
    net.second = said('FR[petit stream]');
    const settings = { ...defaultSettings(), targetLang: 'fr', composeTargetLang: 'ko' };
    await start('petit stream', 'en', settings);
    controller!.updateSettings({ ...settings, targetLang: 'es' });
    await previewFor(composer(), 'otra cosa');
    net.hints = [];
    await previewFor(composer(), 'petit stream');
    expect(net.hints).toEqual([undefined, 'es']);
  });
  // The first answer is only a stand-in there: kept, it came back by sound each time in this tab.
  it.each([
    ['came too late', () => new Promise(() => undefined), 0],
    ['failed', () => Promise.reject(new Error('gone')), 0],
    ['was refused by the service', async () => ({ type: 'translate.result', payload: { ok: false, error: { code: 'saturated', message: '' } } }), 0],
    ['was refused by the limiter', said('좋은 방송'), 29],
  ])('is asked again on the same line when the second try %s', async (_, second, spent) => {
    controller?.stop();
    const el = composer();
    controller = new ComposeController({ ...defaultSettings(), targetLang: 'fr', composeTargetLang: 'ko' });
    controller.start();
    for (let i = 0; i < spent; i++) (controller as unknown as { limiter: { tryAcquire(): boolean } }).limiter.tryAcquire();
    net.detects = 'en';
    net.second = second;
    typeInto(el, 'petit stream');
    await vi.advanceTimersByTimeAsync(COMPOSE_DEBOUNCE_MS + 2_000);
    expect(ui.state).toBe('ready');
    net.second = said('작은 방송');
    await vi.advanceTimersByTimeAsync(60_000);
    await previewFor(el, 'otra cosa');
    net.hints = [];
    await previewFor(el, 'petit stream');
    expect(net.hints).toEqual([undefined, 'fr']);
    pressTab(el);
    expect(ui.inserted).toEqual(['작은 방송']);
  });
  // Measured on Google only, and DeepL's characters are given once.
  it.each(['deepl', 'mymemory', 'lingva'])('is not asked twice when %s answered', async (provider) => {
    net.provider = provider;
    expect(await start('insane aim', 'en')).toEqual([undefined]);
  });
  it('keeps the first answer when another engine stood in for Google on the second try', async () => {
    net.second = async () => ({ type: 'translate.result', payload: { ok: true, result: { translatedText: '미친 목표', detectedLang: 'fr', provider: 'deepl' } } });
    await start('insane aim', 'en');
    pressTab(composer());
    expect(ui.inserted).toEqual(['KO[insane aim]']);
  });
  it('is asked in the language read when the line left, and kept under it', async () => {
    const settings = { ...defaultSettings(), targetLang: 'fr', composeTargetLang: 'ko' };
    await start('otra cosa', 'es', settings);
    net.detects = 'en';
    net.hints = [];
    net.second = said('작은 방송');
    let answer = (): void => undefined;
    net.gate = new Promise<void>((ok) => (answer = ok));
    typeInto(composer(), 'petit stream');
    await vi.advanceTimersByTimeAsync(COMPOSE_DEBOUNCE_MS + 10);
    controller!.updateSettings({ ...settings, targetLang: 'es' });
    answer();
    await vi.advanceTimersByTimeAsync(0);
    expect(net.hints).toEqual([undefined, 'fr']);
    net.gate = undefined;
    await previewFor(composer(), 'otra cosa');
    controller!.updateSettings(settings);
    net.hints = [];
    await previewFor(composer(), 'petit stream');
    expect(net.hints).toEqual([]);
    pressTab(composer());
    expect(ui.inserted).toEqual(['작은 방송']);
  });
  it('is not where it was measured to help nobody', async () => {
    expect(await start('nice hat', 'en', { targetLang: 'de' })).toEqual([undefined]);
    expect(await start('petit stream', 'en', { composeTargetLang: 'es' })).toEqual([undefined]);
  });
});

describe('coming back to a text whose preview was put away', () => {
  it('gives its preview back after a stop on a text with nothing to translate', async () => {
    const el = composer();
    for (const other of ['hello everyone, I am watching this stream with my friends tonight', 'h']) {
      await previewFor(el, 'hola amigo como estas');
      typeInto(el, other);
      await vi.advanceTimersByTimeAsync(COMPOSE_DEBOUNCE_MS + 10);
      expect(ui.state).toBe('hidden');
      await previewFor(el, 'hola amigo como estas');
    }
  });
});

describe('the language button in the box', () => {
  it('comes and goes with its setting, without a reload', () => {
    const base = { ...defaultSettings(), composeEnabled: true, composeTargetLang: 'en' };
    ui.chipUp = false;
    controller!.updateSettings({ ...base, showComposerChip: true });
    expect(ui.chipUp).toBe(true);
    controller!.updateSettings({ ...base, showComposerChip: false });
    expect(ui.chipUp).toBe(false);
  });
});

describe('one word already in the language of the chat', () => {
  const typed = async (text: string, composeTargetLang: string): Promise<string[]> => {
    controller!.updateSettings({ ...defaultSettings(), composeEnabled: true, composeTargetLang, showComposerChip: false });
    const before = net.asked.length;
    typeInto(composer(), text);
    await vi.advanceTimersByTimeAsync(COMPOSE_DEBOUNCE_MS + 10);
    return net.asked.slice(before);
  };
  it.each([['dommage', 'fr'], ['Dobranoc!', 'pl']])('asks nothing for "%s"', async (word, lang) => expect(await typed(word, lang)).toEqual([]));
  it('still asks for it in another language', async () => expect(await typed('dommage', 'pl')).toEqual(['dommage']));
});

// The box holds what was typed until the worker has written it: 120 to 440 ms when it was asleep.
describe('a key that sends, pressed while the translation is still being written', () => {
  const press = (init: KeyboardEventInit): boolean => {
    const e = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, ...init });
    composer().dispatchEvent(e);
    return e.defaultPrevented;
  };

  it('is held back, then the site’s again once the words are there', async () => {
    let done = (): void => undefined;
    ui.write = new Promise<void>((ok) => (done = ok));
    await previewFor(composer(), 'hola amigo como estas');
    pressTab(composer());
    expect([press({}), press({ ctrlKey: true }), press({ metaKey: true })]).toEqual([true, true, true]);
    expect(press({ shiftKey: true })).toBe(false);
    done();
    await vi.advanceTimersByTimeAsync(0);
    expect(press({})).toBe(false);
  });

  it('is given up when the preview stops, off or away from the chat', async () => {
    ui.write = new Promise<void>(() => undefined);
    await previewFor(composer(), 'hola amigo como estas');
    pressTab(composer());
    ui.abandoned = 0;
    controller!.stop();
    expect(ui.abandoned).toBe(1);
    controller!.start();
    expect(press({})).toBe(false);
  });

  it('is not held in the box of the next channel', async () => {
    ui.write = new Promise<void>(() => undefined);
    await previewFor(composer(), 'hola amigo como estas');
    pressTab(composer());
    expect(press({})).toBe(true);
    const next = composer().cloneNode() as HTMLElement;
    composer().replaceWith(next);
    ui.abandoned = 0;
    // As the page watcher finds it.
    await vi.advanceTimersByTimeAsync(600);
    expect(ui.abandoned).toBe(1);
    expect(press({})).toBe(false);
  });

  it('holds a click on the send button too, and only that one', async () => {
    document.body.insertAdjacentHTML('beforeend', '<yt-live-chat-message-input-renderer><div id="send-button"><button><svg></svg></button></div></yt-live-chat-message-input-renderer><button id="other"></button>');
    const sent = vi.fn();
    document.body.addEventListener('click', sent);
    const click = (at: string): void => void document.querySelector(at)!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    let done = (): void => undefined;
    ui.write = new Promise<void>((ok) => (done = ok));
    await previewFor(composer(), 'hola amigo como estas');
    pressTab(composer());
    click('button svg');
    expect(sent).not.toHaveBeenCalled();
    click('#other');
    expect(sent).toHaveBeenCalledTimes(1);
    done();
    await vi.advanceTimersByTimeAsync(0);
    click('button svg');
    expect(sent).toHaveBeenCalledTimes(2);
    document.body.removeEventListener('click', sent);
  });

  it('is given up when translation is paused', async () => {
    ui.write = new Promise<void>(() => undefined);
    await previewFor(composer(), 'hola amigo como estas');
    pressTab(composer());
    ui.abandoned = 0;
    controller!.updateSettings({ ...defaultSettings(), composeTargetLang: 'en', showComposerChip: false, targetLang: 'fr' });
    expect(ui.abandoned).toBe(0);
    controller!.updateSettings({ ...defaultSettings(), composeTargetLang: 'en', showComposerChip: false, targetLang: 'fr', enabled: false });
    expect(ui.abandoned).toBe(1);
    expect(press({})).toBe(false);
    // Back on, the same words get their preview again.
    controller!.updateSettings({ ...defaultSettings(), composeTargetLang: 'en', showComposerChip: false, targetLang: 'fr' });
    composer().dispatchEvent(new KeyboardEvent('keyup', { key: 'Shift', bubbles: true }));
    await vi.advanceTimersByTimeAsync(COMPOSE_DEBOUNCE_MS + 10);
    expect(ui.state).toBe('ready');
  });

  it('is still held 2 s in while a slow write is on its way', async () => {
    let answer = (): void => undefined;
    ui.write = new Promise<void>((ok) => (answer = ok));
    await previewFor(composer(), 'hola amigo como estas');
    pressTab(composer());
    await vi.advanceTimersByTimeAsync(2_000);
    expect(press({})).toBe(true);
    answer();
    await vi.advanceTimersByTimeAsync(0);
    expect(press({})).toBe(false);
  });

  it('is given back after a moment when the write is never answered', async () => {
    ui.write = new Promise<void>(() => undefined);
    await previewFor(composer(), 'hola amigo como estas');
    pressTab(composer());
    await vi.advanceTimersByTimeAsync(3_100);
    expect(press({})).toBe(false);
  });

  it('passes as before when the write was immediate', async () => {
    await previewFor(composer(), 'hola amigo como estas');
    pressTab(composer());
    expect(press({})).toBe(false);
  });
});
