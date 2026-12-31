import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { toastSpy, sendSpy } = vi.hoisted(() => ({ toastSpy: vi.fn(), sendSpy: vi.fn() }));
vi.mock('./injector', () => ({ showToast: toastSpy }));
vi.mock('~/shared/messages', () => ({ send: sendSpy }));

import { writeToYouTubeComposer } from '~/background/youtubeWrite';
import { emotesEnNoms, motsPourMoteur } from './composeLogic';
import { abandonWrite, insertIntoComposer, isComposePreviewVisible, isSuggestionOpen, mountComposePreview, readComposerText, unmountComposePreview, updateComposePreview } from './composeUi';

const writeText = vi.fn(() => Promise.resolve());

beforeEach(() => {
  toastSpy.mockReset();
  sendSpy.mockReset();
  // No editor reachable in the page world unless a test says otherwise.
  sendSpy.mockResolvedValue({ type: 'error', payload: { message: 'no editor' } });
  writeText.mockReset();
  writeText.mockResolvedValue(undefined);
  vi.stubGlobal('navigator', { ...globalThis.navigator, clipboard: { writeText } });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('a mention in the preview', () => {
  it('is set apart from the Arabic or Hebrew words after it', () => {
    const box = document.body.appendChild(document.createElement('textarea'));
    mountComposePreview(box, 'ar', { onInsert: () => undefined });
    updateComposePreview({ kind: 'ready', text: '@viewer_23 مرحبا', provider: 'google' });
    const words = document.querySelector('.kt-compose-text');
    expect(words?.querySelector('bdi')?.textContent).toBe('@viewer_23');
    expect(words?.textContent).toBe('@viewer_23 مرحبا');
    unmountComposePreview();
  });
});

describe('a press on the preview', () => {
  /** How many times pressing the shown preview so inserted it, and whether the box kept the focus. */
  const press = (init: MouseEventInit): { inserted: number; focusKept: boolean } => {
    const onInsert = vi.fn();
    mountComposePreview(document.body.appendChild(document.createElement('textarea')), 'en', { onInsert });
    updateComposePreview({ kind: 'ready', text: 'hello', provider: 'google' });
    const event = new MouseEvent('mousedown', { bubbles: true, cancelable: true, ...init });
    document.querySelector('.kt-compose-text')!.dispatchEvent(event);
    unmountComposePreview();
    return { inserted: onInsert.mock.calls.length, focusKept: event.defaultPrevented };
  };

  it('inserts with the left button', () => {
    expect(press({ button: 0 })).toEqual({ inserted: 1, focusKept: true });
  });

  it.each([
    ['middle', 1],
    ['right', 2],
  ])('leaves the message alone with the %s button', (_, button) => {
    expect(press({ button })).toEqual({ inserted: 0, focusKept: true });
  });

  it('takes Ctrl and a click for the right button on a Mac, where it opens the menu', () => {
    expect(press({ button: 0, ctrlKey: true }).inserted).toBe(1);
    vi.stubGlobal('navigator', { platform: 'MacIntel' });
    expect(press({ button: 0, ctrlKey: true }).inserted).toBe(0);
    expect(press({ button: 0 }).inserted).toBe(1);
  });
});

describe('readComposerText', () => {
  it('reads a textarea value', () => {
    const el = document.createElement('textarea');
    el.value = 'bonjour';
    expect(readComposerText(el)).toBe('bonjour');
  });

  it('reads an input value', () => {
    const el = document.createElement('input');
    el.value = 'hola';
    expect(readComposerText(el)).toBe('hola');
  });

  it('reads a contenteditable as text', () => {
    const el = document.createElement('div');
    el.setAttribute('contenteditable', 'true');
    el.textContent = 'こんにちは';
    expect(readComposerText(el)).toBe('こんにちは');
  });

  // RECON/<config>/compose: an empty Slate block holds a zero-width no-break space.
  it('reads an empty Slate editor as empty', () => {
    const el = document.createElement('div');
    el.innerHTML =
      '<div data-slate-node="element"><span data-slate-node="text"><span data-slate-leaf="true"><span data-slate-zero-width="n" data-slate-length="0">\uFEFF<br></span></span></span></div>';
    expect(readComposerText(el).trim()).toBe('');
  });

  it('spells an emote drawn in the box as its name, one line per Slate block', () => {
    const el = document.createElement('div');
    el.innerHTML =
      '<div data-slate-node="element"><span data-slate-node="text">hola </span><img alt="Kappa"><span data-slate-node="text"> amigos</span></div>' +
      '<div data-slate-node="element"><span data-slate-node="text">dos</span></div>';
    expect(readComposerText(el)).toBe('hola Kappa amigos\ndos');
  });

  // The image as YouTube's own script draws it in the box (createEmoji, read on 2026-12-24).
  it('keeps the name of a custom emoji away from the engine, and a standard emoji as its character', () => {
    const el = document.createElement('div');
    el.innerHTML =
      'hola <img class="emoji" alt="loveheart" data-emoji-id="UCchannel/abc"> amigos ' +
      '<img class="emoji" alt="hand-pink-waving" data-emoji-id="UCkszU2WH9gy1mb0dV-11UJg/def"><img class="small-emoji emoji" alt="😀">';
    const read = readComposerText(el);
    expect(motsPourMoteur(read)).toBe('hola amigos 😀');
    expect(emotesEnNoms(read)).toBe('hola :_loveheart: amigos :hand-pink-waving:😀');
  });

  // YouTube's own editor ends its block with a zero-width space (community userscripts):
  // an empty box then held one character, and that character went to the engine.
  it('does not take the zero-width space of an editor for a typed character', () => {
    const el = document.createElement('div');
    el.textContent = '\u200b';
    expect(readComposerText(el)).toBe('');
    el.textContent = 'salut\u200b';
    expect(readComposerText(el)).toBe('salut');
  });

  it('returns empty string for an empty composer', () => {
    expect(readComposerText(document.createElement('div'))).toBe('');
  });
});

describe('the preview while a menu is open at the top of the chat', () => {
  it('stays on the composer', () => {
    vi.stubGlobal('innerHeight', 600);
    vi.stubGlobal('innerWidth', 402);
    document.body.innerHTML = '<div id="kt-float-lang-menu-list" role="listbox"></div><div id="input" contenteditable></div>';
    const composer = document.getElementById('input')!;
    document.getElementById('kt-float-lang-menu-list')!.getBoundingClientRect = () => new DOMRect(4, 60, 394, 340);
    composer.getBoundingClientRect = () => new DOMRect(56, 512, 280, 24);

    mountComposePreview(composer, 'en', { onInsert: () => undefined });
    updateComposePreview({ kind: 'ready', text: 'hello everyone', provider: 'google' });
    window.dispatchEvent(new Event('scroll'));

    expect(document.getElementById('kt-compose-bar')!.style.bottom).toBe('94px'); // 600 - 512 + 6
    unmountComposePreview();
  });
});

describe('insertIntoComposer', () => {
  it('copies without touching the composer in copy mode', async () => {
    const el = document.createElement('textarea');
    el.value = 'salut';
    insertIntoComposer(el, 'hi', 'copy');

    expect(writeText).toHaveBeenCalledWith('hi');
    expect(el.value).toBe('salut');
    await vi.waitFor(() => expect(toastSpy).toHaveBeenCalledWith(expect.stringContaining('Ctrl+V')));
  });

  // Nothing was copied: saying so would send the viewer to paste something else. The words
  // themselves are shown, they are in no other place by then.
  it('shows the translation itself when the clipboard refuses', async () => {
    writeText.mockRejectedValue(new Error('denied'));
    insertIntoComposer(document.createElement('textarea'), 'hi', 'copy');
    await vi.waitFor(() => expect(toastSpy).toHaveBeenCalledWith('hi'));
  });

  it('copies a custom emoji under the name YouTube turns back into it', () => {
    insertIntoComposer(document.createElement('div'), '[emote:0::_loveheart:] hi', 'copy');
    expect(writeText).toHaveBeenCalledWith(':_loveheart: hi');
  });

  // YouTube's box is said to be a React textarea: the value has to go through the prototype
  // setter, React's tracker (a `value` of its own on the element) swallows any other write.
  it('replaces a textarea value and fires input so the page notices', () => {
    const el = document.createElement('textarea');
    el.value = 'bonjour';
    document.body.appendChild(el);
    const native = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!;
    const tracker = vi.fn();
    Object.defineProperty(el, 'value', { get: () => native.get!.call(el), set: tracker, configurable: true });
    const seen = vi.fn();
    document.body.addEventListener('input', seen, { once: true });

    insertIntoComposer(el, 'hello', 'insert');

    expect(el.value).toBe('hello');
    expect(tracker).not.toHaveBeenCalled();
    expect(seen).toHaveBeenCalledTimes(1);
    expect(writeText).not.toHaveBeenCalled();
  });

  // React puts the old value back when its handler does not take the new one.
  it('falls back to the clipboard when the page puts the old textarea value back', async () => {
    vi.useFakeTimers();
    const el = document.createElement('textarea');
    el.value = 'bonjour';
    document.body.appendChild(el);
    el.addEventListener('input', () => (el.value = 'bonjour'));

    insertIntoComposer(el, 'hello', 'insert');
    await vi.advanceTimersByTimeAsync(200);

    expect(writeText).toHaveBeenCalledWith('hello');
  });

  const editable = (text: string): HTMLElement => {
    const el = document.createElement('div');
    el.setAttribute('contenteditable', 'true');
    el.textContent = text;
    document.body.appendChild(el);
    return el;
  };

  it.each([
    ['cuts it short', 'hel'],
    ['empties the box', ''],
    ['adds it to the draft', 'bonjourhello'],
  ])('falls back to the clipboard when the editor %s', async (_case, result) => {
    vi.useFakeTimers();
    const el = editable('bonjour');
    sendSpy.mockImplementation(async () => {
      delete el.dataset.ktComposer; // as the page script does
      el.textContent = result;
      return { type: 'ack' };
    });

    insertIntoComposer(el, 'hello', 'insert');
    await vi.advanceTimersByTimeAsync(200);

    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText).toHaveBeenCalledWith('hello');
  });

  it('leaves the clipboard alone when the message was sent at once', async () => {
    vi.useFakeTimers();
    const el = editable('bonjour');
    sendSpy.mockImplementation(async () => {
      delete el.dataset.ktComposer; // as the page script does
      el.textContent = 'hello';
      return { type: 'ack' };
    });

    insertIntoComposer(el, 'hello', 'insert');
    await vi.advanceTimersByTimeAsync(50);
    el.textContent = '';
    await vi.advanceTimersByTimeAsync(200);

    expect(writeText).not.toHaveBeenCalled();
  });

  // The worker may be asleep: its answer came after the check, so "copied" was shown for a write
  // that was about to work.
  it('waits for a slow worker before deciding the write failed', async () => {
    vi.useFakeTimers();
    const el = editable('bonjour');
    sendSpy.mockImplementation(
      () =>
        new Promise((done) =>
          setTimeout(() => {
            delete el.dataset.ktComposer; // as the page script does
            el.textContent = 'hello';
            done({ type: 'ack' });
          }, 400),
        ),
    );

    insertIntoComposer(el, 'hello', 'insert');
    await vi.advanceTimersByTimeAsync(700);

    expect(writeText).not.toHaveBeenCalled();
  });

  it('never erases what was typed while the worker was answering', async () => {
    vi.useFakeTimers();
    const el = editable('bonjour');
    const dom = vi.fn();
    el.addEventListener('beforeinput', dom);
    sendSpy.mockImplementation(
      () => new Promise((done) => setTimeout(() => done({ type: 'error', payload: { message: 'no editor' } }), 400)),
    );

    insertIntoComposer(el, 'hello', 'insert');
    await vi.advanceTimersByTimeAsync(250);
    el.textContent = 'salut, bonjour';
    await vi.advanceTimersByTimeAsync(500);

    expect(dom).not.toHaveBeenCalled();
    expect(el.textContent).toBe('salut, bonjour');
    // Theirs now: nothing is copied over the clipboard for it.
    expect(writeText).not.toHaveBeenCalled();
  });

  it('marks one box only, the one being written', () => {
    const old = editable('old');
    old.dataset.ktComposer = '';
    const el = editable('bonjour');
    insertIntoComposer(el, 'hello', 'insert');
    expect([...document.querySelectorAll('[data-kt-composer]')]).toEqual([el]);
  });

  // A rich contenteditable that ignores the synthetic insert is exactly what the
  // clipboard fallback exists for: the translation must not be silently lost.
  it('falls back to the clipboard when the editor ignores the insert', async () => {
    vi.useFakeTimers();
    const el = document.createElement('div');
    el.setAttribute('contenteditable', 'true');
    el.textContent = 'bonjour';
    document.body.appendChild(el);

    insertIntoComposer(el, 'hello', 'insert');
    expect(writeText).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(200);
    expect(writeText).toHaveBeenCalledWith('hello');
    expect(toastSpy).toHaveBeenCalled();
  });

  // The "did it apply?" probe compares before and after, which cannot distinguish
  // success from failure when the translation equals what was typed. Guessing wrong
  // here overwrites the user's clipboard, so it must not guess.
  it('leaves the clipboard alone when the translation matches what was typed', async () => {
    vi.useFakeTimers();
    const el = document.createElement('div');
    el.setAttribute('contenteditable', 'true');
    el.textContent = 'ok';
    document.body.appendChild(el);
    el.addEventListener('beforeinput', (e) => {
      el.textContent = (e as InputEvent).data ?? '';
    });

    insertIntoComposer(el, 'ok', 'insert');
    await vi.advanceTimersByTimeAsync(200);

    expect(writeText).not.toHaveBeenCalled();
  });

  it('falls back to a DOM replace when no editor answers in the page world', async () => {
    vi.useFakeTimers();
    const el = document.createElement('div');
    el.setAttribute('contenteditable', 'true');
    el.textContent = 'bonjour';
    document.body.appendChild(el);
    // Stand in for the editor honouring the synthetic beforeinput.
    el.addEventListener('beforeinput', (e) => {
      el.textContent = (e as InputEvent).data ?? '';
    });

    insertIntoComposer(el, 'hello', 'insert');
    await vi.advanceTimersByTimeAsync(200);

    expect(sendSpy).toHaveBeenCalledWith({ type: 'compose.write', text: 'hello', before: 'bonjour', box: expect.any(String) });
    expect(el.textContent).toBe('hello');
    expect(writeText).not.toHaveBeenCalled();
  });

  // Written in the page world (background/youtubeWrite): no DOM event on top,
  // which would write the words a second time.
  it('leaves the box to the editor when the page-world write answers', async () => {
    vi.useFakeTimers();
    const el = document.createElement('div');
    el.setAttribute('contenteditable', 'true');
    el.textContent = 'bonjour';
    document.body.appendChild(el);
    const dom = vi.fn();
    el.addEventListener('beforeinput', dom);
    sendSpy.mockImplementation(async () => {
      delete el.dataset.ktComposer; // as the page script does
      el.textContent = 'hello';
      return { type: 'ack' };
    });

    insertIntoComposer(el, 'hello', 'insert');
    await vi.advanceTimersByTimeAsync(200);

    expect(dom).not.toHaveBeenCalled();
    expect(el.textContent).toBe('hello');
    expect(writeText).not.toHaveBeenCalled();
  });
});

// RECON/k01: signed in, Twitch opens `.autocomplete-match-list` for `:emote` and `@mention`.
// Tab then belongs to that list, and the preview must not cover it.
describe('isSuggestionOpen', () => {
  const open = (cls: string, height: number) => {
    const el = document.createElement('div');
    el.className = cls;
    vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({ height } as DOMRect);
    document.body.appendChild(el);
  };

  it("sees Twitch's own completion list when it has a box", () => {
    open('InjectLayout-sc-1i43xsx-0 autocomplete-match-list hMZHFO', 252);
    expect(isSuggestionOpen()).toBe(true);
  });

  it('ignores a list collapsed to nothing, and the page without one', () => {
    expect(isSuggestionOpen()).toBe(false);
    open('autocomplete-match-list', 0);
    expect(isSuggestionOpen()).toBe(false);
  });

  it("sees 7TV's popup too", () => {
    open('floating-container', 120);
    expect(isSuggestionOpen()).toBe(true);
  });
});

// Read as gone while it was refreshed, Tab left the message box and Escape was the site's.
describe('isComposePreviewVisible', () => {
  it('counts a translation being refreshed, not a first one still on its way', () => {
    const composer = document.createElement('textarea');
    document.body.append(composer);
    mountComposePreview(composer, 'en', { onInsert: () => undefined });
    updateComposePreview({ kind: 'loading' });
    expect(isComposePreviewVisible()).toBe(false);
    updateComposePreview({ kind: 'ready', text: 'hello', provider: 'google' });
    updateComposePreview({ kind: 'loading' });
    expect(isComposePreviewVisible()).toBe(true);
    updateComposePreview({ kind: 'hidden' });
    expect(isComposePreviewVisible()).toBe(false);
    unmountComposePreview();
  });
});

// A worker asleep or busy answers late, and the page script then wrote whatever the box held by that time.
describe('a write that is slow to land', () => {
  let el: HTMLElement;
  let answer: (r: unknown) => void;
  /** The page script runs, as the browser would, then its answer is on its way. */
  const land = (refuses = false): void => {
    document.execCommand = ((_c: string, _u: boolean, words: string) => {
      if (refuses) return false;
      el.textContent = words;
      return true;
    }) as typeof document.execCommand;
    const m = sendSpy.mock.lastCall![0] as { text: string; before: string; box: string };
    const written = writeToYouTubeComposer(m.text, m.before, m.box);
    answer({ type: written ? 'ack' : 'error' });
  };
  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = '<div contenteditable="true">bonjour</div>';
    el = document.body.firstElementChild as HTMLElement;
    sendSpy.mockImplementation(() => new Promise((ok) => (answer = ok)));
  });
  afterEach(() => {
    delete (document as Partial<Document>).execCommand;
  });

  it('gives up past the wait: the translation is copied once, and the late write touches nothing', async () => {
    insertIntoComposer(el, 'hello', 'insert');
    await vi.advanceTimersByTimeAsync(3_100);
    expect(writeText).toHaveBeenCalledExactlyOnceWith('hello');
    land();
    await vi.advanceTimersByTimeAsync(300);
    expect(el.textContent).toBe('bonjour');
    expect(writeText).toHaveBeenCalledTimes(1);
  });

  it('never writes over what was typed since, even typed back as it was', async () => {
    insertIntoComposer(el, 'hello', 'insert');
    el.append(' y mas');
    await vi.advanceTimersByTimeAsync(0);
    el.textContent = 'bonjour';
    land();
    await vi.advanceTimersByTimeAsync(4_000);
    expect(el.textContent).toBe('bonjour');
    expect(writeText).not.toHaveBeenCalled();
  });

  it('is over as soon as the text changed: what sends is not held for nothing', async () => {
    const over = vi.fn();
    void insertIntoComposer(el, 'hello', 'insert')!.done.then(over);
    await vi.advanceTimersByTimeAsync(200);
    expect(over).not.toHaveBeenCalled();
    el.append(' y mas');
    await vi.advanceTimersByTimeAsync(0);
    expect(over).toHaveBeenCalled();
  });

  it.each(['its box is gone', 'it was abandoned'])('neither writes nor copies once %s', async (why) => {
    insertIntoComposer(el, 'hello', 'insert');
    if (why === 'it was abandoned') abandonWrite();
    else el.remove();
    await vi.advanceTimersByTimeAsync(3_100);
    land();
    await vi.advanceTimersByTimeAsync(300);
    expect(el.textContent).toBe('bonjour');
    expect(writeText).not.toHaveBeenCalled();
  });

  it('copies nothing once abandoned, whatever is typed in the same box afterwards', async () => {
    insertIntoComposer(el, 'hello', 'insert');
    abandonWrite();
    el.append(' y mas');
    await vi.advanceTimersByTimeAsync(500);
    land();
    await vi.advanceTimersByTimeAsync(300);
    expect(el.textContent).toBe('bonjour y mas');
    expect(writeText).not.toHaveBeenCalled();
  });

  it('goes the other way when the browser refuses the insert', async () => {
    el.addEventListener('beforeinput', (e) => (el.textContent = (e as InputEvent).data));
    insertIntoComposer(el, 'hello', 'insert');
    land(true);
    await vi.advanceTimersByTimeAsync(300);
    expect(el.textContent).toBe('hello');
    expect(writeText).not.toHaveBeenCalled();
  });

  it.each([400, 2_990])('lets a write that lands after %i ms through', async (ms) => {
    insertIntoComposer(el, 'hello', 'insert');
    await vi.advanceTimersByTimeAsync(ms);
    land();
    await vi.advanceTimersByTimeAsync(3_000);
    expect(el.textContent).toBe('hello');
    expect(writeText).not.toHaveBeenCalled();
  });
});

it('keeps the line break of a draft that holds an emote', () => {
  const el = document.createElement('div');
  el.innerHTML = '<p>bonjour<br>comment ca va <img alt="Kappa"><br></p>';
  expect(readComposerText(el)).toBe('bonjour\ncomment ca va Kappa');
});
