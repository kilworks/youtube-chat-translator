import { afterEach, beforeEach, expect, it } from 'vitest';
import { defaultSettings } from '~/shared/settings';
import { setUiLocale } from '~/shared/languages';
import { incrementFloatingCount, mountFloatingBar, showToast, unmountFloatingBar } from './injector';
import { openReport } from './report';
import { youtubeChat } from './youtubeFixtures';

/**
 * The site runs left to right, so a sentence in Arabic, Hebrew or Persian that
 * holds a Latin word was cut around it: "... on Discord where ..." read in the
 * wrong order. Our own boxes take the direction of what they say.
 */
beforeEach(() => setUiLocale('he'));
afterEach(() => {
  setUiLocale(undefined);
  unmountFloatingBar();
  document.body.innerHTML = '';
});

const noop = () => {};
const handlers = { onToggle: noop, onTargetLang: noop, onOpenOptions: noop, onEnableLocal: noop, onUsageAnswer: noop, onHelpAsked: noop };

/** The sentence of the notice. */
const said = () => document.querySelector('.kt-toast')!.firstElementChild!;

it('gives the toast the direction of the interface', () => {
  showToast('x');
  expect(said().getAttribute('dir')).toBe('rtl');
});

// Its place is a logical inset: with a direction of its own, the notice left the chat's side of the
// page for the other one.
it('places the toast by the page, on the side of the chat', () => {
  showToast('x');
  expect(document.querySelector('.kt-toast')!.hasAttribute('dir')).toBe(false);
});

it('gives the report box the direction of the interface', () => {
  openReport({ original: 'hej', translated: 'hi', from: 'pl', to: 'en', provider: 'google' });
  expect(document.querySelector('#kt-report')!.getAttribute('dir')).toBe('rtl');
});

it.each([
  // The help question first: a page that asked about the statistics never asks it.
  [true, 200, '#kt-help-ask'],
  [false, 20, '#kt-usage-ask'],
])('gives the question under the bar the direction of the interface (%#)', (usageStatsAsked, lines, id) => {
  document.body.innerHTML = youtubeChat('');
  mountFloatingBar(document.querySelector('yt-live-chat-item-list-renderer #items')!, { ...defaultSettings(), usageStatsAsked, helpAsked: false }, handlers);
  for (let i = 0; i < lines; i++) incrementFloatingCount();
  expect(document.querySelector(id)!.getAttribute('dir')).toBe('rtl');
});

// The notice starts with the extension's name, which is Latin in every language.
it('stays right to left when the sentence starts with a Latin name, and left to right in English', () => {
  showToast('Chat Translator for YouTube: ...');
  expect(said().getAttribute('dir')).toBe('rtl');
  setUiLocale('en');
  showToast('x');
  expect(said().getAttribute('dir')).toBe('ltr');
});
