import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { defaultSettings } from '~/shared/settings';

/**
 * The interface language button was named "Interface language" alone: a screen
 * reader never said which one was in use, and voice control could not press it
 * by the word on it (WCAG 2.5.3).
 */
let uiLang = 'en';
vi.mock('~/shared/messages', () => ({
  send: vi.fn(async (m: { type: string }) =>
    m.type === 'settings.get' ? { type: 'settings', payload: { ...defaultSettings(), uiLang } } : { type: 'noop' },
  ),
}));
const { App } = await import('./App');

let host: HTMLDivElement | undefined;

afterEach(() => {
  if (host) render(null, host);
  host?.remove();
  host = undefined;
  vi.unstubAllGlobals();
});

it('says which language is chosen', async () => {
  vi.stubGlobal('chrome', { runtime: { getManifest: () => ({ version: '1.0.0' }) }, tabs: { query: vi.fn(async () => []) } });
  host = document.createElement('div');
  document.body.appendChild(host);
  render(<App />, host);
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
  const button = host.querySelector('button[aria-haspopup="listbox"]')!;
  expect(button.getAttribute('aria-label')).toBe(`Interface language: ${button.textContent}`);
});

// WCAG 3.1.2: each language is shown in its own name (Deutsch, 日本語); read in the page's language, a screen reader garbled them.
it.each(['ja', 'ko', 'de'])('marks each name with its language, on the button and in the list (%s)', async (chosen) => {
  uiLang = chosen;
  vi.stubGlobal('chrome', { runtime: { getManifest: () => ({ version: '1.0.0' }) }, tabs: { query: vi.fn(async () => []) } });
  host = document.createElement('div');
  document.body.appendChild(host);
  render(<App />, host);
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
  const button = host.querySelector<HTMLButtonElement>('button[aria-haspopup="listbox"]')!;
  const name = button.querySelector('span[lang]')!;
  expect(name.getAttribute('lang')).toBe(chosen);
  expect(button.textContent).toBe(name.textContent);
  button.click();
  await new Promise((r) => setTimeout(r, 0));
  const inList = [...host.querySelectorAll('[role="option"] span[lang]')].find((e) => e.textContent === name.textContent)!;
  expect(inList.getAttribute('lang')).toBe(chosen);
});
