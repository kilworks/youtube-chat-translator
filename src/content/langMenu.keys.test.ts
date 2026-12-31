import { afterEach, describe, expect, it, vi } from 'vitest';
import { fillLangMenu, makeLangMenu } from './langMenu';

/** What a keyboard and a screen reader get from the bar's language panel. */
afterEach(() => {
  document.body.innerHTML = '';
});

function open(favorites: string[] = ['ja'], code = 'es') {
  const menu = makeLangMenu('kt-test-menu');
  document.body.appendChild(menu);
  const h = { onPick: vi.fn(), onAuto: vi.fn(), onToggleFavorite: vi.fn() };
  const close = vi.fn();
  fillLangMenu(menu, { code, favorites }, h, close);
  const q = <T extends Element = HTMLElement>(s: string) => menu.querySelector<T & HTMLElement>(s)!;
  const rows = () => [...menu.querySelectorAll<HTMLElement>('.kt-lang-row')];
  const row = (c: string) => q(`.kt-lang-row[data-code="${c}"]`);
  const press = (key: string, extra: KeyboardEventInit = {}) => {
    const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...extra });
    document.activeElement!.dispatchEvent(e);
    return e;
  };
  const type = (v: string) => {
    const input = q<HTMLInputElement>('.kt-lang-input');
    input.value = v;
    input.dispatchEvent(new Event('input'));
    input.focus();
    return input;
  };
  return { menu, h, close, q, rows, row, press, type };
}

describe('the panel for a screen reader', () => {
  it('is a combobox that controls a named list of options, one of them selected', () => {
    const { menu, q, rows } = open();
    const input = q<HTMLInputElement>('.kt-lang-input');
    const box = document.getElementById(input.getAttribute('aria-controls')!)!;
    expect(input.getAttribute('role')).toBe('combobox');
    expect(input.getAttribute('aria-expanded')).toBe('true');
    expect(input.getAttribute('aria-autocomplete')).toBe('list');
    expect(input.getAttribute('aria-label')).toBe('Filter languages');
    expect(box.getAttribute('role')).toBe('listbox');
    expect(box.getAttribute('aria-label')).toBeTruthy();
    expect(q('.kt-lang-favs').getAttribute('role')).toBe('group');
    expect(q('.kt-lang-favs').getAttribute('aria-label')).toBe('Favourites');
    expect(q('.kt-lang-list').getAttribute('role')).toBe('group');
    expect(q('.kt-lang-list').tabIndex).toBe(0);
    const options = [...menu.querySelectorAll('[role="option"]')];
    expect(options).toHaveLength(rows().length + 1);
    expect(options.filter((o) => o.getAttribute('aria-selected') === 'true').map((o) => (o as HTMLElement).dataset.code)).toEqual(['es']);
    for (const o of options) expect((o as HTMLElement).tabIndex).toBe(-1);
    expect(q('.kt-lang-fav').getAttribute('aria-label')).toBeTruthy();
    for (const svg of menu.querySelectorAll('svg.kt-lang-ico')) expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(menu.hidden).toBe(true);
  });

  it('announces an empty result, and only then', () => {
    const { q, type } = open();
    const empty = q('.kt-lang-empty');
    expect(empty.hidden).toBe(true);
    expect(empty.getAttribute('role')).toBe('status');
    type('zzzz');
    expect(empty.hidden).toBe(false);
    expect(q('.kt-lang-favs').hidden).toBe(true);
    expect(q('.kt-lang-sep').hidden).toBe(true);
    type('');
    expect(empty.hidden).toBe(true);
    expect(q('.kt-lang-favs').hidden).toBe(false);
    expect(q('.kt-lang-sep').hidden).toBe(false);
  });
});

describe('the panel from the keyboard', () => {
  it('walks the list with Left, Right, Home and End, without wrapping', () => {
    const { rows, row, press } = open([]);
    row('auto').focus();
    expect(press('ArrowRight').defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(rows()[1]);
    expect(press('ArrowLeft').defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(row('auto'));
    press('ArrowLeft');
    expect(document.activeElement).toBe(row('auto'));
    expect(press('End').defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(rows().at(-1));
    press('ArrowRight');
    expect(document.activeElement).toBe(rows().at(-1));
    expect(press('Home').defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(row('auto'));
  });

  it.each(['Enter', ' '])('picks the focused language with "%s"', (key) => {
    const { row, press, h, close } = open();
    row('fr').focus();
    expect(press(key).defaultPrevented).toBe(true);
    expect(h.onPick).toHaveBeenCalledWith('fr');
    expect(close).toHaveBeenCalledOnce();
  });

  it('goes back to automatic from the first row', () => {
    const { row, press, h } = open();
    row('auto').focus();
    press('Enter');
    expect(h.onAuto).toHaveBeenCalledOnce();
    expect(h.onPick).not.toHaveBeenCalled();
  });

  it('stars with Alt+Enter and does not pick', () => {
    const { row, press, h } = open();
    row('fr').focus();
    press('Enter', { altKey: true });
    expect(h.onToggleFavorite).toHaveBeenCalledWith('fr');
    expect(h.onPick).not.toHaveBeenCalled();
  });

  it('closes with Escape', () => {
    const { row, press, close } = open();
    row('fr').focus();
    expect(press('Escape').defaultPrevented).toBe(true);
    expect(close).toHaveBeenCalledOnce();
  });

  it('takes the first match from the filter field, by ArrowDown or Enter', () => {
    const { row, press, type, h } = open();
    type('french');
    press('ArrowDown');
    expect(document.activeElement).toBe(row('fr'));
    type('french');
    press('Enter');
    expect(h.onPick).toHaveBeenCalledWith('fr');
  });

  it('picks a favourite and a star by pointer', () => {
    const { q, row, h, close } = open();
    q('.kt-lang-fav').click();
    expect(h.onPick).toHaveBeenLastCalledWith('ja');
    row('fr').querySelector('.kt-lang-star')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(h.onToggleFavorite).toHaveBeenCalledWith('fr');
    expect(h.onPick).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledOnce();
  });
});

describe('a favourite in the filter', () => {
  it('is found, by its name and by its code, and Enter picks it', () => {
    const { menu, h, q, type, press } = open(['ja', 'fr']);
    menu.hidden = false;
    const onScreen = () => [...document.querySelectorAll<HTMLElement>('[data-code]')].filter((el) => !el.closest('[hidden]')).map((el) => el.dataset.code);
    for (const typed of ['japanese', 'ja']) {
      type(typed);
      expect(onScreen(), typed).toContain('ja');
      expect(onScreen(), typed).not.toContain('fr');
    }
    expect(q('.kt-lang-sep').hidden).toBe(true);
    type('japanese');
    press('Enter');
    expect(h.onPick).toHaveBeenCalledWith('ja');
  });
});
