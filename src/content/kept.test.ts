import { afterEach, describe, expect, it } from 'vitest';
import { type Gone, filterKept, KEPT_CLASS, KeptLines, noteGone, removeKept, translateKept } from './kept';

/** A chat line as any site draws one: the row, the part our translation goes into, the translation. */
function line(list: Element, text: string, translation?: string): { row: Element; target: Element } {
  const row = list.appendChild(document.createElement('div'));
  row.className = 'row';
  const target = row.appendChild(document.createElement('div'));
  const words = target.appendChild(document.createElement('span'));
  words.textContent = text;
  if (translation) {
    const tr = target.appendChild(document.createElement('div'));
    tr.className = 'kt-translation';
    const flag = tr.appendChild(document.createElement('span'));
    flag.className = 'kt-src-flag';
    flag.textContent = 'ES';
    const t = tr.appendChild(document.createElement('span'));
    t.dir = 'auto';
    t.textContent = translation;
  }
  return { row, target };
}

const isRow = (el: Element): boolean => el.classList.contains('row');
const kept = (root: ParentNode): HTMLElement[] => Array.from(root.querySelectorAll<HTMLElement>(`.${KEPT_CLASS}`));

afterEach(() => {
  document.body.innerHTML = '';
});

describe('a line deleted where it stands', () => {
  it('sets the names apart in the words and in the translation, for Arabic and Hebrew', () => {
    const k = new KeptLines();
    k.setEnabled(true);
    const { row, target } = line(document.body, '@viewer_23 مرحبا', '@viewer_23 שלום');
    k.remember(row, target, '@viewer_23 مرحبا', 'ana');
    k.keepHere(row, target);
    expect(Array.from(target.querySelectorAll('.kt-kept bdi')).map((b) => b.parentElement?.className)).toEqual(['kt-kept-text', 'kt-kept-tr']);
  });

  it('keeps the mark, the words and the translation, in the line', () => {
    const k = new KeptLines();
    k.setEnabled(true);
    const { row, target } = line(document.body, 'hola amigos', 'hello friends');
    k.remember(row, target, 'hola amigos', 'ana');
    expect(k.keepHere(row, target)).toBe(true);
    const [block] = kept(target);
    expect(block?.querySelector('.kt-kept-mark')?.textContent).toBe('Deleted');
    expect(block?.querySelector('.kt-kept-text')?.textContent).toBe('hola amigos');
    expect(block?.querySelector('.kt-kept-tr')?.textContent).toBe('hello friends');
    // The author is right there on the line.
    expect(block?.querySelector('.kt-kept-user')).toBeNull();
  });

  it('draws one block however many times the site says so', () => {
    const k = new KeptLines();
    k.setEnabled(true);
    const { row, target } = line(document.body, 'hola');
    k.remember(row, target, 'hola', 'ana');
    k.keepHere(row, target);
    k.keepHere(row, target);
    expect(kept(target)).toHaveLength(1);
    expect(kept(target)[0]!.querySelector('.kt-kept-tr')).toBeNull();
  });

  it('goes when the line says something again', () => {
    const k = new KeptLines();
    k.setEnabled(true);
    const { row, target } = line(document.body, 'hola');
    k.remember(row, target, 'hola', 'ana');
    k.keepHere(row, target);
    k.remember(row, target, 'hola', 'ana');
    expect(kept(target)).toHaveLength(0);
  });

  it('keeps nothing when the row now belongs to someone else', () => {
    const k = new KeptLines();
    k.setEnabled(true);
    const { row, target } = line(document.body, 'hola');
    k.remember(row, target, 'hola', 'ana');
    expect(k.keepHere(row, target, 'ana')).toBe(true);
    // The row went to a line of bob, deleted before it was read: ana's words must not read as his.
    expect(k.keepHere(row, target, 'bob')).toBe(false);
    expect(kept(target)).toHaveLength(0);
  });

  it('never brings back a line a blocked keyword hid, even once its row is shown again', () => {
    const k = new KeptLines();
    k.setEnabled(true);
    const { row, target } = line(document.body, 'spoiler');
    k.remember(row, target, 'spoiler', 'ana');
    (row as HTMLElement).style.display = 'none';
    expect(k.keepHere(row, target)).toBe(false);
    (row as HTMLElement).style.display = '';
    expect(k.keepHere(row, target)).toBe(false);
    expect(kept(document.body)).toHaveLength(0);
  });

  it('stays, with what hangs under it, when the site speaks of it again while a blocked word hides its row', () => {
    const k = new KeptLines();
    k.setEnabled(true);
    const { row, target } = line(document.body, 'spoiler');
    k.remember(row, target, 'spoiler', 'ana');
    k.keepHere(row, target);
    const under = target.appendChild(document.createElement('div'));
    under.className = KEPT_CLASS;
    under.setAttribute('data-kt-kept', 'gone');
    (row as HTMLElement).style.display = 'none';
    k.keepHere(row, target);
    expect(kept(target)).toHaveLength(2);
  });

  it('takes a translation that comes after the deletion, once, and only its own', () => {
    const k = new KeptLines();
    k.setEnabled(true);
    const { row, target } = line(document.body, 'hola');
    k.remember(row, target, 'hola', 'ana');
    k.keepHere(row, target);
    const tr = () => Array.from(target.querySelectorAll('.kt-kept-tr')).map((e) => e.textContent);
    translateKept(row, 'otro', 'other', 'en');
    translateKept(row, 'hola', 'hola', 'en');
    expect(tr()).toEqual([]);
    translateKept(row, 'hola', 'hello', 'en');
    translateKept(row, 'hola', 'hi', 'en');
    expect(tr()).toEqual(['hello']);
  });

  it('keeps nothing for a line it never saw', () => {
    const k = new KeptLines();
    k.setEnabled(true);
    const { row, target } = line(document.body, 'hola');
    expect(k.keepHere(row, target)).toBe(false);
    expect(kept(document.body)).toHaveLength(0);
  });
});

