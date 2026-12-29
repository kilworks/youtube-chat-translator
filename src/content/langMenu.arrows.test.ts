import { afterEach, describe, expect, it } from 'vitest';
import { PANEL_COLS, fillLangMenu, makeLangMenu } from './langMenu';

/**
 * The panel is a grid under a full-width auto row. Stepping three options per
 * press, Down from auto landed on the third language instead of the first, and
 * Up from the first or second column jumped over auto to the filter field.
 */
afterEach(() => {
  document.body.innerHTML = '';
});

function open(favorites: string[] = []) {
  const menu = makeLangMenu('kt-test-menu');
  document.body.appendChild(menu);
  fillLangMenu(menu, { code: 'auto', favorites }, { onPick: () => {}, onAuto: () => {} }, () => {});
  const tiles = [...menu.querySelectorAll<HTMLElement>('.kt-lang-row:not([data-code="auto"])')];
  const auto = menu.querySelector<HTMLElement>('.kt-lang-row[data-code="auto"]')!;
  const press = (key: string): HTMLElement => {
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    return document.activeElement as HTMLElement;
  };
  return { menu, tiles, auto, press, field: menu.querySelector<HTMLElement>('.kt-lang-input')! };
}

describe('arrows in the language panel', () => {
  it('goes down from auto to the first language, and back', () => {
    const { auto, tiles, press } = open();
    auto.focus();
    expect(press('ArrowDown')).toBe(tiles[0]);
    expect(press('ArrowUp')).toBe(auto);
  });

  it('goes up to auto from every column of the first row, then back to that column', () => {
    const { auto, tiles, press } = open();
    for (let col = 0; col < PANEL_COLS; col++) {
      tiles[col]!.focus();
      expect(press('ArrowUp')).toBe(auto);
      expect(press('ArrowDown')).toBe(tiles[col]);
    }
  });

  it('keeps the column from row to row and stops on the last one', () => {
    const { tiles, press } = open();
    tiles[1]!.focus();
    expect(press('ArrowDown')).toBe(tiles[1 + PANEL_COLS]);
    const last = tiles[tiles.length - 1]!;
    last.focus();
    expect(press('ArrowDown')).toBe(last);
  });

  it('goes from auto up to the favourites, or to the filter without them', () => {
    const none = open();
    none.auto.focus();
    expect(none.press('ArrowUp')).toBe(none.field);
    document.body.innerHTML = '';
    const some = open(['ja', 'es']);
    some.auto.focus();
    expect(some.press('ArrowUp').dataset.code).toBe('ja');
    expect(some.press('ArrowDown').dataset.code).toBe('es');
    expect(some.press('ArrowDown')).toBe(some.auto);
    expect(some.press('ArrowUp').dataset.code).toBe('ja');
    expect(some.press('ArrowUp')).toBe(some.field);
  });

  it('follows the columns the panel was placed with', () => {
    const { menu, auto, tiles, press } = open();
    menu.querySelector<HTMLElement>('.kt-lang-list')!.dataset.cols = '2';
    auto.focus();
    press('ArrowDown');
    expect(press('ArrowDown')).toBe(tiles[2]);
  });

  it('takes the column of the last sideways move', () => {
    const { auto, tiles, press } = open();
    tiles[2]!.focus();
    press('ArrowUp');
    press('ArrowRight');
    expect(press('ArrowLeft')).toBe(auto);
    expect(press('ArrowDown')).toBe(tiles[0]);
  });
});
