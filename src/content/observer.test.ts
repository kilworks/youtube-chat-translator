import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChatObserver } from './observer';
import { KeptLines } from './kept';
import { emoji, messageRow, youtubeChat } from './youtubeFixtures';

/** The list holding rows: the one the observer binds. */
const boundList = (): Element =>
  [...document.querySelectorAll('yt-live-chat-item-list-renderer #item-scroller')].find((l) => l.querySelector('yt-live-chat-text-message-renderer'))!;

interface Recorded {
  disconnected: boolean;
  target: unknown;
  targets: unknown[];
  options: unknown[];
  cb?: MutationCallback;
}

const created: Recorded[] = [];

class RecordingObserver {
  private rec: Recorded = { disconnected: false, target: undefined, targets: [], options: [] };
  // The callback used to be dropped on the floor, which meant no test could
  // deliver a mutation and the whole mutation-handling branch was unreachable
  // from here. A recycled row bug lived in it.
  constructor(cb: MutationCallback) {
    this.rec.cb = cb;
    created.push(this.rec);
  }
  observe(target: unknown, options?: unknown): void {
    // The first node observed stays the target: a list observer also watches rows.
    if (this.rec.target === undefined) this.rec.target = target;
    this.rec.targets.push(target);
    this.rec.options.push(options);
  }
  disconnect(): void {
    this.rec.disconnected = true;
  }
  takeRecords(): unknown[] {
    return [];
  }
}

