import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setUiLocale } from '~/shared/languages';
import { defaultSettings } from '~/shared/settings';
import { mountComposePreview, relabelCompose, setComposeTargetLang, unmountComposePreview, updateComposePreview } from './composeUi';
import { inject, mountFloatingBar, showToast, unmountFloatingBar, updateFloatingBar } from './injector';
import { mountLangChip, unmountLangChip } from './langChip';
import { KeptLines, relabelKept, translateKept } from './kept';
import { setChatTable } from './msg';
import { openReport } from './report';
import { youtubeChat } from './youtubeFixtures';

/**
 * The page says it is in its own language. Without one of their own, our Japanese sentences took the
 * Chinese shape of their characters and a screen reader's voice for the page, and Korean broke mid-word.
 */
const noop = () => {};
const line = { original: 'hello', translated: 'x', from: 'en', to: 'ja', provider: 'google' } as const;

const handlers = { onToggle: noop, onTargetLang: noop, onOpenOptions: noop, onEnableLocal: noop, onUsageAnswer: noop, onHelpAsked: noop };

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

  it('says the language chosen since the preview was drawn, and names its parts in it', () => {
    setUiLocale('fr');
    setChatTable({ composeAutoTip: 'ancien $LANG$', composeInsertTip: 'ancien', composeInsertTipTab: 'ancien' });
    const box = document.body.appendChild(document.createElement('textarea'));
    mountComposePreview(box, 'de', { onInsert: noop });
    updateComposePreview({ kind: 'ready', text: 'x', provider: 'google' });
    setUiLocale(lang);
    setChatTable({ composeAutoTip: 'new $LANG$', composeInsertTip: 'new', composeInsertTipTab: 'new' });
    relabelCompose();
    expect(document.querySelector('.kt-compose')!.getAttribute('lang')).toBe(lang);
    expect(document.querySelector<HTMLElement>('.kt-compose-target')!.title).toBe('new Deutsch');
    expect(document.querySelector<HTMLElement>('.kt-compose-insert')!.title).toBe('new');
    expect(document.querySelector('.kt-compose-text')!.getAttribute('lang')).toBe('de');
  });

  it('says the language chosen since the button of the message box was drawn, in its list', () => {
    setUiLocale('fr');
    const box = document.body.appendChild(document.createElement('div')).appendChild(document.createElement('div'));
    mountLangChip(box, { mode: 'auto', code: 'en', favorites: [] }, { onPick: noop, onAuto: noop });
    setUiLocale(lang);
    setChatTable({ any: 'text' });
    document.querySelector<HTMLElement>('#kt-lang-chip')!.click();
    expect(document.querySelector('#kt-lang-menu')!.getAttribute('lang')).toBe(lang);
    unmountLangChip();
  });

  it('says the language chosen since the bar, its list and the mark of a deleted line were drawn', () => {
    setUiLocale('fr');
    setChatTable({ any: 'text' });
    document.body.innerHTML = '<div id="channel-chatroom" class="chat-room__content"></div><div id="a"></div>';
    mountFloatingBar(document.body.firstElementChild!, defaultSettings(), handlers);
    const row = document.querySelector('#a')!;
    const kept = new KeptLines();
    kept.setEnabled(true);
    kept.remember(row, row, 'hello', 'viewer');
    kept.keepHere(row, row);

    setUiLocale(lang);
    // Not loaded yet, or never: the words are still the old ones.
    updateFloatingBar(defaultSettings());
    expect(document.querySelector('.kt-float')!.getAttribute('lang')).toBe('fr');
    setChatTable({ barOptionsTip: 'options here', barLangDir: 'languages here' });
    updateFloatingBar(defaultSettings());
    expect(document.querySelector('.kt-float-opts')!.getAttribute('aria-label')).toBe('options here');
    expect(document.querySelector<HTMLElement>('.kt-float-opts')!.title).toBe('options here');
    expect(document.querySelector<HTMLElement>('.kt-float-lang')!.title).toBe('languages here');
    relabelKept(document);
    document.querySelector<HTMLElement>('.kt-float-lang')!.click();
    for (const box of ['.kt-float', '#kt-float-lang-menu', '.kt-kept-mark']) expect(document.querySelector(box)!.getAttribute('lang'), box).toBe(lang);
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
  expect(readFileSync(file, 'utf8')).toMatch(/(?:\[lang='ko'\][^{]*|:lang\(ko\)) \{\s*word-break: keep-all;/);
});

it('breaks lines at Korean spaces in our own text only, not in the site\'s', () => {
  const rule = /^(.*\[lang='ko'\].*) \{$/m.exec(readFileSync('src/content/inject.css', 'utf8'))![1]!;
  document.body.innerHTML = '<p lang="ko">site</p><div class="chat-room" lang="ko">site</div><div id="row"></div>';
  document.documentElement.className = 'kt-hide-original';
  document.body.lang = 'ko';
  setUiLocale('ko');
  setChatTable({ any: 'text' });
  inject(document.querySelector('#row')!, { messageId: 'm', translatedText: 'line', detectedLang: 'en', provider: 'google', cached: false }, { ...defaultSettings(), targetLang: 'ko' });
  showToast('notice');
  expect([...document.querySelectorAll(rule)].map((el) => el.textContent)).toEqual(['line', 'notice']);
  document.documentElement.className = '';
  document.body.removeAttribute('lang');
  setUiLocale(undefined);
  setChatTable(undefined);
  document.body.innerHTML = '';
});
