import { afterEach, expect, it } from 'vitest';
import { mountLangChip, unmountLangChip } from './langChip';

/**
 * The bar's language button keeps its click to itself, so the chip's list never
 * heard of it: both lists stood open over the chat, one across the other.
 */
afterEach(() => {
  unmountLangChip();
  document.body.textContent = '';
});

function mount() {
  const composer = document.createElement('div');
  composer.setAttribute('contenteditable', 'true');
  document.body.appendChild(composer);
  mountLangChip(composer, { mode: 'pinned', code: 'ja', favorites: [] }, { onPick: () => {}, onAuto: () => {} });
  return {
    chip: document.querySelector<HTMLElement>('.kt-chip')!,
    menu: document.querySelector<HTMLElement>('.kt-chip-menu')!,
  };
}

it('closes on a click that stops there, as the bar button does', () => {
  const { chip, menu } = mount();
  const other = document.createElement('button');
  other.addEventListener('click', (e) => e.stopPropagation());
  document.body.appendChild(other);
  chip.click();
  expect(menu.hidden).toBe(false);
  other.click();
  expect(menu.hidden).toBe(true);
});

// Control: the chip's own parts still toggle it, and a click inside leaves it open.
it('still opens and closes from any part of the chip', () => {
  const { chip, menu } = mount();
  const flag = chip.querySelector<HTMLElement>('.kt-chip-tag')!;
  flag.click();
  expect(menu.hidden).toBe(false);
  menu.querySelector<HTMLElement>('.kt-chip-search')!.click();
  expect(menu.hidden).toBe(false);
  flag.click();
  expect(menu.hidden).toBe(true);
});