beforeEach(() => {
  created.length = 0;
  vi.stubGlobal('MutationObserver', RecordingObserver);
  // An empty list first, as a chat column that has not received a line yet, then the list
  // holding the message: only the one with rows is bound.
  document.body.innerHTML = youtubeChat('') + youtubeChat(messageRow('hola amigos', 'bob'));
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

describe('a row whose contents change in place', () => {
  // A site can fill a row node with another message where it stands. The row is then the mutation TARGET and never an added
  // node, so collecting candidates from added nodes alone walks straight past it.
  it('is delivered again', () => {
    const seen: string[] = [];
    const obs = new ChatObserver((m) => seen.push(m.text));
    obs.start();
    seen.length = 0;

    const liste = boundList();
    const row = liste.querySelector('yt-live-chat-text-message-renderer')!;
    const body = row.querySelector('#message')!;
    body.textContent = 'otro mensaje distinto';

    const rec = created.find((r) => r.target === liste);
    expect(rec?.cb).toBeTypeOf('function');
    rec!.cb!(
      [{ type: 'childList', target: body, addedNodes: [...body.childNodes] } as unknown as MutationRecord],
      {} as MutationObserver,
    );

    expect(seen).toContain('otro mensaje distinto');
    obs.stop();
  });
});

describe('a new line', () => {
  it('is delivered when YouTube appends it under its index wrapper', () => {
    document.body.innerHTML = youtubeChat(messageRow('premier'));
    const seen: string[] = [];
    const obs = new ChatObserver((m) => seen.push(m.text));
    obs.start();
    const liste = boundList();
    const holder = document.createElement('div');
    holder.innerHTML = messageRow('deuxieme', 'ana');
    const added = holder.firstElementChild!;
    liste.appendChild(added);
    created.find((r) => r.target === liste)!.cb!(
      [{ type: 'childList', target: liste, addedNodes: [added] } as unknown as MutationRecord],
      {} as MutationObserver,
    );
    obs.stop();
    expect(seen).toEqual(['premier', 'deuxieme']);
  });
});

// A list that unmounts rows and mounts them again in new nodes: the line drawn again must
// get its translation back, not be skipped as already seen.
describe('a line drawn again in a new node', () => {
  it('is delivered again', () => {
    document.body.innerHTML = youtubeChat(messageRow('hola', 'ana'));
    const seen: string[] = [];
    const obs = new ChatObserver((m) => seen.push(m.text));
    obs.start();
    const liste = boundList();
    const holder = document.createElement('div');
    holder.innerHTML = messageRow('hola', 'ana');
    const again = holder.firstElementChild!;
    const old = liste.querySelector('yt-live-chat-text-message-renderer')!;
    old.parentElement!.replaceChild(again, old);
    created.find((r) => r.target === liste)!.cb!(
      [{ type: 'childList', target: liste, addedNodes: [again] } as unknown as MutationRecord],
      {} as MutationObserver,
    );
    obs.stop();
    expect(seen).toEqual(['hola', 'hola']);
  });
});

describe('ChatObserver lifecycle', () => {
  it('observes once attached', () => {
    const obs = new ChatObserver(() => undefined);
    obs.start();
    expect(created.length).toBeGreaterThan(0);
    obs.stop();
  });

  // The failure this guards against is silent and total: binding to a container
  // that matches the selector but holds no messages means nothing is ever
  // translated, with no error anywhere.
  it('delivers the messages already on screen when it attaches', () => {
    const seen: string[] = [];
    const obs = new ChatObserver((m) => seen.push(m.text));
    obs.start();
    obs.stop();
    expect(seen).toEqual(['hola amigos']);
  });

  // Anything left observing document.body with subtree:true keeps running for the
  // life of the page and fires on every mutation anywhere in it.
  it('disconnects everything it started when stopped', () => {
    const obs = new ChatObserver(() => undefined);
    obs.start();
    obs.stop();

    expect(created.length).toBeGreaterThan(0);
    expect(created.filter((o) => !o.disconnected)).toEqual([]);
  });

  // reset() + start() runs on every channel switch, so anything not cleaned up
  // here accumulates one more observer per navigation.
  it('does not accumulate observers across channel switches', () => {
    const obs = new ChatObserver(() => undefined);
    obs.start();
    for (let i = 0; i < 5; i++) {
      obs.reset();
      obs.start();
    }
    const live = created.filter((o) => !o.disconnected);
    obs.stop();

    // At most the two an attached observer legitimately holds.
    expect(live.length).toBeLessThanOrEqual(2);
  });
});

describe('where the reader is in the list', () => {
  let resized: () => void;
  let height: number;
  let followers: number;

  /** The bound list, 500 px of it on screen, scrolled to `top`; a resize is what the browser would report. */
  function scrolledTo(top: number): HTMLElement {
    height = 1000;
    followers = 0;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(cb: () => void) {
          followers += 1;
          resized = cb;
        }
        observe(): void {}
        disconnect(): void {
          followers -= 1;
          resized = () => {};
        }
      },
    );
    const list = boundList() as HTMLElement;
    Object.defineProperties(list, {
      scrollHeight: { get: () => height },
      clientHeight: { get: () => 500 },
      scrollTop: { get: () => Math.min(top, height - 500), set: (v: number) => (top = Math.min(v, height - 500)) },
    });
    return list;
  }

  it('is not the end again when the rows are read again higher up', () => {
    const list = scrolledTo(200);
    const obs = new ChatObserver(() => {});
    obs.start();

    // A language change: the translations go, the list is short enough to end where the reader is.
    height = 660;
    obs.reset();
    height = 1000;
    resized();
    obs.stop();

    expect(list.scrollTop).toBe(200);
  });

  it('stays the end when a translation lands while the tab is hidden', () => {
    const list = scrolledTo(500);
    const obs = new ChatObserver(() => {});
    obs.start();

    obs.pause();
    height = 1340;
    obs.start();
    resized();

    expect(list.scrollTop).toBe(840);
    expect(followers).toBe(1);
    obs.stop();
    expect(followers).toBe(0);
  });
});