describe('a line taken off the page', () => {
  const targetOf = (row: Element) => row.firstElementChild!;
  /** Takes `rows` off one after the other in one batch, and tells `k` what a MutationObserver would record. */
  const batch = (k: KeptLines, ...rows: Element[]) => {
    const gone: Gone = new Map();
    for (const row of rows) {
      const rec = { removedNodes: [row], previousSibling: row.previousSibling, nextSibling: row.nextSibling };
      row.remove();
      noteGone(gone, rec as unknown as MutationRecord, isRow);
    }
    return () => k.keepGone(gone, isRow, targetOf);
  };
  /** An enabled KeptLines that read every line, each by an author named after its place: u0, u1... */
  const chat = (...texts: string[]) => {
    const k = new KeptLines();
    k.setEnabled(true);
    const lines = texts.map((t) => line(document.body, t, `EN ${t}`));
    lines.forEach((l, n) => k.remember(l.row, l.target, texts[n]!, `u${n}`));
    return { k, rows: lines.map((l) => l.row), targets: lines.map((l) => l.target) };
  };
  const words = (root: ParentNode) => kept(root).map((b) => b.querySelector('.kt-kept-text')!.textContent);

  it('is kept with its author under the line before it', () => {
    const { k, rows, targets } = chat('primero', 'hola amigos', 'tercero');
    batch(k, rows[1]!)();
    const [block] = kept(targets[0]!);
    expect(block?.querySelector('.kt-kept-user')?.textContent).toBe('u1');
    expect(block?.querySelector('.kt-kept-text')?.textContent).toBe('hola amigos');
    expect(block?.querySelector('.kt-kept-tr')?.textContent).toBe('EN hola amigos');
  });

  it('takes a translation that comes after it left', () => {
    const { k, rows, targets } = chat('uno', 'dos', 'tres');
    rows[1]!.querySelector('.kt-translation')!.remove();
    batch(k, rows[1]!)();
    translateKept(rows[1]!, 'dos', 'two', 'en');
    expect(targets[0]!.querySelector('.kt-kept-tr')?.textContent).toBe('two');
  });

  it('keeps its translation when it was marked deleted before it left', () => {
    const { k, rows, targets } = chat('uno', 'dos', 'tres');
    k.keepHere(rows[1]!, targets[1]!);
    rows[1]!.querySelector('.kt-translation')!.remove();
    batch(k, rows[1]!)();
    expect(targets[0]!.querySelector('.kt-kept-tr')?.textContent).toBe('EN dos');
  });

  it('goes under a line that can be seen when the one before it is hidden', () => {
    const { k, rows, targets } = chat('uno', 'spoiler', 'tres', 'cuatro');
    (rows[1] as HTMLElement).style.display = 'none';
    batch(k, rows[2]!)();
    expect(words(targets[0]!)).toEqual(['tres']);
  });

  it('is not a deletion when the oldest line leaves the top, or the last one the bottom', () => {
    const { k, rows } = chat('uno', 'dos', 'tres');
    batch(k, rows[0]!)();
    batch(k, rows[2]!)();
    expect(kept(document.body)).toHaveLength(0);
  });

  it('keeps nothing when several lines leave the top or the bottom, or the chat is cleared, in either order', () => {
    for (const pick of [[1, 2, 3], [3, 2, 1], [0, 1, 2], [2, 1, 0], [0, 1, 2, 3]]) {
      document.body.innerHTML = '';
      const { k, rows } = chat('uno', 'dos', 'tres', 'cuatro');
      batch(k, ...pick.map((n) => rows[n]!))();
      expect(kept(document.body), pick.join()).toHaveLength(0);
    }
  });

  it('keeps every line of a ban that takes several in a row, in the order they were said', () => {
    for (const pick of [[1, 2, 3], [3, 2, 1], [2, 1, 3]]) {
      document.body.innerHTML = '';
      const { k, rows, targets } = chat('uno', 'dos', 'tres', 'cuatro', 'cinco');
      batch(k, ...pick.map((n) => rows[n]!))();
      expect(words(targets[0]!), pick.join()).toEqual(['dos', 'tres', 'cuatro']);
    }
  });

  it('hands on what hung under it when it is deleted in turn', () => {
    const { k, rows, targets } = chat('uno', 'dos', 'tres', 'cuatro');
    batch(k, rows[2]!)();
    expect(words(targets[1]!)).toEqual(['tres']);
    batch(k, rows[1]!)();
    expect(words(targets[0]!)).toEqual(['dos', 'tres']);
  });

  it('is not a deletion when the site drew the same line again in a new row', () => {
    const { k, rows, targets } = chat('uno', 'dos', 'tres', 'cuatro');
    batch(k, rows[2]!)();
    const keep = batch(k, rows[1]!);
    const again = line(document.body, 'dos');
    rows[0]!.after(again.row);
    k.remember(again.row, again.target, 'dos', 'u1');
    keep();
    expect(words(targets[0]!)).toEqual([]);
    // What hung under the old row follows the line.
    expect(words(again.target)).toEqual(['tres']);
  });

  it('keeps nothing for a line moved rather than removed', () => {
    const { k, rows } = chat('uno', 'dos', 'tres');
    const keep = batch(k, rows[1]!);
    document.body.appendChild(rows[1]!);
    keep();
    expect(kept(document.body)).toHaveLength(0);
  });

  it('keeps nothing for a line the reader filtered out (blocked keyword)', () => {
    const { k, rows, targets } = chat('uno', 'spoiler', 'tres');
    (rows[1] as HTMLElement).style.display = 'none';
    expect(k.keepHere(rows[1]!, targets[1]!)).toBe(false);
    batch(k, rows[1]!)();
    expect(kept(document.body)).toHaveLength(0);
  });

  it('is not a deletion when the site drew the same line again right beside the old one', () => {
    for (const where of ['beforebegin', 'afterend'] as const) {
      document.body.innerHTML = '';
      const { k, rows } = chat('uno', 'dos', 'tres');
      const again = line(document.body, 'dos');
      rows[1]!.insertAdjacentElement(where, again.row);
      k.remember(again.row, again.target, 'dos', 'u1');
      const gone: Gone = new Map();
      const rec = { removedNodes: [rows[1]!], previousSibling: rows[1]!.previousSibling, nextSibling: rows[1]!.nextSibling };
      rows[1]!.remove();
      noteGone(gone, rec as unknown as MutationRecord, isRow);
      k.keepGone(gone, isRow, targetOf, new Set([again.row]));
      expect(kept(document.body), where).toHaveLength(0);
    }
  });

  it('is not a deletion when the site drew several lines in a row again', () => {
    const { k, rows } = chat('uno', 'dos', 'tres', 'cuatro');
    const again = ['dos', 'tres'].map((t) => line(document.body, t));
    again.forEach((l, n) => {
      rows[1]!.before(l.row);
      k.remember(l.row, l.target, ['dos', 'tres'][n]!, `u${n + 1}`);
    });
    const gone: Gone = new Map();
    for (const row of [rows[1]!, rows[2]!]) {
      const rec = { removedNodes: [row], previousSibling: row.previousSibling, nextSibling: row.nextSibling };
      row.remove();
      noteGone(gone, rec as unknown as MutationRecord, isRow);
    }
    k.keepGone(gone, isRow, targetOf, new Set(again.map((l) => l.row)));
    expect(kept(document.body)).toHaveLength(0);
  });

  it('is kept when its author sends the same words again in that very batch', () => {
    const { k, rows, targets } = chat('uno', 'dos', 'tres', 'cuatro');
    const again = line(document.body, 'dos');
    k.remember(again.row, again.target, 'dos', 'u1');
    const gone: Gone = new Map();
    const rec = { removedNodes: [rows[1]], previousSibling: rows[0], nextSibling: rows[2] };
    rows[1]!.remove();
    noteGone(gone, rec as unknown as MutationRecord, isRow);
    k.keepGone(gone, isRow, targetOf, new Set([again.row]));
    expect(words(targets[0]!)).toEqual(['dos']);
  });

  it('goes under the next line that can be seen when none above can', () => {
    const { k, rows, targets } = chat('spoiler', 'dos', 'tres');
    (rows[0] as HTMLElement).style.display = 'none';
    batch(k, rows[1]!)();
    expect(words(targets[2]!)).toEqual(['dos']);
  });

  it('is kept beside another line of its author that says the same and was already there', () => {
    const { k, rows, targets } = chat('uno', 'dos', 'tres');
    k.remember(rows[0]!, targets[0]!, 'dos', 'u1');
    batch(k, rows[1]!)();
    expect(words(targets[0]!)).toEqual(['dos']);
  });

  it('counts at the bottom on a site whose newest line is last, while the line before is there', () => {
    const newest = (...texts: string[]) => {
      document.body.innerHTML = '';
      const k = new KeptLines(true);
      k.setEnabled(true);
      const lines = texts.map((t) => line(document.body, t));
      lines.forEach((l, n) => k.remember(l.row, l.target, texts[n]!, `u${n}`));
      return { k, rows: lines.map((l) => l.row) };
    };
    const one = newest('uno', 'dos', 'tres');
    batch(one.k, one.rows[2]!)();
    expect(words(one.rows[1]!)).toEqual(['tres']);
    for (const pick of [[0], [0, 1], [1, 0], [0, 1, 2], [2, 1, 0]]) {
      const { k, rows } = newest('uno', 'dos', 'tres');
      batch(k, ...pick.map((n) => rows[n]!))();
      expect(kept(document.body), pick.join()).toHaveLength(0);
    }
  });

  it('goes from a recycled line that now carries another message', () => {
    const { k, rows, targets } = chat('primero', 'hola', 'tercero');
    batch(k, rows[1]!)();
    k.remember(rows[0]!, targets[0]!, 'primero', 'u0');
    expect(kept(targets[0]!)).toHaveLength(1);
    k.remember(rows[0]!, targets[0]!, 'otro', 'eve');
    expect(kept(targets[0]!)).toHaveLength(0);
  });

  it('goes from a recycled line that now carries no words, and stays under one that never had any', () => {
    const { k, rows, targets } = chat('primero', 'hola', 'tercero');
    batch(k, rows[1]!)();
    k.forget(rows[0]!, targets[0]!);
    expect(kept(targets[0]!)).toHaveLength(0);

    const emote = line(document.body, '');
    const gone = line(document.body, 'adios');
    line(document.body, 'fin');
    k.remember(gone.row, gone.target, 'adios', 'ana');
    batch(k, gone.row)();
    k.forget(emote.row, emote.target);
    expect(words(emote.target)).toEqual(['adios']);
  });

  it('goes from a recycled line read before the option was on', () => {
    const k = new KeptLines();
    const before = line(document.body, 'primero');
    const gone = line(document.body, 'hola');
    line(document.body, 'tercero');
    k.remember(before.row, before.target, 'primero', 'bob');
    k.setEnabled(true);
    k.remember(gone.row, gone.target, 'hola', 'ana');
    batch(k, gone.row)();
    expect(kept(before.target)).toHaveLength(1);
    k.remember(before.row, before.target, 'otro', 'eve');
    expect(kept(before.target)).toHaveLength(0);
  });
});

