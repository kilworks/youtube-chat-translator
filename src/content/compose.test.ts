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
}));
const net = vi.hoisted(() => ({ asked: [] as string[], gate: undefined as Promise<void> | undefined }));

// The panel and the network are faked; what is under test is when the
// controller decides to insert, and what.
vi.mock('./composeUi', () => ({
  insertIntoComposer: (_el: HTMLElement, text: string) => void ui.inserted.push(text),
  isComposePreviewMounted: () => true,
  isComposePreviewVisible: () => ui.state === 'ready',
  isSuggestionOpen: () => false,
  mountComposePreview: (_el: HTMLElement, _lang: string, h: { onInsert: () => void }) => void (ui.onInsert = h.onInsert),
  readComposerText: (el: HTMLElement) => (ui.reads++, el.textContent ?? ''),
  setComposeTargetLang: () => undefined,
  setComposeThrottle: () => undefined,
  unmountComposePreview: () => void (ui.state = 'hidden'),
  updateComposePreview: (s: { kind: string }) => void (ui.state = s.kind),
  setComposeInsertKey: () => undefined,
  noteComposeInserted: () => undefined,
}));
vi.mock('./langChip', () => ({
  mountLangChip: () => undefined,
  unmountLangChip: () => undefined,
  updateLangChip: (s: { mode: string }) => void (ui.chip = s.mode),
}));
vi.mock('./usage', () => ({ countUsage: () => undefined }));
vi.mock('./selectors', async (orig) => ({
  ...(await orig<typeof Selectors>()),
  findComposer: () => document.querySelector<HTMLElement>('#composer'),
}));
vi.mock('~/shared/messages', () => ({
  send: async (m: { payload: { text: string; targetLang: string } }) => {
    net.asked.push(m.payload.text);
    const lang = m.payload.targetLang.toUpperCase();
    await net.gate;
    return {
      type: 'translate.result',
      payload: { ok: true, result: { translatedText: `${lang}[${m.payload.text}]`, provider: 'google', cached: false } },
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
  net.asked = [];
  net.gate = undefined;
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
    expect(ui.state).toBe('loading');
    controller!.updateSettings({ ...base, enabled: false });
    answer();
    await vi.advanceTimersByTimeAsync(0);
    expect(ui.state).toBe('hidden');
  });
});

describe('an input method composing', () => {
  it('keeps its Tab', async () => {
    const el = composer();
    await previewFor(el, 'que buena jugada hermano');
    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true, isComposing: true });
    el.dispatchEvent(tab);
    expect(ui.inserted).toEqual([]);
    expect(tab.defaultPrevented).toBe(false);
  });
});