describe('waiting for the list', () => {
  const LISTE = youtubeChat(messageRow('hola amigos', 'bob'));
  const vivants = () => created.filter((o) => o.target && !o.disconnected);

  beforeEach(() => {
    vi.useFakeTimers();
    // A channel switch: the list is there, its rows are not yet (findChatContainer binds only a list with rows).
    document.body.innerHTML = youtubeChat('');
  });
  afterEach(() => vi.useRealTimers());

  // The route poll and the container guard both call reset(). Each reset used
  // to start its own poll without stopping the pending one, and every chain
  // ended in attach(): the later attach overwrote the fields of the earlier one
  // and left its two observers connected for the life of the page.
  it('attaches once however many resets arrive meanwhile', () => {
    const obs = new ChatObserver(() => undefined);
    obs.start();
    obs.reset();
    obs.reset();
    document.body.innerHTML = LISTE;
    vi.advanceTimersByTime(2000);
    expect(vivants()).toHaveLength(2);
    obs.stop();
  });

  it('attaches nothing once stopped, even with an older poll pending', () => {
    const obs = new ChatObserver(() => undefined);
    obs.start();
    obs.reset();
    obs.stop();
    document.body.innerHTML = LISTE;
    vi.advanceTimersByTime(2000);
    expect(vivants()).toHaveLength(0);
  });
});

// P07: the list observer took every class change in the subtree, and a fast chat changes
// classes on hover, focus and animation all the time.
describe('class changes', () => {
  it('are watched on the row only, not across the list', () => {
    document.body.innerHTML = youtubeChat(messageRow('palabras', 'bob'));
    const obs = new ChatObserver(() => undefined);
    obs.start();
    const liste = boundList();
    const rec = created.find((r) => r.target === liste)!;
    expect(rec.options[0]).toEqual({ childList: true, characterData: true, subtree: true });
    const row = liste.querySelector('yt-live-chat-text-message-renderer')!;
    expect(rec.targets).toEqual([liste, row]);
    expect(rec.options.slice(1).every((o) => (o as { subtree?: boolean }).subtree !== true)).toBe(true);
    obs.stop();
  });
});

// P13: with no rows the attach poll scanned the document twice a second for the life of the tab.
describe('the wait for a chat with no rows', () => {
  afterEach(() => vi.useRealTimers());

  it('backs off, and does not scan at all while the tab is hidden', async () => {
    vi.useFakeTimers();
    document.body.innerHTML = '';
    const delays: number[] = [];
    const real = globalThis.setTimeout;
    vi.spyOn(globalThis, 'setTimeout').mockImplementation(((fn: () => void, ms?: number) => {
      delays.push(ms ?? 0);
      return real(fn, ms);
    }) as typeof setTimeout);
    const obs = new ChatObserver(() => undefined);
    obs.start();
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    obs.stop();
    expect(delays[0]).toBe(500);
    expect(delays).toContain(1000);
    expect(delays).toContain(5000);
    // Two minutes of 500 ms polls would have been 600 scans in five minutes.
    expect(delays.length).toBeLessThan(120);

    delays.length = 0;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    const scan = vi.spyOn(document, 'querySelectorAll');
    const hiddenObs = new ChatObserver(() => undefined);
    hiddenObs.start();
    await vi.advanceTimersByTimeAsync(10_000);
    hiddenObs.stop();
    expect(scan).not.toHaveBeenCalled();
    Reflect.deleteProperty(document, 'hidden');
  });

  // R-05: a chat opened in a background tab never attached while pausing was off.
  it('attaches in a hidden tab when "pause when hidden" is off, and waits when it is on', async () => {
    vi.useFakeTimers();
    document.body.innerHTML = youtubeChat(messageRow('hola amigos', 'bob'));
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    const waiting = new ChatObserver(() => undefined, () => false);
    waiting.start();
    expect(created.filter((r) => !r.disconnected)).toHaveLength(0);
    waiting.stop();
    const live = new ChatObserver(() => undefined, () => true);
    live.start();
    expect(created.filter((r) => !r.disconnected).length).toBeGreaterThan(0);
    live.stop();
    Reflect.deleteProperty(document, 'hidden');
  });
});