describe('a kept line hidden for a blocked word', () => {
  it('stays hidden when it is drawn again, until the word goes', () => {
    const k = new KeptLines();
    k.setEnabled(true);
    const { row, target } = line(document.body, 'hola amigos');
    k.remember(row, target, 'hola amigos', 'ana');
    k.keepHere(row, target);
    filterKept(document, (text) => text.includes('amigos'));
    expect(kept(target)[0]!.style.display).toBe('none');
    // The site draws the row again without our block.
    kept(target)[0]!.remove();
    k.keepHere(row, target);
    expect(kept(target)[0]!.style.display).toBe('none');
    filterKept(document, () => false);
    expect(kept(target)[0]!.style.display).toBe('');
  });
});

describe('a kept line hidden for its author', () => {
  it('gives its author to the filter, though a line marked in place shows no name', () => {
    const k = new KeptLines();
    k.setEnabled(true);
    const { row, target } = line(document.body, 'hola amigos');
    k.remember(row, target, 'hola amigos', 'ana');
    k.keepHere(row, target);
    expect(kept(target)[0]!.querySelector('.kt-kept-user')).toBeNull();
    filterKept(document, (_, user) => user === 'ana');
    expect(kept(target)[0]!.style.display).toBe('none');
    filterKept(document, (_, user) => user === 'eve');
    expect(kept(target)[0]!.style.display).toBe('');
  });
});

