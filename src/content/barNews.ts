/**
 * What the bar says in place of "Translating" while nothing is translated: `own`, the chat is
 * already in the reader's language; `down`, no translation service answers. Kept here and not in
 * the bar: the site can throw the bar away at any time, and the next one says the same thing.
 */
export type BarNews = 'own' | 'down' | undefined;

let news: BarNews;
let paint: (() => void) | undefined;

export function barNews(): BarNews {
  return news;
}

export function sayOnBar(next: BarNews): void {
  if (next === news) return;
  news = next;
  paint?.();
}

/** The one listener is the bar. */
export function onBarNews(cb: () => void): void {
  paint = cb;
}