// The hide rule keys off a stamp. If the site drops our translation node but keeps
// the host element, the stamp stayed and the original stayed at font-size 0.
describe('a translation removed by the site', () => {
  it('takes the stamp off the line, and leaves it while a translation is still there', () => {
    const obs = new ChatObserver(() => undefined);
    obs.start();
    const cb = created.find((c) => c.cb)?.cb;
    const host = boundList().querySelector('#content')!;
    host.setAttribute('data-kt-tr', 'block');
    host.insertAdjacentHTML('beforeend', '<div class="kt-translation">x</div>');
    const gone = document.createElement('div');
    cb?.([{ target: host, removedNodes: [gone], addedNodes: [] } as unknown as MutationRecord], {} as MutationObserver);
    expect(host.getAttribute('data-kt-tr')).toBe('block');
    host.querySelector('.kt-translation')!.remove();
    cb?.([{ target: host, removedNodes: [gone], addedNodes: [] } as unknown as MutationRecord], {} as MutationObserver);
    expect(host.hasAttribute('data-kt-tr')).toBe(false);
    obs.stop();
  });
});

// YouTube's own script (read 2026-12-24) keeps the row of a message removed by a moderator, hides its
// words and sets `is-deleted` on it: a translation left behind would keep the words readable.
describe('a message YouTube marks as deleted', () => {
  it('loses its translation and is not translated again', async () => {
    vi.unstubAllGlobals(); // the browser's own observer: the attribute must be watched too
    const seen: string[] = [];
    const obs = new ChatObserver((m) => seen.push(m.text));
    obs.start();
    const row = boundList().querySelector('yt-live-chat-text-message-renderer')!;
    row.querySelector('#content')!.insertAdjacentHTML('beforeend', '<div class="kt-translation">hello friends</div>');
    row.setAttribute('is-deleted', '');
    await new Promise((r) => setTimeout(r, 0));
    expect(row.querySelector('.kt-translation')).toBeNull();
    row.querySelector('#message')!.textContent = 'otra cosa';
    await new Promise((r) => setTimeout(r, 0));
    obs.stop();
    expect(seen).toEqual(['hola amigos']);
  });
});