describe('a line read again after a pause', () => {
  it('is known again, and keeps what hangs under it', () => {
    const k = new KeptLines();
    k.setEnabled(true);
    const { row, target } = line(document.body, 'hola');
    const under = target.appendChild(document.createElement('div'));
    under.className = KEPT_CLASS;
    under.setAttribute('data-kt-kept', 'gone');
    k.rememberAgain(row, 'hola', 'ana');
    expect(kept(target)).toEqual([under]);
    expect(k.keepHere(row, target)).toBe(true);
  });
});

describe('the block', () => {
  it('is text only, whatever the line said', () => {
    const k = new KeptLines();
    k.setEnabled(true);
    const evil = '<img src=x onerror="alert(1)"><a href="https://example.com">x</a>';
    const { row, target } = line(document.body, evil);
    k.remember(row, target, evil, '<b>ana</b>');
    k.keepHere(row, target);
    const [block] = kept(target);
    expect(block!.querySelector('img, a, b')).toBeNull();
    expect(block!.querySelector('.kt-kept-text')!.textContent).toBe(evil);
  });
});

describe('the option', () => {
  it('off, remembers and keeps nothing', () => {
    const k = new KeptLines();
    const { row, target } = line(document.body, 'hola');
    k.remember(row, target, 'hola', 'ana');
    k.setEnabled(true);
    expect(k.keepHere(row, target)).toBe(false);
    expect(kept(document.body)).toHaveLength(0);
    expect(kept(document.body)).toHaveLength(0);
  });

  it('turned off, takes every kept block away and forgets', () => {
    const k = new KeptLines();
    k.setEnabled(true);
    const { row, target } = line(document.body, 'hola');
    k.remember(row, target, 'hola', 'ana');
    k.keepHere(row, target);
    expect(kept(document.body)).toHaveLength(1);
    k.setEnabled(false);
    expect(kept(document.body)).toHaveLength(0);
    k.setEnabled(true);
    expect(k.keepHere(row, target)).toBe(false);
  });

  it('removeKept leaves everything else in place', () => {
    const { target } = line(document.body, 'hola', 'hi');
    const block = target.appendChild(document.createElement('div'));
    block.className = KEPT_CLASS;
    removeKept(document.body);
    expect(target.querySelector('.kt-translation')).not.toBeNull();
    expect(kept(document.body)).toHaveLength(0);
  });
});
