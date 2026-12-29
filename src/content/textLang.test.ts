import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setUiLocale } from '~/shared/languages';
import { defaultSettings } from '~/shared/settings';
import { mountComposePreview, setComposeTargetLang, unmountComposePreview, updateComposePreview } from './composeUi';
import { inject, mountFloatingBar, showToast, unmountFloatingBar } from './injector';
import { KeptLines, translateKept } from './kept';
import { setChatTable } from './msg';
import { openReport } from './report';
import { youtubeChat } from './youtubeFixtures';

/**
 * The page says it is in its own language. Without one of their own, our Japanese sentences took the
 * Chinese shape of their characters and a screen reader's voice for the page, and Korean broke mid-word.
 */
const noop = () => {};
const line = { original: 'hello', translated: 'x', from: 'en', to: 'ja', provider: 'google' } as const;

describe.each(['ja', 'ko'])('text in %s', (lang) => {
  beforeEach(() => {
    setUiLocale(lang);
    setChatTable({ any: 'text' });
  });
  afterEach(() => {
    setUiLocale(undefined);
    setChatTable(undefined);
    unmountFloatingBar();
    unmountComposePreview();
    document.body.innerHTML = '';
  });

  it.each(['below', 'inline', 'replace'] as const)('says the language of a translation drawn %s, and not of its badges', (displayStyle) => {
    const target = document.body.appendChild(document.createElement('div'));
    inject(target, { messageId: 'm', translatedText: 'x', detectedLang: 'en', provider: 'google', cached: false }, { ...defaultSettings(), targetLang: lang, displayStyle, showProviderBadge: true });
    expect(target.querySelector('[lang]')!.textContent).toBe('x');
    expect(target.querySelector('[lang]')!.getAttribute('lang')).toBe(lang);
    expect(target.querySelectorAll('[lang]')).toHaveLength(1);
  });

  it('says the language the preview writes in, not the one of the interface', () => {
    const box = document.body.appendChild(document.createElement('textarea'));
    mountComposePreview(box, 'fr', { onInsert: noop });
    setComposeTargetLang(lang);
    updateComposePreview({ kind: 'ready', text: 'x', provider: 'google' });
    expect(document.querySelector('.kt-compose-text')!.getAttribute('lang')).toBe(lang);
    setComposeTargetLang('fr');
    updateComposePreview({ kind: 'ready', text: 'x', provider: 'google' });
    expect(document.querySelector('.kt-compose-text')!.getAttribute('lang')).toBe('fr');
    expect(document.querySelector('.kt-compose')!.getAttribute('lang')).toBe(lang);
  });

  it('says the language of the notice, the report box, the bar and its list', () => {
    document.body.innerHTML = youtubeChat('');
    mountFloatingBar(document.querySelector('yt-live-chat-item-list-renderer #items')!, defaultSettings(), { onToggle: noop, onTargetLang: noop, onOpenOptions: noop, onEnableLocal: noop, onUsageAnswer: noop, onHelpAsked: noop });
    showToast('x');
    openReport({ ...line });
    for (const box of ['.kt-toast > div', '#kt-report', '.kt-float', '#kt-float-lang-menu']) expect(document.querySelector(box)!.getAttribute('lang'), box).toBe(lang);
  });

  it('says it on the translation kept of a deleted line, drawn before the deletion or after', () => {
    document.body.innerHTML = '<div id="a"></div><div id="b"></div>';
    const [a, b] = [document.querySelector('#a')!, document.querySelector('#b')!];
    inject(a, { messageId: 'm', translatedText: 'x', detectedLang: 'en', provider: 'google', cached: false }, { ...defaultSettings(), targetLang: lang });
    const kept = new KeptLines();
    kept.setEnabled(true);
    for (const row of [a, b]) {
      kept.remember(row, row, 'hello', 'viewer');
      kept.keepHere(row, row);
    }
    translateKept(b, 'hello', 'y', lang);
    for (const row of [a, b]) {
      expect(row.querySelector('.kt-kept-tr')!.getAttribute('lang')).toBe(lang);
      expect(row.querySelector('.kt-kept-mark')!.getAttribute('lang')).toBe(lang);
      expect(row.querySelector('.kt-kept-text')!.hasAttribute('lang')).toBe(false);
    }
  });

  it('says English while the catalogue has not come', () => {
    setChatTable(undefined);
    showToast('x');
    expect(document.querySelector('.kt-toast > div')!.getAttribute('lang')).toBe('en');
  });
});

it('writes a regional interface language as the browser reads it', () => {
  setUiLocale('pt_pt');
  setChatTable({ any: 'text' });
  showToast('x');
  expect(document.querySelector('.kt-toast > div')!.getAttribute('lang')).toBe('pt-pt');
  setUiLocale(undefined);
  setChatTable(undefined);
  document.body.innerHTML = '';
});

it.each(['src/content/inject.css', 'src/shared/tailwind.css'])('%s keeps a Korean word on one line', (file) => {
  expect(readFileSync(file, 'utf8')).toMatch(/(?:\[lang='ko'\]:not\(:root\)|:lang\(ko\)) \{\s*word-break: keep-all;/);
});