// Off by default. On, YouTube's two ways of deleting keep the words and their translation readable:
// a line marked is-deleted keeps them in the line, a line removeChatItemAction takes off the page
// keeps them, with the author, under the line before it.
describe('keeping a deleted message', () => {
  const items = () => boundList().querySelector('#items')!;
  const fire = (rec: Partial<MutationRecord>) =>
    created.find((r) => r.target === boundList())!.cb!(
      [{ type: 'childList', addedNodes: [], removedNodes: [], ...rec } as unknown as MutationRecord],
      {} as MutationObserver,
    );
  const translate = (m: { injectionTarget: Element; text: string }) => {
    const tr = document.createElement('div');
    tr.className = 'kt-translation';
    const words = tr.appendChild(document.createElement('span'));
    words.dir = 'auto';
    words.textContent = `EN ${m.text}`;
    m.injectionTarget.appendChild(tr);
  };
  const start = (on: boolean) => {
    document.body.innerHTML = youtubeChat(messageRow('uno', 'ana') + messageRow('hola amigos', 'bob') + messageRow('tres', 'eve'));
    const kept = new KeptLines();
    kept.setEnabled(on);
    const obs = new ChatObserver(translate, () => false, kept);
    obs.start();
    return { obs, kept, rows: [...items().children] as [Element, Element, Element] };
  };
  const markDeleted = (row: Element) => {
    row.setAttribute('is-deleted', '');
    fire({ type: 'attributes', target: row, attributeName: 'is-deleted' });
  };
  const takeOff = (row: Element) => {
    const rec = { target: items(), removedNodes: [row] as unknown as NodeList, previousSibling: row.previousSibling, nextSibling: row.nextSibling };
    row.remove();
    fire(rec);
  };
  const blocks = () => [...document.querySelectorAll<HTMLElement>('.kt-kept')];

  it('keeps a line marked is-deleted in the line, with its translation', () => {
    const { obs, rows } = start(true);
    markDeleted(rows[1]);
    markDeleted(rows[1]);
    obs.stop();
    expect(rows[1].querySelector('.kt-translation')).toBeNull();
    expect(blocks()).toHaveLength(1);
    const [b] = blocks();
    expect(b?.closest('yt-live-chat-text-message-renderer')).toBe(rows[1]);
    expect(b?.querySelector('.kt-kept-mark')?.textContent).toBe('Deleted');
    expect(b?.querySelector('.kt-kept-text')?.textContent).toBe('hola amigos');
    expect(b?.querySelector('.kt-kept-tr')?.textContent).toBe('EN hola amigos');
  });

  it('keeps a line taken off the page under the one before, with its author', () => {
    const { obs, rows } = start(true);
    takeOff(rows[1]);
    obs.stop();
    const [b] = blocks();
    expect(b?.closest('yt-live-chat-text-message-renderer')).toBe(rows[0]);
    expect(b?.querySelector('.kt-kept-user')?.textContent).toBe('bob');
    expect(b?.querySelector('.kt-kept-text')?.textContent).toBe('hola amigos');
    expect(b?.querySelector('.kt-kept-tr')?.textContent).toBe('EN hola amigos');
  });

  it('keeps nothing when the oldest line leaves the top, or the chat is cleared', () => {
    const { obs, rows } = start(true);
    const list = items();
    const watcher = created.find((r) => r.target === boundList())!;
    takeOff(rows[0]);
    expect(blocks()).toHaveLength(0);
    const rec = (row: Element) => ({ previousSibling: row.previousSibling, nextSibling: row.nextSibling });
    const a = rec(rows[1]);
    const b = rec(rows[2]);
    rows[1].remove();
    rows[2].remove();
    watcher.cb!(
      [
        { type: 'childList', target: list, addedNodes: [], removedNodes: [rows[1]], ...a },
        { type: 'childList', target: list, addedNodes: [], removedNodes: [rows[2]], ...b },
      ] as unknown as MutationRecord[],
      {} as MutationObserver,
    );
    obs.stop();
    expect(blocks()).toHaveLength(0);
  });

  it('still keeps the lines on screen after translation was paused and resumed', () => {
    const { obs, kept, rows } = start(true);
    // What a pause does: the reader's choice off, nothing watched, everything forgotten.
    obs.stop();
    kept.setEnabled(false);
    kept.setEnabled(true);
    obs.start();
    created.filter((r) => r.target === boundList()).at(-1)!.cb!(
      [{ type: 'attributes', target: (rows[1].setAttribute('is-deleted', ''), rows[1]), attributeName: 'is-deleted', addedNodes: [], removedNodes: [] }] as unknown as MutationRecord[],
      {} as MutationObserver,
    );
    obs.stop();
    expect(blocks().map((b) => b.querySelector('.kt-kept-text')?.textContent)).toEqual(['hola amigos']);
  });

  it('off, changes nothing: the translation goes and nothing is kept', () => {
    const { obs, rows } = start(false);
    markDeleted(rows[1]);
    takeOff(rows[2]);
    takeOff(rows[1]);
    obs.stop();
    expect(rows[1].querySelector('.kt-translation')).toBeNull();
    expect(blocks()).toHaveLength(0);
  });
});

describe('a row with nothing to translate', () => {
  it('is told, with whether the line was deleted', () => {
    boundList().querySelector('#items')!.insertAdjacentHTML('beforeend', messageRow('', 'ana', emoji()) + messageRow('hola', 'ana'));
    const [, lone, gone] = document.querySelectorAll('yt-live-chat-text-message-renderer');
    gone!.setAttribute('is-deleted', '');
    const told: [Element, boolean][] = [];
    const obs = new ChatObserver(() => {}, () => false, undefined, (row, deleted) => void told.push([row, deleted]));
    obs.start();
    expect(told).toEqual([[lone, false], [gone, true]]);
    obs.stop();
  });
});
